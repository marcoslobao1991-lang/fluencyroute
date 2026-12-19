import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { tipoDo, capturar, pagou } from '../../lib/recuperacao'
import { valorKiwifyEmReais, gravarLiquidoKiwify } from '../../lib/valor-kiwify'

// ── Meta CAPI ──
const PIXEL_ID = '938768337634102'
const ACCESS_TOKEN = process.env.META_CAPI_TOKEN!
const META_API = `https://graph.facebook.com/v21.0/${PIXEL_ID}/events`

// ── Supabase ──
const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co'
const SUPA_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY!
const RESEND_API_KEY = process.env.RESEND_API_KEY
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://app.fluencyroute.com.br'
const KIWIFY_COURSE_URL = 'https://dashboard.kiwify.com.br/course/a9510c15-b1f7-49a5-9004-ecfbe5561311'

// ── Z-API WhatsApp ──
const ZAPI_BASE = `https://api.z-api.io/instances/${process.env.ZAPI_INSTANCE_ID}/token/${process.env.ZAPI_TOKEN}`
const ZAPI_CLIENT_TOKEN = process.env.ZAPI_CLIENT_TOKEN!
const MARCOS_PHONE = '5511971167821'

function hash(value: string): string {
  return crypto.createHash('sha256').update(value.toLowerCase().trim()).digest('hex')
}

function generatePassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  let pass = ''
  for (let i = 0; i < 8; i++) pass += chars[Math.floor(Math.random() * chars.length)]
  return pass
}

