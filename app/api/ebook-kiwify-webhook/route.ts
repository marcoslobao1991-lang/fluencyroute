// Webhook Kiwify do EBOOK DA FLUÊNCIA (low ticket R$19). Criado 09/12/2026 copiando o da Sociedade Antimarketing.
// Pixel PRÓPRIO 3873282292821989 (nunca o 938 do curso). Entrega: chama /api/ebook-lead (fim) = e-mail com o link do leitor.
//
// O que faz:
//  1. compra aprovada → orders (product 'Ebook da Fluência') + funnel_events (funnel ebook, purchase)
//     + entrega: POST /api/ebook-lead com fim=true (grava em quiz_leads e manda o e-mail com o link do leitor).
//  2. reembolso / chargeback → orders.status refunded | chargedback.
// Purchase no Meta SÓ daqui (CAPI). O pixel NÃO vai no checkout da Kiwify (senão conta 2x).
// O webhook principal (/api/kiwify-webhook) ignora produto com 'ebook' no nome.
// Configurar na Kiwify: Apps > Webhooks > SÓ o produto do ebook, compra aprovada + reembolso + chargeback, URL:
//   https://fluencyroute.com.br/api/ebook-kiwify-webhook?token=589d66e6e7feb02b61ea03a3338f8170

import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'

const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co'
const TOKEN = '589d66e6e7feb02b61ea03a3338f8170'
const EBOOK = 'Ebook da Fluência'
const ROTA27_ID = '0e9bc1f0-f4b6-11f1-a341-bb7cafa9bfee' // produto Kiwify "Rota da Fluência" R$27 (o nome não tem "ebook": reconhecido pelo ID)
const CURSO = 'Curso em Vídeo do Ebook da Fluência' // rótulo INTERNO em orders (o /api/membros libera por ele); nome público = Rota da Fluência. 10/12: R$27, Kiwify y3yjhRN, só cobra; entrega = nossa área /membros

