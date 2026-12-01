import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'

// ═══════════════════════════════════════════════════════════════
//  GOOGLE ADS — importação offline de conversões (CSV agendado)
//  O Google Ads puxa esta URL diariamente (Metas → Conversões → Uploads →
//  agendamento HTTPS): https://fluencyroute.com.br/api/google-conversions?key=CRON_SECRET
//
//  Exporta compras pagas dos últimos 90 dias que têm gclid costurado
//  (checkout_sessions → orders via kiwify-webhook), com valor REAL em BRL.
//  "Conversion Name" tem que bater EXATAMENTE com o nome da ação de conversão
//  do tipo "Importar" criada no painel: "Compra Offline".
//  Order ID = pagarme_order_id, mesmo transaction_id da tag browser → dedup.
//
//  gbraid/wbraid (iOS) ficam gravados nas tabelas mas NÃO saem neste CSV —
//  o template de upload por clique só aceita gclid; incluir depois via API.
//  Auth: ?key=CRON_SECRET ou Authorization: Bearer (mesmo padrão do funil-emails).
// ═══════════════════════════════════════════════════════════════

const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co'
// 01/12: UMA ação de conversão por produto (relatório e lucro por produto no Google Ads). Cada arquivo é uma conexão
// própria na Central de dados: /google-vendas.csv = BR (Kiwify, tabela orders), /google-vendas-latam.csv e
// /google-vendas-trick.csv = Hotmart (funnel_events 'ingles-latam' e 'spanish'). ?m=br|latam|trick
const NOMES = { br: 'Compra BR', latam: 'Compra LATAM', trick: 'Compra Trick' } as const
type Mercado = keyof typeof NOMES
// Conversões otimizadas: e-mail do comprador normalizado + SHA-256 (o Google casa com a conta Google da pessoa
// quando o clique se perde). Nunca sai e-mail em texto puro.
const hashEmail = (e?: string | null) => {
  const s = String(e || '').trim().toLowerCase()
  return s.includes('@') ? createHash('sha256').update(s).digest('hex') : ''
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const auth = req.headers.get('authorization')
  // 01/12: a Central de dados do Google Ads busca /google-vendas.csv com usuário e senha (Basic): senha = CRON_SECRET
  let basicOk = false
  if (secret && auth?.startsWith('Basic ')) {
    try { basicOk = Buffer.from(auth.slice(6), 'base64').toString('utf8').split(':').slice(1).join(':') === secret } catch {}
  }
  if (!secret || (!basicOk && auth !== `Bearer ${secret}` && req.nextUrl.searchParams.get('key') !== secret)) {
    // desafio Basic: o Google bate sem credencial primeiro e só manda usuário/senha se o 401 pedir
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="google-vendas", charset="UTF-8"' } })
  }

  const pm = String(req.nextUrl.searchParams.get('m') || 'br').toLowerCase()
  const mercado: Mercado = pm === 'latam' || pm === 'trick' ? pm : 'br'
  const CONVERSION_NAME = NOMES[mercado]
  const supaKey = process.env.SUPABASE_SERVICE_KEY!
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()
  const q =
    `${SUPA_URL}/rest/v1/orders` +
    `?select=pagarme_order_id,amount_cents,created_at,gclid,customer_email` +
    `&gclid=not.is.null&status=eq.paid&created_at=gte.${since}` +
    `&order=created_at.asc&limit=10000`

  let rows: Array<{ pagarme_order_id: string; amount_cents: number; created_at: string; gclid: string; customer_email?: string }> = []
  if (mercado === 'br') try {
    const r = await fetch(q, {
      headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}` },
      cache: 'no-store',
    })
    if (!r.ok) {
      const t = await r.text().catch(() => '')
      return NextResponse.json({ error: 'query_failed', status: r.status, detail: t.slice(0, 200) }, { status: 500 })
    }
    rows = await r.json()
  } catch (e: any) {
    return NextResponse.json({ error: 'query_failed', detail: e?.message }, { status: 500 })
  }

  // Horário em America/Sao_Paulo com offset explícito (Brasil sem DST desde 2019 → -03:00 fixo)
  const toSaoPaulo = (iso: string) => {
    const d = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
      `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}-03:00`
  }

  // 01/12/2026 (teste de YouTube Ads pra LATAM e Trick): vendas da HOTMART não passam por `orders`. Elas ficam em
  // funnel_events (funnel 'ingles-latam' e 'spanish', detail 'hotmart:<transação>[:upsell]', value na moeda da oferta = USD)
  // ligadas à visita pelo session_id; o gclid do clique fica em checkout_sessions da mesma sessão (gravado no clique do CTA).
  // Order ID = o próprio detail (único por transação/upsell) → o Google deduplica se a linha voltar no dia seguinte.
  type Hot = { detail: string; value: number | null; ts: string; gclid: string }
  let hot: Hot[] = []
  if (mercado !== 'br') try {
    const sql = `select fe.detail, fe.value::float as value, fe.ts, c.gclid
      from funnel_events fe
      join lateral (select gclid from checkout_sessions cs where cs.session_id = fe.session_id and cs.gclid is not null
                    order by cs.created_at desc limit 1) c on true
      where fe.event = 'purchase' and fe.detail like 'hotmart:%' and fe.funnel = '${mercado === 'latam' ? 'ingles-latam' : 'spanish'}' and fe.ts >= '${since}'
      order by fe.ts limit 10000`
    const r = await fetch(`${SUPA_URL}/rest/v1/rpc/admin_select`, {
      method: 'POST',
      headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: sql }),
      cache: 'no-store',
    })
    if (r.ok) { const j = await r.json(); if (Array.isArray(j)) hot = j }
  } catch { /* Hotmart fora não derruba a importação do Kiwify */ }

  const header = 'Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency,Order ID,Email'
  const lines = rows.map((o) =>
    [o.gclid, CONVERSION_NAME, toSaoPaulo(o.created_at), (o.amount_cents / 100).toFixed(2), 'BRL', o.pagarme_order_id, hashEmail(o.customer_email)].join(',')
  )
  for (const h of hot) {
    if (!h.gclid || !(Number(h.value) > 0)) continue
    lines.push([h.gclid, CONVERSION_NAME, toSaoPaulo(h.ts), Number(h.value).toFixed(2), 'USD', h.detail.replace(/,/g, ''), ''].join(','))
  }
  // A Central de dados não aceita arquivo sem nenhuma linha (não consegue ler o esquema). Enquanto não houver venda
  // com clique do Google, sai 1 linha de amostra com clique inexistente: o Google rejeita a linha (não vira conversão)
  // e ela some sozinha assim que entrar a 1ª venda real.
  if (!lines.length) lines.push(['AMOSTRA_SEM_VENDA_GOOGLE', CONVERSION_NAME, toSaoPaulo(new Date(Date.now() - 86400000).toISOString()), '0.01', mercado === 'br' ? 'BRL' : 'USD', 'amostra-' + mercado, hashEmail('amostra@fluencyroute.com.br')].join(','))
  return new NextResponse([header, ...lines].join('\n') + '\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}