async function createUser(email: string, name: string, phone: string) {
  const password = generatePassword()
  const res = await fetch(`${SUPA_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      'apikey': SUPA_SERVICE_KEY,
      'Authorization': `Bearer ${SUPA_SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name, phone },
    }),
  })
  const data = await res.json()
  return { user: data, password }
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  try {
    const res = await fetch(`${SUPA_URL}/rest/v1/rpc/get_user_id_by_email`, {
      method: 'POST',
      headers: {
        'apikey': SUPA_SERVICE_KEY,
        'Authorization': `Bearer ${SUPA_SERVICE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_email: email }),
    })
    const uid = await res.json()
    if (!uid || uid === 'null' || typeof uid !== 'string') return null
    return uid.replace(/"/g, '')
  } catch (e: any) {
    console.error('[Kiwify] findUserIdByEmail failed:', e?.message)
    return null
  }
}

async function lookupStitchedBySessionId(sessionId: string) {
  if (!sessionId) return {}
  try {
    const r = await fetch(
      `${SUPA_URL}/rest/v1/checkout_sessions?session_id=eq.${encodeURIComponent(sessionId)}&select=*&limit=1`,
      { headers: { apikey: SUPA_SERVICE_KEY, Authorization: `Bearer ${SUPA_SERVICE_KEY}` } }
    )
    const rows = await r.json()
    return Array.isArray(rows) && rows[0] ? rows[0] : {}
  } catch (e: any) {
    console.warn('[Kiwify] stitch by session_id failed:', e?.message)
    return {}
  }
}

// PRIMARY fallback: sck (Vturb session). Kiwify reliably forwards sck in
// TrackingParameters because it's in the UTM whitelist it accepts. Landing
// must persist sck into the stitch row at CTA click time (after Vturb player
// has injected sck into the CTA href).
async function lookupStitchedBySck(sck: string) {
  if (!sck) return {}
  try {
    const r = await fetch(
      `${SUPA_URL}/rest/v1/checkout_sessions?sck=eq.${encodeURIComponent(sck)}&select=*&order=created_at.desc&limit=1`,
      { headers: { apikey: SUPA_SERVICE_KEY, Authorization: `Bearer ${SUPA_SERVICE_KEY}` } }
    )
    const rows = await r.json()
    return Array.isArray(rows) && rows[0] ? rows[0] : {}
  } catch (e: any) {
    console.warn('[Kiwify] stitch by sck failed:', e?.message)
    return {}
  }
}

// SECONDARY fallback: fbclid. Kiwify usually DROPS fbclid from webhook
// TrackingParameters even when it's in the CTA URL. Kept as last resort
// only — in practice rarely fires. sck is the primary mechanism.
async function lookupStitchedByFbclid(fbclid: string) {
  if (!fbclid) return {}
  try {
    const r = await fetch(
      `${SUPA_URL}/rest/v1/checkout_sessions?fbclid=eq.${encodeURIComponent(fbclid)}&select=*&order=created_at.desc&limit=1`,
      { headers: { apikey: SUPA_SERVICE_KEY, Authorization: `Bearer ${SUPA_SERVICE_KEY}` } }
    )
    const rows = await r.json()
    return Array.isArray(rows) && rows[0] ? rows[0] : {}
  } catch (e: any) {
    console.warn('[Kiwify] stitch by fbclid failed:', e?.message)
    return {}
  }
}

// Meta-accepted reconstructed fbc: fb.<subdomainIndex>.<timestamp>.<fbclid>
// subdomainIndex=1 covers .com.br / .com per Meta docs.
function fbcFromFbclid(fbclid: string | null, createdAtMs?: number) {
  if (!fbclid) return null
  const ts = Number.isFinite(createdAtMs) ? createdAtMs : Date.now()
  return `fb.1.${ts}.${fbclid}`
}

// 09/12/2026 (Marcos): o bot mandou uma lead comprar só o vitalício (R$96) e a correção combinada foi "paga o plano normal
// (R$289) e a gente entrega vitalício". Quem está aqui (8 últimos dígitos do celular) ganha a linha lifetime em vez da anual.
const VITALICIO_PROMETIDO = ['92372256']
async function createSubscription(userId: string, orderId: string, phone = '') {
  const fim8 = phone.replace(/\D/g, '').slice(-8)
  let vitalicio = VITALICIO_PROMETIDO.includes(fim8)
  // 09/12: promessa do vendedor do WhatsApp ("fechando hoje, deixo vitalício pelo preço do anual") nos últimos 30 dias
  if (!vitalicio && fim8.length === 8) {
    try {
      const desde = new Date(Date.now() - 30 * 864e5).toISOString()
      const r = await fetch(`${SUPA_URL}/rest/v1/wa_mensagens?tel=like.*${fim8}&status=eq.nota&texto=like.*prometido%20pelo%20vendedor*&criado_em=gte.${desde}&select=id&limit=1`, { headers: { apikey: SUPA_SERVICE_KEY, Authorization: `Bearer ${SUPA_SERVICE_KEY}` } })
      const a = await r.json()
      vitalicio = Array.isArray(a) && a.length > 0
    } catch {}
  }
  if (vitalicio) console.log(`[Kiwify] vitalício prometido no WhatsApp: user ${userId} entra lifetime (order ${orderId})`)
  // 23/11/2026: quem já tem o ACESSO VITALÍCIO (upsell, /api/kiwify-vitalicio) não
  // recebe linha anual nova — o app lê a subscription mais recente e a anual
  // passaria por cima da vitalícia.
  try {
    const r = await fetch(
      `${SUPA_URL}/rest/v1/subscriptions?user_id=eq.${userId}&plan=eq.lifetime&status=eq.active&select=id&limit=1`,
      { headers: { apikey: SUPA_SERVICE_KEY, Authorization: `Bearer ${SUPA_SERVICE_KEY}` } }
    )
    const rows = await r.json()
    if (Array.isArray(rows) && rows.length > 0) {
      console.log(`[Kiwify] user ${userId} já é vitalício — não cria anual (order ${orderId})`)
      return
    }
  } catch {}
  const now = new Date()
  const expiresAt = new Date(now)
  expiresAt.setFullYear(expiresAt.getFullYear() + 1)
  await fetch(`${SUPA_URL}/rest/v1/subscriptions`, {
    method: 'POST',
    headers: {
      'apikey': SUPA_SERVICE_KEY,
      'Authorization': `Bearer ${SUPA_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    },
    body: JSON.stringify({
      user_id: userId,
      status: 'active',
      plan: vitalicio ? 'lifetime' : 'annual',
      pagarme_order_id: orderId,
      started_at: now.toISOString(),
      expires_at: vitalicio ? '2099-12-31T23:59:59Z' : expiresAt.toISOString(),
    }),
  })
}

/* 29/11/2026 · produto "Rota da Fluência Essencial" (só venda): ESTE é o e-mail de acesso, o único. Nada de Kiwify,
   nada de curso em aulas: o app da VSL (botão que já entra logado) + o bônus Inglês Cantado. */
async function sendEmailRotaEssencial(email: string, name: string, password: string | null, isNew: boolean) {
  if (!RESEND_API_KEY) return
  const firstName = (name || '').split(' ')[0] || 'tudo bem'
  const entrar = `https://fluencyroute.com.br/acesso?auto=1&email=${encodeURIComponent(email)}`
  const html = `
    <div style="font-family:'Inter',Arial,sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;border-radius:16px;overflow:hidden">
      <div style="padding:36px 32px 26px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.06)">
        <h1 style="color:#fff;font-size:24px;margin:0;line-height:1.25">Seu app chegou, ${firstName}</h1>
        <p style="color:rgba(255,255,255,0.65);font-size:15px;margin:10px 0 0;line-height:1.5">É o app do vídeo: você treina o ouvido com as cenas de Friends. Toque no botão e já entra, sem senha.</p>
      </div>
      <div style="padding:28px 32px 32px">
        <a href="${entrar}" style="display:block;text-align:center;padding:19px;background:#4ECDC4;color:#000;font-weight:800;font-size:17px;border-radius:12px;text-decoration:none;margin-bottom:10px">ABRIR MEU APP →</a>
        <p style="color:rgba(255,255,255,0.5);font-size:13px;line-height:1.5;text-align:center;margin:0 0 26px">Abra pelo <b style="color:rgba(255,255,255,0.8)">celular</b>. Funciona também no tablet e no computador.</p>

        <table style="width:100%;border-collapse:collapse;margin:0 0 24px">
          <tr><td style="vertical-align:top;padding:0 12px 14px 0;color:#4ECDC4;font-weight:800;font-size:16px">1.</td>
            <td style="padding-bottom:14px;color:rgba(255,255,255,0.85);font-size:14.5px;line-height:1.6">Toque em <b>Abrir meu app</b>. Você já entra logado, direto no treino de hoje.</td></tr>
          <tr><td style="vertical-align:top;padding:0 12px 14px 0;color:#4ECDC4;font-weight:800;font-size:16px">2.</td>
            <td style="padding-bottom:14px;color:rgba(255,255,255,0.85);font-size:14.5px;line-height:1.6">Comece pelo <b>Listening</b>: ouça as cenas de Friends até o embolado virar palavra. Depois vá no <b>Shadowing</b>: imite a cena e compare com o original. 15 minutos por dia bastam.</td></tr>
          <tr><td style="vertical-align:top;padding:0 12px 0 0;color:#4ECDC4;font-weight:800;font-size:16px">3.</td>
            <td style="color:rgba(255,255,255,0.85);font-size:14.5px;line-height:1.6">Pra virar ícone no celular: <b>Compartilhar → Adicionar à Tela de Início</b>.</td></tr>
        </table>

        <div style="background:rgba(167,139,250,0.08);border:1px solid rgba(167,139,250,0.3);border-radius:12px;padding:16px 18px;margin-bottom:20px">
          <p style="color:#A78BFA;font-size:11px;text-transform:uppercase;letter-spacing:1.2px;font-weight:800;margin:0 0 6px">Seu bônus</p>
          <p style="color:rgba(255,255,255,0.85);font-size:14.5px;line-height:1.55;margin:0"><b>Inglês Cantado:</b> os blocos essenciais do inglês em música, pra treinar o ouvido no trânsito ou na academia. Fica dentro do app, no botão <b>Bônus · Inglês Cantado</b>.</p>
        </div>

        ${isNew && password ? `
        <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:14px 18px;margin-bottom:18px">
          <p style="color:rgba(255,255,255,0.45);font-size:11px;text-transform:uppercase;letter-spacing:1px;margin:0 0 8px">Se algum dia o app pedir login</p>
          <p style="color:#fff;font-size:14px;margin:0 0 4px"><strong>E-mail:</strong> ${email}</p>
          <p style="color:#fff;font-size:14px;margin:0"><strong>Senha:</strong> <code style="background:rgba(78,205,196,0.15);color:#4ECDC4;padding:2px 8px;border-radius:4px;font-size:15px;letter-spacing:1px">${password}</code></p>
        </div>` : ''}
        <p style="color:rgba(255,255,255,0.55);font-size:13px;line-height:1.6;text-align:center;margin:0">Guarde este e-mail: o botão acima sempre abre o seu app.<br>Precisa de ajuda? Responda este e-mail ou chame no WhatsApp <a href="https://wa.me/5511956091942" style="color:#4ECDC4">(11) 95609-1942</a>.</p>
      </div>
    </div>`
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Rota da Fluência <contato@acesso.fluencyroute.com.br>',
      to: email,
      subject: 'Seu app chegou: toque pra abrir',
      html,
    }),
  }).catch(e => console.error('[Kiwify] E-mail Rota Essencial falhou:', e.message))
}