export async function POST(req: NextRequest) {
  const key = process.env.SUPABASE_SERVICE_KEY
  if (!key) return NextResponse.json({ error: 'no service key' }, { status: 500 })
  if (req.nextUrl.searchParams.get('token') !== TOKEN) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: Record<string, any>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'bad json' }, { status: 400 }) }

  // trava de produto: webhook com escopo errado não pode misturar outro produto
  const productName = String(body.Product?.product_name || body.Product?.name || body.product_name || '')
  const productId = String(body.Product?.product_id || body.product_id || '')
  const ehRota27 = productId === ROTA27_ID
  if (!ehRota27 && !/ebook/i.test(productName)) {
    return NextResponse.json({ ok: true, skipped: 'outro_produto', product: productName.slice(0, 60) })
  }
  const ehCurso = ehRota27 || /curso em v[ií]deo/i.test(productName)
  const PRODUTO = ehCurso ? CURSO : EBOOK

  const orderId = String(body.order_id || body.Order?.order_id || '')
  if (!orderId) return NextResponse.json({ error: 'no order_id' }, { status: 400 })
  const status = String(body.order_status || body.Order?.order_status || '').toLowerCase()
  const tipo = String(body.webhook_event_type || '').toLowerCase()

  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }

  // ── reembolso / chargeback: marca o pedido (tira o acesso quando a área existir)
  const estorno = /refund|reembols/.test(status + tipo) ? 'refunded'
    : /charge.?back/.test(status + tipo) ? 'chargedback' : ''
  if (estorno) {
    const r = await fetch(`${SUPA_URL}/rest/v1/orders?pagarme_order_id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ status: estorno, refunded_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
    })
    return NextResponse.json({ ok: r.ok, status: estorno })
  }

  if (status !== 'paid' && status !== 'approved') {
    return NextResponse.json({ ok: true, skipped: status || tipo || 'no-status' })
  }

  const c = body.Customer || {}
  const tp = body.TrackingParameters || {}
  const valueCents = Number(body.Commissions?.charge_amount ?? body.charge_amount ?? body.Product?.price ?? 0)
  const s1 = tp.s1 || null // frSid do site (session_id do funnel_events)

  // pedido (dedup atômico pela unique de pagarme_order_id: 409 = retry da Kiwify)
  const ins = await fetch(`${SUPA_URL}/rest/v1/orders`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({
      pagarme_order_id: orderId,
      customer_name: c.full_name || c.first_name || null,
      customer_email: (c.email || '').toLowerCase() || null,
      product: PRODUTO,
      amount_cents: valueCents || 0,
      payment_method: body.payment_method || 'desconhecido',
      installments: body.installments || 1,
      status: 'paid',
      utm_source: tp.utm_source || null,
      utm_medium: tp.utm_medium || null,
      utm_campaign: tp.utm_campaign || null,
      utm_content: tp.utm_content || null,
      utm_term: tp.utm_term || null,
      vturb_sck: tp.sck || s1,
      attribution_source: ehCurso ? 'kiwify_curso_ebook' : 'kiwify_ebook',
    }),
  })
  if (ins.status === 409) return NextResponse.json({ ok: true, deduped: true })
  if (!ins.ok) {
    const t = await ins.text().catch(() => '')
    return NextResponse.json({ error: 'order insert failed', detail: t.slice(0, 200) }, { status: 500 })
  }

  // venda no painel (funil ebook); session_id = a do site quando veio (s1), pra casar com a visita
  await fetch(`${SUPA_URL}/rest/v1/funnel_events`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({
      funnel: 'ebook',
      page: ehCurso ? 'curso' : 'obrigado',
      event: 'purchase',
      detail: `kiwify:${orderId}`,
      value: valueCents ? valueCents / 100 : null,
      session_id: s1 || crypto.randomUUID(),
      utm_source: tp.utm_source || null,
      utm_medium: tp.utm_medium || null,
      utm_campaign: tp.utm_campaign || null,
      utm_content: tp.utm_content || null,
      utm_term: tp.utm_term || null,
    }),
  }).catch(() => null)

  // ── Meta CAPI Purchase (rastreio avançado): casa com o clique do site pelo sck
  // (checkout_sessions gravado no clique = fbc, fbp, IP, aparelho, UTMs) e manda o
  // comprador com hash. event_id = order_id (retry da Kiwify não duplica no Meta).
  let capi: any = null
  try {
    const sck = String(tp.sck || '')
    let cs: Record<string, any> | null = null
    if (sck) {
      const r = await fetch(
        `${SUPA_URL}/rest/v1/checkout_sessions?or=(sck.eq.${encodeURIComponent(sck)},session_id.eq.${encodeURIComponent(sck)})&select=*&order=created_at.desc&limit=1`,
        { headers }
      )
      const rows = await r.json().catch(() => [])
      cs = Array.isArray(rows) && rows[0] ? rows[0] : null
    }
    const nome = String(c.full_name || '').trim().split(/\s+/)
    const tel = String(c.mobile || c.phone || '').replace(/\D/g, '')
    const ud: Record<string, any> = { country: [hash('br')], external_id: [hash(orderId)] }
    if (c.email) ud.em = [hash(c.email)]
    if (tel) ud.ph = [hash(tel.startsWith('55') ? tel : '55' + tel)]
    if (nome[0]) ud.fn = [hash(nome[0])]
    if (nome.length > 1) ud.ln = [hash(nome[nome.length - 1])]
    if (cs?.fbc) ud.fbc = cs.fbc
    if (cs?.fbp) ud.fbp = cs.fbp
    if (cs?.ip) ud.client_ip_address = cs.ip
    if (cs?.ua) ud.client_user_agent = cs.ua
    const ev = {
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: `${ehCurso ? 'cv' : 'eb'}_${orderId}`,
      action_source: 'website',
      event_source_url: ehCurso ? 'https://fluencyroute.com.br/ebook/curso' : 'https://fluencyroute.com.br/ebook/comprar',
      user_data: ud,
      custom_data: { value: valueCents / 100, currency: 'BRL', content_name: PRODUTO, order_id: orderId },
    }
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${process.env.META_CAPI_TOKEN}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [ev] }),
    })
    capi = await r.json().catch(() => null)
    await fetch(`${SUPA_URL}/rest/v1/orders?pagarme_order_id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ meta_event_id: ev.event_id, meta_fbc: cs?.fbc || null, meta_fbp: cs?.fbp || null }),
    }).catch(() => null)
  } catch (e: any) {
    capi = { error: e?.message }
  }

  // entrega do CURSO: a área de membros do funil (/membros?l=<id do lead>). Reusa o lead do ebook do mesmo e-mail
  // (o curso aparece junto do ebook); quem comprou sem ser lead ganha um lead novo (source curso_ebook) e o ebook junto.
  if (ehCurso) {
    let entrega: any = null
    try { entrega = await entregaCurso(headers, c, tp) } catch (e: any) { entrega = e?.message }
    return NextResponse.json({ ok: true, capi, entrega })
  }

  // entrega do ebook: mesmo e-mail da captura grátis, com o link do leitor (id novo por compra)
  let entrega: any = null
  try {
    const r = await fetch('https://fluencyroute.com.br/api/ebook-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: crypto.randomUUID(), email: c.email || '', nome: c.full_name || c.first_name || '', zap: String(c.mobile || c.phone || ''), fim: true,
        utm: { utm_source: 'compra_ebook', utm_medium: tp.utm_source || '', utm_campaign: tp.utm_campaign || '', utm_content: tp.utm_content || '' } }),
    })
    entrega = r.status
  } catch (e: any) { entrega = e?.message }

  return NextResponse.json({ ok: true, capi, entrega })
}

