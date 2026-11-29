// Vitrine do app do espanhol (Netflix Trick, 29/11/2026): o que o aluno JÁ tem, pra vitrine só oferecer o que falta.
// GET com Authorization: Bearer <access_token do Supabase> (a sessão que o spanish-app.html já guarda em esf4_sess).
// Responde { ok, email, nome, lifetime, fast, lite, talk }. Sem sessão válida → 401 (a vitrine mostra tudo, sem e-mail).
import { NextRequest, NextResponse } from 'next/server'

const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co'
const ANUAL_DESDE = '2026-11-28T17:00:00Z' // mesmo corte do /api/spanish-status: antes disso a compra já era vitalícia

export async function GET(req: NextRequest) {
  const key = process.env.SUPABASE_SERVICE_KEY?.trim()
  if (!key) return NextResponse.json({ ok: false }, { status: 500 })
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!tok) return NextResponse.json({ ok: false, error: 'sessao' }, { status: 401 })
  const H = { apikey: key, Authorization: `Bearer ${key}` }

  const u = await fetch(`${SUPA_URL}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${tok}` }, cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  const email = String(u?.email || '').toLowerCase()
  if (!email) return NextResponse.json({ ok: false, error: 'sessao' }, { status: 401 })

  const [acc, coach] = await Promise.all([
    fetch(`${SUPA_URL}/rest/v1/spanish_access?select=created_at&email=eq.${encodeURIComponent(email)}&order=created_at.asc&limit=1`, { headers: H, cache: 'no-store' }).then((r) => r.json()).catch(() => []),
    fetch(`${SUPA_URL}/rest/v1/spanish_coach?select=plano,talk_ate&email=eq.${encodeURIComponent(email)}&limit=1`, { headers: H, cache: 'no-store' }).then((r) => r.json()).catch(() => []),
  ])
  const desde = Array.isArray(acc) && acc[0]?.created_at
  const lifetime = !!u?.app_metadata?.spanish_lifetime || (!!desde && desde < ANUAL_DESDE)
  const c = Array.isArray(coach) ? coach[0] : null
  const plano = c?.plano || null
  return NextResponse.json({
    ok: true,
    email,
    nome: String(u?.user_metadata?.name || u?.user_metadata?.full_name || ''),
    lifetime,
    fast: plano === 'fast',
    lite: plano === 'lite',
    talk: !!c?.talk_ate && new Date(c.talk_ate).getTime() > Date.now(),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