async function sendWelcomeEmail(email: string, name: string, password: string | null, isNew: boolean) {
  if (!RESEND_API_KEY) return
  const firstName = (name || '').split(' ')[0] || 'aluno'
  // 25/11/2026: o APP volta a ser a entrega principal. Os pedidos de reembolso de nov/26 diziam
  // "o produto do vídeo é um, na compra é outro" e "vende como app no celular, só tenho acesso pelo
  // computador": a VSL vende o app de Friends (a Rota) e o e-mail mandava pro curso da Kiwify com o app
  // como bônus. A Rota (com o treino livre da Manu junto) foi publicada no app.fluencyroute.com.br hoje.
  const htmlApp = `
    <div style="font-family:'Inter',sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;border-radius:16px;overflow:hidden">
      <div style="padding:36px 32px 28px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.06)">
        <h1 style="color:#fff;font-size:23px;margin:0">Seu app <span style="color:#4ECDC4">Fluency Route</span> chegou</h1>
        <p style="color:rgba(255,255,255,0.6);font-size:14px;margin-top:8px">${firstName}, seu acesso está liberado. É só abrir no celular 👇</p>
      </div>
      <div style="padding:28px 32px 32px">
        <table style="width:100%;border-collapse:collapse;margin:0 0 22px">
          <tr><td style="vertical-align:top;padding:0 12px 14px 0;color:#4ECDC4;font-weight:800;font-size:16px">1.</td>
            <td style="padding-bottom:14px;color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6">Abra o app pelo <b>celular</b> (botão abaixo) e entre com o e-mail e a senha deste e-mail.</td></tr>
          <tr><td style="vertical-align:top;padding:0 12px 14px 0;color:#4ECDC4;font-weight:800;font-size:16px">2.</td>
            <td style="padding-bottom:14px;color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6">Comece pelo <b>Listening</b>: ouve as cenas de Friends com e sem legenda. Depois vá no <b>Shadowing</b>, imite a cena e grave a sua voz. Uns 10 a 15 minutos por dia já fazem diferença.</td></tr>
          <tr><td style="vertical-align:top;padding:0 12px 0 0;color:#4ECDC4;font-weight:800;font-size:16px">3.</td>
            <td style="color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6">No celular, toque em <b>Compartilhar → Adicionar à Tela de Início</b> e o app fica com ícone, igual a qualquer outro.</td></tr>
        </table>
        ${isNew && password ? `
        <div style="background:rgba(78,205,196,0.07);border:1px solid rgba(78,205,196,0.3);border-radius:12px;padding:18px 20px;margin-bottom:18px">
          <p style="color:rgba(255,255,255,0.45);font-size:11px;text-transform:uppercase;letter-spacing:1px;margin:0 0 10px">Seus dados de acesso</p>
          <p style="color:#fff;font-size:14px;margin:0 0 6px"><strong>E-mail:</strong> ${email}</p>
          <p style="color:#fff;font-size:14px;margin:0"><strong>Senha:</strong> <code style="background:rgba(78,205,196,0.15);color:#4ECDC4;padding:2px 8px;border-radius:4px;font-size:16px;letter-spacing:1px">${password}</code></p>
        </div>` : `
        <p style="color:rgba(255,255,255,0.7);font-size:13.5px;line-height:1.6;margin:0 0 18px">Entre com o mesmo e-mail e a senha que você já tem.</p>`}
        <a href="https://app.fluencyroute.com.br/manu" style="display:block;text-align:center;padding:17px;background:#4ECDC4;color:#000;font-weight:800;font-size:15px;border-radius:10px;text-decoration:none;margin-bottom:12px">ENTRAR NO APP →</a>
        <p style="color:rgba(255,255,255,0.45);font-size:12.5px;line-height:1.6;text-align:center;margin:0 0 20px">Esqueceu a senha? Entre <b>sem senha</b> em <a href="https://fluencyroute.com.br/acesso" style="color:#4ECDC4">fluencyroute.com.br/acesso</a></p>
        <p style="color:rgba(255,255,255,0.55);font-size:12.5px;line-height:1.6;text-align:center;margin:0">Também tem as aulas do Marcos na área de membros: <a href="${KIWIFY_COURSE_URL}" style="color:#A78BFA">abrir as aulas</a>.<br>Qualquer dúvida, responda este e-mail.</p>
      </div>
    </div>`
  const html = `
    <div style="font-family:'Inter',sans-serif;max-width:520px;margin:0 auto;background:#0A0A0A;border-radius:16px;overflow:hidden">
      <div style="padding:36px 32px 28px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.06)">
        <h1 style="color:#fff;font-size:23px;margin:0">Bem-vindo ao <span style="color:#4ECDC4">Fluency Route</span></h1>
        <p style="color:rgba(255,255,255,0.55);font-size:14px;margin-top:8px">${firstName}, seu acesso está liberado. Comece pela aula inaugural 👇</p>
      </div>
      <div style="padding:28px 32px 32px">
        <p style="color:rgba(255,255,255,0.75);font-size:14px;line-height:1.7;margin:0 0 18px">
          O caminho é simples e tem <strong style="color:#fff">ordem</strong>. Faça assim:
        </p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 22px">
          <tr><td style="vertical-align:top;padding:0 12px 14px 0;color:#4ECDC4;font-weight:800;font-size:16px">1.</td>
            <td style="padding-bottom:14px;color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6">Entre na <b>área do curso</b> (botão verde). É onde estão as aulas do Marcos, na ordem certa: comece pelo módulo <b>COMECE AQUI</b> e assista a aula inaugural.</td></tr>
          <tr><td style="vertical-align:top;padding:0 12px 14px 0;color:#4ECDC4;font-weight:800;font-size:16px">2.</td>
            <td style="padding-bottom:14px;color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6">Siga a sequência: Fase Zero, Fase 1 e os Treinos Concentrados. Uma aula por dia já resolve.</td></tr>
          <tr><td style="vertical-align:top;padding:0 12px 0 0;color:#A78BFA;font-weight:800;font-size:16px">+</td>
            <td style="color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6"><b style="color:#A78BFA">Bônus: o app de treino com a MANU</b> (Listening e Shadowing com cenas de série). É nível intermediário: use quando bater a primeira meta do curso. Os dados estão abaixo, guarde.</td></tr>
        </table>
        <a href="${KIWIFY_COURSE_URL}" style="display:block;text-align:center;padding:17px;background:#4ECDC4;color:#000;font-weight:800;font-size:15px;border-radius:10px;text-decoration:none;margin-bottom:12px">ENTRAR NA ÁREA DO CURSO →</a>
        <p style="color:rgba(255,255,255,0.45);font-size:12px;line-height:1.6;text-align:center;margin:0 0 22px">Lá o login é com este mesmo e-mail (a Kiwify também te mandou um e-mail de acesso).</p>
        ${isNew && password ? `
        <div style="background:rgba(167,139,250,0.06);border:1px solid rgba(167,139,250,0.25);border-radius:12px;padding:18px 20px;margin-bottom:18px">
          <p style="color:rgba(255,255,255,0.4);font-size:11px;text-transform:uppercase;letter-spacing:1px;margin:0 0 10px">Bônus · app de treino (app.fluencyroute.com.br)</p>
          <p style="color:#fff;font-size:14px;margin:0 0 6px"><strong>E-mail:</strong> ${email}</p>
          <p style="color:#fff;font-size:14px;margin:0"><strong>Senha:</strong> <code style="background:rgba(167,139,250,0.12);color:#A78BFA;padding:2px 8px;border-radius:4px;font-size:16px;letter-spacing:1px">${password}</code></p>
        </div>
        ` : `
        <div style="background:rgba(167,139,250,0.06);border:1px solid rgba(167,139,250,0.25);border-radius:12px;padding:14px 20px;margin-bottom:18px">
          <p style="color:rgba(255,255,255,0.7);font-size:13px;line-height:1.6;margin:0">Bônus · app de treino: <b>app.fluencyroute.com.br</b>, com o mesmo login de sempre.</p>
        </div>
        `}
        <p style="color:rgba(255,255,255,0.45);font-size:12.5px;line-height:1.6;text-align:center;margin:0">Perdeu a senha do app? Entre <b>sem senha</b> em <a href="https://fluencyroute.com.br/acesso" style="color:#4ECDC4">fluencyroute.com.br/acesso</a><br>Qualquer dúvida, responda este e-mail.</p>
      </div>
    </div>`
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Rota da Fluência <contato@acesso.fluencyroute.com.br>',
      to: email,
      subject: isNew ? 'Seu app chegou: entre pelo celular' : 'Pagamento confirmado: seu app Fluency Route',
      html: htmlApp, // 25/11: app como entrega principal (o html antigo, curso Kiwify + app bônus, ficou acima só de referência)
    }),
  }).catch(e => console.error('[Kiwify] Email failed:', e.message))
}