const PIXEL_ID = '3873282292821989' // EBOOK DA FLUÊNCIA (BM 171646312587574), separado do curso de propósito
function hash(v: string) {
  return createHash('sha256').update(String(v).toLowerCase().trim()).digest('hex')
}

// ── entrega do Curso em Vídeo: acha (ou cria) o lead do e-mail e manda o link da área de membros
async function entregaCurso(headers: Record<string, string>, c: Record<string, any>, tp: Record<string, any>) {
  const email = String(c.email || '').toLowerCase().trim()
  if (!email) return 'sem_email'
  const nomeCompleto = String(c.full_name || c.first_name || '').trim()
  let id = ''
  const r = await fetch(`${SUPA_URL}/rest/v1/quiz_leads?email=eq.${encodeURIComponent(email)}&source=in.(ebook_fluencia,curso_ebook)&select=id&order=created_at.desc&limit=1`, { headers })
  const a = r.ok ? await r.json().catch(() => []) : []
  if (Array.isArray(a) && a[0]?.id) id = a[0].id
  if (!id) {
    id = crypto.randomUUID()
    await fetch(`${SUPA_URL}/rest/v1/quiz_leads`, {
      method: 'POST', headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ id, source: 'curso_ebook', email, name: nomeCompleto || null, phone: String(c.mobile || c.phone || '').replace(/\D/g, '') || null,
        utms: { utm_source: tp.utm_source || '', utm_campaign: tp.utm_campaign || '', utm_content: tp.utm_content || '' } }),
    }).catch(() => null)
  }
  const link = `https://fluencyroute.com.br/membros?l=${id}&utm_source=email&utm_medium=curso_d0`
  const primeiro = nomeCompleto.split(/\s+/)[0] || ''
  if (!process.env.RESEND_API_KEY) return { id, email: 'sem_resend' }
  const html = `<!doctype html><html><body style="margin:0;background:#fcfbf8;font-family:-apple-system,'Segoe UI',sans-serif;color:#1d1b18">
  <div style="max-width:480px;margin:0 auto;padding:32px 24px">
    <p style="font-weight:900;letter-spacing:3px;font-size:12px">FLUENCY <span style="color:#12B5AC">ROUTE</span></p>
    <h1 style="font-size:24px;font-weight:900;line-height:1.25;margin:22px 0 10px">${primeiro ? primeiro + ', a' : 'A'} Rota da Fluência está liberada.</h1>
    <p style="font-size:16px;color:#5b5750;line-height:1.6">A aula completa em vídeo e o material em slides já estão na sua área de membros, junto do Ebook da Fluência. Abre no celular ou no computador, sem senha: é só tocar no botão.</p>
    <a href="${link}" style="display:inline-block;margin:18px 0;background:#0B6E68;color:#fff;font-weight:900;font-size:16px;padding:16px 28px;border-radius:12px;text-decoration:none">ENTRAR NA MINHA ÁREA</a>
    <p style="font-size:14px;color:#5b5750;line-height:1.6">Guarde este e-mail: o botão é a sua chave de acesso.<br>Marcos Lobão · Fluency Route</p>
  </div></body></html>`
  const e = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>', to: [email],
      subject: primeiro ? `${primeiro}, a Rota da Fluência está liberada` : 'A Rota da Fluência está liberada', html }),
  }).catch(() => null)
  return { id, email: e ? e.status : 'falhou' }
}