/* ── WhatsApp: Cloud API OFICIAL (Meta) ──────────────────────────────
   Z-API desativada de vez (baniu o número pessoal em 28/07).
   Liga sozinho quando WA_CLOUD_TOKEN + WA_CLOUD_PHONE_ID existirem na
   Vercel (número novo dedicado, portfólio empresarial próprio).
   Regra da Meta: mensagem iniciada pela empresa exige TEMPLATE aprovado;
   texto livre só dentro da janela de 24h após o cliente mandar msg. */
const WA_TOKEN = process.env.WA_CLOUD_TOKEN || ''
const WA_PHONE_ID = process.env.WA_CLOUD_PHONE_ID || ''
const waPronto = () => !!(WA_TOKEN && WA_PHONE_ID)

/* 28/11/2026: 4 de 6 compradores nunca receberam o acesso no zap (131026 undeliverable): número dos EUA (1 786…)
   virava 55 1786…, e celular BR sem o 9 (DDD + 8 dígitos). Normaliza antes de mandar. */
function waNumero(raw: string): string {
  const p = String(raw || '').replace(/\D/g, '').replace(/^0+/, '')
  if (p.startsWith('55') && (p.length === 12 || p.length === 13)) {
    // 55 + DDD + 8 dígitos = celular sem o 9 (fixo não tem WhatsApp pessoal; o caso Cleiton "92 5497…" só entregou com o 9)
    if (p.length === 12) return p.slice(0, 4) + '9' + p.slice(4)
    return p
  }
  if (p.length === 11 && p[2] === '9') return '55' + p // DDD + 9xxxx-xxxx
  if (p.length === 10) return '55' + p.slice(0, 2) + '9' + p.slice(2)
  if (p.length >= 11) return p // já veio com código de outro país (ex.: EUA = 1 + 10 dígitos)
  return '55' + p
}

async function sendWhatsApp(phone: string, message: string) {
  if (!waPronto()) { console.log('[WA] transporte desligado — aguardando Cloud API'); return }
  const to = waNumero(phone)
  await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: message } }),
  })
}

/* template de utilidade (ex.: acesso_d0 com {{1}}=nome {{2}}=email {{3}}=senha) */
async function sendWhatsAppTemplate(phone: string, template: string, params: string[]) {
  if (!waPronto()) { console.log(`[WA] template ${template} não enviado — Cloud API off`); return }
  const to = waNumero(phone)
  await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: {
        name: template, language: { code: 'pt_BR' },
        components: [{ type: 'body', parameters: params.map(t => ({ type: 'text', text: t })) }],
      },
    }),
  })
}

/* acesso_um_toque: {{1}}=nome no corpo, botão 0 = sufixo com o e-mail (entra direto). true se a Meta aceitou. */
async function sendAcessoUmToque(phone: string, nome: string, email: string): Promise<boolean> {
  if (!waPronto()) return false
  const to = waNumero(phone)
  const r = await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: {
        name: 'acesso_um_toque', language: { code: 'pt_BR' },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: nome }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: encodeURIComponent(email.toLowerCase()) }] },
        ],
      },
    }),
  })
  const j = await r.json().catch(() => ({}))
  return !!j?.messages?.[0]?.id
}

// ── HMAC signature verification (Kiwify signs with SHA1) ──
// 29/11/2026: o produto novo "Rota da Fluência Essencial" (só venda, sem área de membros da Kiwify) tem webhook
// próprio, e a Kiwify gera um token por webhook (campo travado). Aceita os dois: KIWIFY_WEBHOOK_TOKEN (Inglês
// Funcional) e KIWIFY_WEBHOOK_TOKEN_2 (Rota da Fluência Essencial).
const KIWIFY_WEBHOOK_TOKENS = [process.env.KIWIFY_WEBHOOK_TOKEN, process.env.KIWIFY_WEBHOOK_TOKEN_2]
  .map(t => (t || '').trim())
  .filter(Boolean)

function verifyKiwifySignature(rawBody: string, signatureFromUrl: string | null): boolean {
  if (!KIWIFY_WEBHOOK_TOKENS.length) return true // no token → trust mode (dev only)
  if (!signatureFromUrl) return false
  return KIWIFY_WEBHOOK_TOKENS.some(token => {
    const expected = crypto.createHmac('sha1', token).update(rawBody).digest('hex')
    try {
      const a = Buffer.from(expected, 'utf8')
      const b = Buffer.from(signatureFromUrl, 'utf8')
      if (a.length !== b.length) return false
      return crypto.timingSafeEqual(a, b)
    } catch {
      return expected === signatureFromUrl
    }
  })
}

/** Produto novo só de venda (29/11): a entrega é 100% nossa (e-mail + WhatsApp), sem área de membros da Kiwify. */
const ehRotaEssencial = (productName: string) => /rota da flu[eê]ncia essencial/i.test(productName || '')

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const url = new URL(req.url)
    const signature = url.searchParams.get('signature') || url.searchParams.get('token')

    if (!verifyKiwifySignature(rawBody, signature)) {
      console.warn('[Kiwify] Invalid signature — rejected')
      return NextResponse.json({ error: 'invalid_signature' }, { status: 401 })
    }

    const body = JSON.parse(rawBody)

    // 09/12/2026: o EBOOK DA FLUÊNCIA (low ticket R$19) tem pixel PRÓPRIO (3873282292821989) e webhook próprio
    // (/api/ebook-kiwify-webhook). Venda dele NUNCA entra aqui: senão vira Purchase no pixel 938 do curso
    // (suja a bidcap e põe o comprador do ebook no público de exclusão "compradores") e dispara recuperação do curso.
    // 10/12/2026: a "Rota da Fluência" de R$27 (curso em vídeo do funil do ebook, Kiwify 0e9bc1f0-f4b6-11f1-a341-bb7cafa9bfee)
    // também é low ticket do funil do ebook: vai pro /api/ebook-kiwify-webhook. Reconhecida pelo ID (o nome não tem "ebook").
    if (String(body.Product?.product_id || body.product_id || '') === '0e9bc1f0-f4b6-11f1-a341-bb7cafa9bfee' ||
        /ebook/i.test(String(body.Product?.product_name || body.product_name || ''))) {
      return NextResponse.json({ ok: true, skipped: 'ebook_low_ticket' })
    }

    // Kiwify sends order_status: 'paid' for approved purchases
    const status = body.order_status

    // ═══ REEMBOLSO / CHARGEBACK — corta o acesso e avisa ═══
    const eventType = String(body.webhook_event_type || '')
    const isRefund = status === 'refunded' || status === 'chargedback' || /refund|chargeback/i.test(eventType)
    if (isRefund) {
      const refCustomer = body.Customer || body.customer || {}
      const refEmail = String(refCustomer.email || '').toLowerCase().trim()
      const refOrderId = String(body.order_id || '')
      const nowIso = new Date().toISOString()
      const H = {
        'apikey': SUPA_SERVICE_KEY,
        'Authorization': `Bearer ${SUPA_SERVICE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
      }

      // 1. marca o pedido
      let marcados = 0
      if (refOrderId) {
        const r1 = await fetch(`${SUPA_URL}/rest/v1/orders?pagarme_order_id=eq.${encodeURIComponent(refOrderId)}`, {
          method: 'PATCH', headers: H, body: JSON.stringify({ status: 'refunded', refunded_at: nowIso }),
        })
        marcados = ((await r1.json().catch(() => [])) as any[]).length || 0
      }
      if (marcados === 0 && refEmail) {
        await fetch(`${SUPA_URL}/rest/v1/orders?customer_email=ilike.${encodeURIComponent(refEmail)}&status=eq.paid`, {
          method: 'PATCH', headers: H, body: JSON.stringify({ status: 'refunded', refunded_at: nowIso }),
        }).catch(() => {})
      }

      // 2. corta o acesso (subscriptions do pedido; fallback: todas do usuário)
      let subsCortadas = 0
      if (refOrderId) {
        const r2 = await fetch(`${SUPA_URL}/rest/v1/subscriptions?pagarme_order_id=eq.${encodeURIComponent(refOrderId)}`, {
          method: 'PATCH', headers: H, body: JSON.stringify({ status: 'refunded', expires_at: nowIso }),
        })
        subsCortadas = ((await r2.json().catch(() => [])) as any[]).length || 0
      }
      if (subsCortadas === 0 && refEmail) {
        const uid = await findUserIdByEmail(refEmail)
        if (uid) {
          await fetch(`${SUPA_URL}/rest/v1/subscriptions?user_id=eq.${uid}&status=eq.active`, {
            method: 'PATCH', headers: H, body: JSON.stringify({ status: 'refunded', expires_at: nowIso }),
          }).catch(() => {})
        }
      }

      // 3. avisa Marcos por e-mail (WhatsApp está fora do ar)
      if (RESEND_API_KEY) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Rota da Fluência <contato@acesso.fluencyroute.com.br>',
            to: 'marcoslobao1991@gmail.com',
            subject: `🔴 ${status === 'chargedback' || /chargeback/i.test(eventType) ? 'CHARGEBACK' : 'Reembolso'} Kiwify — ${refEmail}`,
            html: `<p>Evento: <b>${eventType || status}</b></p><p>Cliente: <b>${refEmail}</b></p><p>Pedido: ${refOrderId || '—'}</p><p>Acesso cortado automaticamente (subscription encerrada).</p>`,
          }),
        }).catch(() => {})
      }

      console.log(`[Kiwify] REFUND processado: ${refEmail} order=${refOrderId}`)
      return NextResponse.json({ ok: true, refund: true })
    }

    if (status !== 'paid') {
      // 26/11/2026: pix gerado / boleto / cartão recusado / carrinho abandonado → fila de recuperação (WhatsApp oficial)
      const tipoRec = tipoDo(body)
      if (tipoRec) {
        await capturar(body, tipoRec).catch(e => console.error('[recuperacao] captura', e?.message))
        return NextResponse.json({ ok: true, recuperacao: tipoRec })
      }
      return NextResponse.json({ ok: true, skipped: status })
    }

    const customer = body.Customer || body.customer || {}
    const email = (customer.email || '').toLowerCase().trim()
    const name = customer.full_name || ''
    const firstName = name.split(' ')[0] || 'aluno'
    const phone = (customer.mobile || customer.phone || '').replace(/\D/g, '')
    const orderId = body.order_id || body.subscription_id || String(Date.now())
    await pagou(email, phone).catch(() => {})

    // Kiwify sends monetary values in CENTS (integer). Normalize both units.
    // Compra de fora do Brasil vem na moeda do comprador: aqui vira sempre real.
    const { cents: valueCents } = valorKiwifyEmReais(body)
    const valueReais = valueCents / 100
    const productName = body.Product?.product_name || 'Fluency Route'
    const eventId = `kiwify-${orderId}`

    // ═══ ATOMIC DEDUP VIA INSERT ═══
    // Use the UNIQUE constraint on orders.pagarme_order_id as the dedup anchor.
    // If the INSERT returns 409 Conflict we know another invocation already
    // processed this order — we must skip CAPI/email/WhatsApp to avoid doubling
    // Purchase events in Meta Events Manager. This replaces the SELECT-then-INSERT
    // pattern which had a race condition under concurrent webhook retries.
    const insertRes = await fetch(`${SUPA_URL}/rest/v1/orders`, {
      method: 'POST',
      headers: {
        'apikey': SUPA_SERVICE_KEY,
        'Authorization': `Bearer ${SUPA_SERVICE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({
        pagarme_order_id: orderId,
        customer_name: name,
        customer_email: email,
        product: productName,
        amount_cents: valueCents,
        payment_method: 'kiwify',
        status: 'paid',
      }),
    })
    if (insertRes.status === 409) {
      console.log(`[Kiwify] Duplicate webhook for order ${orderId} — race blocked by unique constraint, skipping CAPI`)
      return NextResponse.json({ ok: true, duplicate: true })
    }
    if (!insertRes.ok) {
      const errTxt = await insertRes.text().catch(() => '')
      console.error(`[Kiwify] orders insert failed HTTP ${insertRes.status}: ${errTxt.slice(0, 200)} — aborting to avoid orphaned CAPI`)
      return NextResponse.json({ error: 'order_insert_failed', status: insertRes.status }, { status: 500 })
    }
    await gravarLiquidoKiwify(body, orderId, SUPA_URL, SUPA_SERVICE_KEY)

    // ═══ 1a. CART STITCHING — 4-strategy resolver ═══
    // Empirical truth (confirmed 2026-04-15 with real Fluency + Maestro orders):
    //   • Kiwify DOES forward: utm_*, sck (Vturb session ID)
    //   • Kiwify DOES NOT forward: custom params (s_id), fbclid
    //
    // Primary stitch key is `sck` (Vturb) because it's reliably forwarded.
    // The landing persists sck into a fresh stitch row at CTA mousedown,
    // capturing the sck that Vturb injected into the CTA href after load.
    const trackingParams: Record<string, any> =
      body.TrackingParameters || body.tracking_parameters || body.trackingParameters || {}
    const fbclidFromWebhook: string | null = trackingParams.fbclid || body.fbclid || null
    const sckFromWebhook: string | null = trackingParams.sck || body.sck || null

    let sessionId: string | null =
      trackingParams.s1 || trackingParams.s_id || trackingParams.session_id || body.s_id || null

    if (!sessionId) {
      const smuggleSrc = String(trackingParams.utm_content || trackingParams.utm_term || '')
      const m = smuggleSrc.match(/(?:^|[|&,\s])sid=([a-z0-9]+)/i)
      if (m) sessionId = m[1]
    }

    let stitched: Record<string, any> = await lookupStitchedBySessionId(sessionId || '')
    let stitchMode: 'sid' | 'sck' | 'fbclid' | 'miss' = stitched.session_id ? 'sid' : 'miss'

    // PRIMARY fallback: sck (Vturb) — works because Kiwify forwards it
    if (!stitched.session_id && sckFromWebhook) {
      stitched = await lookupStitchedBySck(sckFromWebhook)
      if (stitched.sck) stitchMode = 'sck'
    }

    // SECONDARY fallback: fbclid (rare, Kiwify usually drops it)
    if (!stitched.session_id && !stitched.sck && fbclidFromWebhook) {
      stitched = await lookupStitchedByFbclid(fbclidFromWebhook)
      if (stitched.fbclid) stitchMode = 'fbclid'
    }
    console.log(`[Kiwify trace] stitch=${stitchMode} sid=${sessionId} sck=${sckFromWebhook ? 'present' : 'none'} fbclid=${fbclidFromWebhook ? 'present' : 'none'} | order=${orderId} email=${email}`)
    console.log(`[Kiwify trace] stitch_row=${JSON.stringify({ fbc: !!stitched.fbc, fbp: !!stitched.fbp, ip: !!stitched.ip, ua: !!stitched.ua, fbclid: !!stitched.fbclid, sck: !!stitched.sck })}`)
    console.log(`[Kiwify trace] kiwify_params=${JSON.stringify(trackingParams).slice(0,500)}`)

    // ═══ 1b. ATRIBUIÇÃO — persiste UTMs, sck e click IDs do Google no pedido ═══
    // A sessão costurada carrega o utm_content com o ad_id do Meta, porque o
    // url_tags dos criativos é utm_content={{ad.name}}|{{ad.id}}. Gravar isso no
    // pedido é o que liga a venda REAL da Kiwify ao anúncio que a gerou — sem
    // isso a venda fica no banco órfã (era o caso das 481 primeiras, medido em
    // 26/08/2026: zero orders com utm_content). Também é o que permite o
    // /api/google-conversions exportar a compra pro Google Ads com valor real.
    // Fonte preferida é a sessão costurada (é quem tem os IDs); o que a Kiwify
    // repassa entra só como fallback.
    // Fire-and-forget: falha aqui (ex: coluna não migrada) não pode afetar
    // CAPI/email — PostgREST rejeita a row inteira se receber coluna desconhecida.
    const attribution: Record<string, string> = {}
    for (const k of ['gclid', 'gbraid', 'wbraid']) {
      if (stitched[k]) attribution[k] = stitched[k]
    }
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const v = stitched[k] || trackingParams[k]
      if (v) attribution[k] = String(v).slice(0, 500)
    }
    const sckForOrder = stitched.sck || sckFromWebhook
    if (sckForOrder) attribution.vturb_sck = String(sckForOrder).slice(0, 200)

    if (Object.keys(attribution).length > 0) {
      fetch(`${SUPA_URL}/rest/v1/orders?pagarme_order_id=eq.${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: {
          apikey: SUPA_SERVICE_KEY,
          Authorization: `Bearer ${SUPA_SERVICE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(attribution),
      }).then(r => {
        if (!r.ok) console.warn(`[Kiwify] attribution patch failed HTTP ${r.status} — confira as colunas: ${Object.keys(attribution).join(',')}`)
        else console.log(`[Kiwify trace] attribution gravada: ${Object.keys(attribution).join(',')} | order=${orderId}`)
      }).catch(e => console.warn('[Kiwify] attribution patch failed:', e?.message))
    }

    // ═══ 1b. META CAPI — Purchase (fully enriched) ═══
    const address = customer.address || customer.Address || {}
    const cpfRaw = String(customer.CPF || customer.cpf || customer.document || '').replace(/\D/g, '')

    const userData: Record<string, any> = {
      country: [hash('br')],
    }
    if (email) userData.em = [hash(email)]
    // Phone E.164: prefix 55 + strip leading zeros (Meta rejeita se tiver 0 à esquerda)
    if (phone) {
      const phoneE164 = phone.startsWith('55') ? phone : '55' + phone.replace(/^0+/, '')
      userData.ph = [hash(phoneE164)]
    }
    if (name) {
      const parts = name.split(' ').filter(Boolean)
      if (parts[0]) userData.fn = [hash(parts[0])]
      if (parts.length > 1) userData.ln = [hash(parts.slice(1).join(' '))]
    }
    if (cpfRaw) userData.external_id = [hash(cpfRaw)]
    // City normalizada: lowercase + strip accent + strip spaces (formato Meta)
    if (address.city) {
      const normCity = String(address.city)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\s/g, '')
      userData.ct = [hash(normCity)]
    }
    if (address.state) userData.st = [hash(String(address.state).toLowerCase().trim())]
    const zipRaw = String(address.zipcode || address.zip_code || address.zip || '').replace(/\D/g, '')
    if (zipRaw) userData.zp = [hash(zipRaw)]

    // fbc: prefer the persisted _fbc cookie from stitch, else reconstruct
    // from fbclid (Kiwify forwards fbclid even when it drops our s_id).
    const effectiveFbclid: string | null = stitched.fbclid || fbclidFromWebhook
    if (stitched.fbc) {
      userData.fbc = stitched.fbc
    } else if (effectiveFbclid) {
      const clickTs = stitched.created_at ? Date.parse(stitched.created_at) : Date.now()
      const fbcReconstructed = fbcFromFbclid(effectiveFbclid, clickTs)
      if (fbcReconstructed) userData.fbc = fbcReconstructed
    }
    if (stitched.fbp) userData.fbp = stitched.fbp
    if (stitched.ip) userData.client_ip_address = stitched.ip
    if (stitched.ua) userData.client_user_agent = stitched.ua

    const capiBody: Record<string, any> = {
      data: [{
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: 'website',
        event_source_url: 'https://fluencyroute.com.br/obrigado',
        user_data: userData,
        custom_data: {
          currency: 'BRL',
          value: valueReais,
          content_name: productName,
          content_type: 'product',
          content_ids: ['fluency-annual'],
          num_items: 1,
          order_id: orderId,
        },
      }],
    }
    // Switch global test mode via env var (set → aparece em Events Manager Test
    // Events, NÃO conta nas campanhas; unset → prod normal).
    if (process.env.META_TEST_EVENT_CODE) {
      capiBody.test_event_code = process.env.META_TEST_EVENT_CODE
    }
    // 29/11: compra de TESTE (pedido "QA-…" + e-mail do nosso domínio, assinada com o token) NÃO vai pra Meta
    // nem avisa venda: serve pra conferir a entrega (conta, e-mail, WhatsApp) sem sujar a métrica.
    const ehQa = /^QA-/.test(String(orderId)) && /@acesso\.fluencyroute\.com\.br$/.test(email)
    const metaRes = ehQa ? { events_received: 1, qa: true } : await fetch(`${META_API}?access_token=${ACCESS_TOKEN}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(capiBody),
    }).then(r => r.json()).catch((e) => ({ error: { message: `fetch threw: ${e?.message || 'unknown'}` } }))

    console.log(`[CAPI] Purchase ${orderId}: ${JSON.stringify(metaRes)}`)

    // ═══ PATCH orders row with tracking diagnostics ═══
    // The orders row was inserted at the top of the handler as dedup anchor,
    // before the stitch lookup. Now that we have user_data enriched, update
    // the row so monitoring and audits can see exactly what was sent to Meta.
    // These columns already exist in the orders schema (meta_fbc/meta_fbp/
    // meta_event_id) — we just weren't populating them before.
    try {
      const patchBody: Record<string, any> = {
        meta_event_id: eventId,
        updated_at: new Date().toISOString(),
      }
      if (userData.fbc) patchBody.meta_fbc = String(userData.fbc).slice(0, 500)
      if (userData.fbp) patchBody.meta_fbp = String(userData.fbp).slice(0, 500)
      await fetch(`${SUPA_URL}/rest/v1/orders?pagarme_order_id=eq.${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: {
          apikey: SUPA_SERVICE_KEY,
          Authorization: `Bearer ${SUPA_SERVICE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(patchBody),
      }).catch(e => console.warn('[Kiwify] orders PATCH meta_* failed:', e?.message))
    } catch (e: any) {
      console.warn('[Kiwify] orders PATCH block threw:', e?.message)
    }

    // ═══ CAPI FAILURE ALERT — warn Marcos on WhatsApp if Meta didn't accept the event ═══
    const capiOk = metaRes && !metaRes.error && metaRes.events_received === 1
    if (!capiOk) {
      const reason = metaRes?.error?.message || metaRes?.error || 'events_received != 1'
      const alertMsg = `🚨 *CAPI Purchase FAIL — Fluency Route*

order: ${orderId}
email: ${email}
valor: R$${valueReais.toFixed(2)}
motivo: ${typeof reason === 'string' ? reason : JSON.stringify(reason)}
trace: ${metaRes?.fbtrace_id || 'none'}

Investigar: Meta Events Manager → Diagnóstico`
      sendWhatsApp(MARCOS_PHONE, alertMsg).catch(e =>
        console.error('[Kiwify] Failed to send CAPI alert:', e?.message)
      )
    }

    // ═══ 2. CRIAR CONTA SUPABASE ═══
    let password: string | null = null
    let isNew = false

    const { user, password: newPass } = await createUser(email, name, phone)
    if (user?.id) {
      password = newPass
      isNew = true
      await createSubscription(user.id, orderId, phone)
      console.log(`[Kiwify] User created: ${email}, id: ${user.id}`)
    } else {
      // User already exists — find by RPC and activate subscription
      const existingId = await findUserIdByEmail(email)
      if (existingId) {
        await createSubscription(existingId, orderId, phone)
        console.log(`[Kiwify] Existing user ${email} (${existingId}), subscription activated`)
      } else {
        console.error(`[Kiwify] User ${email} not found even by RPC`)
      }
    }

    // ═══ 3. EMAIL DE BOAS-VINDAS ═══
    // 24/08/2026 DESLIGADO (decisão do Marcos): o único e-mail de acesso é o da
    // própria Kiwify. O app (bônus) se entra pelo módulo BÔNUS → /acesso, sem
    // senha. Dois e-mails de acesso = ambiguidade = reembolso. Religa com
    // SEND_WELCOME_EMAIL=1 na Vercel.
    // 07/12/2026 (Marcos): quem compra o produto antigo "Inglês Funcional" (checkout DlmRal3 ou link velho salvo
    // antes de 29/11) também recebe a entrega do APP, igual à Rota Essencial: "vai direto pro app, é melhor do que
    // a área de membros da Kiwify". Pedido de R$0 (liberação manual/legado) fica de fora.
    const soApp = ehRotaEssencial(productName) || (/ingl[eê]s funcional/i.test(productName || '') && valueReais > 0)
    if (soApp) {
      // 29/11: produto só de venda → a Kiwify não entrega nada; este e-mail É a entrega (sempre ligado)
      await sendEmailRotaEssencial(email, name, password, isNew)
    } else if (process.env.SEND_WELCOME_EMAIL === '1') {
      await sendWelcomeEmail(email, name, password, isNew)
    } else {
      console.log(`[Kiwify] welcome e-mail SKIPPED (desligado 24/08) — ${email}`)
    }

    // ═══ 4. WHATSAPP — acesso do aluno (template acesso_d0, Cloud API) ═══
    // Mensagem antiga mandava o aluno "esperar o acesso da Kiwify" — era
    // parte da confusão. O template novo aponta SÓ pra plataforma + MANU.
    if (phone) {
      // 26/11/2026: acesso_d0 (com senha) foi recusado pela Meta (categoria). Template novo sem senha,
      // botão → fluencyroute.com.br/acesso (entra só com o e-mail). Número oficial +55 11 95609-1942.
      // 27/11/2026: compradores diziam "não abre" (travavam em digitar o e-mail no /acesso). Template novo acesso_um_toque:
      // o botão já leva /acesso?auto=1&email=<e-mail> e entra direto. Se a Meta recusar (ainda não aprovado etc.), cai no antigo.
      const okUmToque = await sendAcessoUmToque(phone, firstName || 'tudo bem', email).catch(() => false)
      // 29/11: no produto só de venda o reserva é pedido_acesso_liberado (só o app); acesso_app_e_aulas tem botão pra Kiwify
      if (!okUmToque) await sendWhatsAppTemplate(phone, soApp ? 'pedido_acesso_liberado' : 'acesso_app_e_aulas', [
        firstName || 'tudo bem',
        email,
      ]).catch(e => console.error(`[WhatsApp] Falha aluno ${phone}:`, e.message))
    }

    // ═══ 5. AVISA MARCOS — e-mail com WhatsApp de 1 CLIQUE ═══
    // Ponte até a Cloud API: o e-mail traz um botão wa.me com a mensagem de
    // acesso PRONTA (nome, e-mail, senha). Marcos toca, confere e envia do
    // próprio celular — conversa manual, zero risco de ban.
    if (RESEND_API_KEY && !ehQa) {
      const msgAluno = `Oi ${firstName}! Aqui é o Marcos, do Rota da Fluência 😊\n\nSua compra foi aprovada — obrigado pela confiança!\n\n🎉 E você chegou em boa hora: a Fluency Route está de PLATAFORMA NOVA, e o seu curso completo já te espera nela:\n👉 app.fluencyroute.com.br\n\n(responde aqui com um "oi" que o link fica clicável pra você 😉 e já salva nos favoritos!)\n\nSeus dados de acesso:\nE-mail: ${email}\nSenha: ${password || 'a que você já usa (ou entre sem senha: fluencyroute.com.br/acesso)'}\n\nAh, e o melhor da plataforma nova: a MANU, sua teacher particular de IA, já está lá te esperando — entra e diz oi pra ela! 💜\n\n(O e-mail da Kiwify é só o comprovante do pagamento — o curso mora no link aqui de cima 😉)\n\nQualquer coisa me chama por aqui!`
      const foneAluno = phone ? (phone.startsWith('55') ? phone : `55${phone}`) : ''
      const linkZap = foneAluno ? `https://wa.me/${foneAluno}?text=${encodeURIComponent(msgAluno)}` : ''
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Rota da Fluência <contato@acesso.fluencyroute.com.br>',
          to: 'marcoslobao1991@gmail.com',
          subject: `💰 Venda R$${valueReais.toFixed(2)} — ${name}${foneAluno ? ' · WhatsApp em 1 clique' : ''}`,
          html: `<div style="font-family:sans-serif;max-width:480px">
            <h2 style="margin:0 0 12px">💰 Nova venda Kiwify</h2>
            <p style="margin:0 0 16px;line-height:1.7">👤 <b>${name}</b><br>📧 ${email}<br>📱 ${phone || 'sem telefone'}<br>💵 R$${valueReais.toFixed(2)} · ${productName}<br>${isNew ? '🆕 Conta criada' : '♻️ Conta existente'} · 🆔 ${orderId}</p>
            ${linkZap ? `<a href="${linkZap}" style="display:block;text-align:center;background:#25D366;color:#fff;font-weight:800;font-size:16px;padding:16px;border-radius:12px;text-decoration:none">📱 Mandar o acesso no WhatsApp (mensagem pronta)</a>
            <p style="color:#888;font-size:12px;margin-top:10px">Abre a conversa com a mensagem de boas-vindas preenchida — só conferir e enviar.</p>` : '<p style="color:#888">Comprador sem telefone — o e-mail de acesso já foi enviado.</p>'}
          </div>`,
        }),
      }).catch(e => console.error('[Venda] alerta email falhou:', e.message))
    }
    // 02/12/2026: aviso de venda por WhatsApp pro Marcos REMOVIDO. Era texto livre e a Meta recusava (131047, fora da
    // janela de 24 h) a cada venda, gerando e-mail de "recusa". Ele já recebe o aviso da Kiwify e o e-mail acima.

    return NextResponse.json({ ok: true, meta: metaRes, isNew })
  } catch (e: any) {
    console.error('[Kiwify Webhook] Error:', e.message)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
