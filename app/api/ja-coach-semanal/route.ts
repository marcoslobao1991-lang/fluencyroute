// 16/12/2026 · 毎週の発音レポート (relatório semanal da Yui) do 速習コース = Fast-Track do JAPÃO.
// Cron toda segunda 00:00 UTC (09:00 no Japão), vercel.json. Pra cada comprador com app_metadata.latam_coach
// { lang: 'ja', plano: 'fast' } monta, com dados REAIS da conta:
//   - gravações do app (manu_gravacoes: nota da frase e nota por palavra) desta semana × semana passada
//   - palavras que subiram (< 70 na semana passada → ≥ 80 nesta) e as 3 mais fracas desta semana
//   - dias da missão marcados e nota do 発音チェック do coach (latam_coach.data)
// e manda por e-mail (Resend). Trava: latam_coach.rel = data do último envio (não repete em menos de 6 dias).
// Auth: Bearer CRON_SECRET (Vercel) ou ?key=CRON_SECRET. Teste: ?key=..&test=email@x.com (&dry=1 devolve o HTML sem enviar).
import { NextResponse } from 'next/server'
import crypto from 'crypto'

export const runtime = 'nodejs'
export const maxDuration = 300

const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co'
const DIA = 864e5

type Rec = { ts: number; score: number | null; words: { word: string; accuracy: number }[] | null }

function linkCoach(key: string, email: string) {
  const e = email.trim().toLowerCase()
  const sig = crypto.createHmac('sha256', key.trim()).update('latam-coach:' + e).digest('hex').slice(0, 24)
  return `https://fluencyroute.com.br/ja-coach.html?k=${Buffer.from(e, 'utf8').toString('base64url')}.${sig}`
}

function esc(s: string) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string)) }

function media(v: number[]) { return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null }

function porPalavra(recs: Rec[]) {
  const m: Record<string, number[]> = {}
  for (const r of recs) for (const w of r.words || []) {
    const k = String(w.word || '').toLowerCase().replace(/[^a-z']/g, '')
    // palavra pulada/sobrando não é pronúncia ruim (Azure: error Omission/Insertion, nota 0)
    if (k.length < 2 || typeof w.accuracy !== 'number' || /omission|insertion/i.test(String((w as any).error || ''))) continue
    ;(m[k] ||= []).push(w.accuracy)
  }
  // só palavra dita 2+ vezes: uma tentativa só é ruído (ex.: 'were' 7 pts numa frase)
  return Object.fromEntries(Object.entries(m).filter(([, v]) => v.length >= 2).map(([k, v]) => [k, media(v) as number]))
}

function montar(p: { nome: string; link: string; recs: Rec[]; agora: number; data: any }) {
  const { recs, agora, data } = p
  const esta = recs.filter((r) => r.ts >= agora - 7 * DIA), antes = recs.filter((r) => r.ts < agora - 7 * DIA && r.ts >= agora - 14 * DIA)
  const mEsta = media(esta.map((r) => r.score).filter((x): x is number => typeof x === 'number'))
  const mAntes = media(antes.map((r) => r.score).filter((x): x is number => typeof x === 'number'))
  const wE = porPalavra(esta), wA = porPalavra(antes)
  const subiram = Object.keys(wE).filter((k) => wA[k] != null && wA[k] < 70 && wE[k] >= 80).sort((a, b) => (wE[b] - wA[b]) - (wE[a] - wA[a])).slice(0, 3)
  const fracas = Object.keys(wE).filter((k) => wE[k] < 80).sort((a, b) => wE[a] - wE[b]).slice(0, 3)
  // missão do coach: dias marcados nos últimos 7 dias
  const feitos = Object.values((data && data.feitos) || {}).filter((d: any) => typeof d === 'string' && new Date(d + 'T12:00:00').getTime() >= agora - 7 * DIA).length
  const checks = (data && data.checks) || {}
  const sems = Object.keys(checks).map(Number).filter((s) => checks[s] && typeof checks[s].m === 'number').sort((a, b) => a - b)
  const ultCheck = sems.length ? checks[sems[sems.length - 1]].m : null

  const L: string[] = []
  const linha = (t: string) => L.push(`<p style="font-size:16px;line-height:1.8;margin:0 0 14px">${t}</p>`)
  const nome = p.nome ? esc(p.nome) + 'さん、' : ''
  if (!esta.length && !feitos) {
    linha(`${nome}今週はまだ練習の記録がありませんでした。忙しい週もありますよね。`)
    linha('今日は<b>5分だけ</b>で大丈夫です。アプリでシーンを1つ選んで、1行だけシャドーイングしてみてください。それだけで、来週のレポートにあなたの変化が出てきます。')
  } else {
    linha(`${nome}今週もおつかれさまでした。あなたの1週間をまとめました。`)
    const stats: string[] = []
    if (esta.length) stats.push(`<b>${esta.length}</b>回 録音しました`)
    if (mEsta != null) stats.push(`平均スコア <b>${mEsta}</b>点` + (mAntes != null ? `（先週は${mAntes}点${mEsta > mAntes ? `、<span style="color:#0B8F5A">+${mEsta - mAntes}点</span>` : ''}）` : ''))
    if (feitos) stats.push(`ミッション <b>${feitos}</b>日 完了`)
    if (ultCheck != null) stats.push(`発音チェック <b>${ultCheck}</b>/100`)
    L.push(`<ul style="font-size:16px;line-height:1.9;margin:0 0 18px;padding-left:20px">${stats.map((s) => `<li>${s}</li>`).join('')}</ul>`)
    if (subiram.length) linha(`<b>上達した単語：</b>${subiram.map((k) => `<b>${esc(k)}</b>（${wA[k]}→${wE[k]}点）`).join('、')}。先週はつまずいていた音が、今週はしっかり言えています。`)
    if (fracas.length) linha(`<b>来週練習したい単語：</b>${fracas.map((k) => `<b>${esc(k)}</b>（${wE[k]}点）`).join('、')}。お手本をもう一度聞いて、この単語だけをゆっくり3回言ってみてください。文字ではなく、音をまねするのがコツです。`)
    if (!esta.length) linha('ミッション、よく続けていますね。今週は、アプリでシャドーイングを<b>1回だけ</b>録音してみてください。録音すると、来週のレポートで単語ごとの点数と、上達した単語をお伝えできます。')
    if (mEsta != null && mAntes != null && mEsta < mAntes) linha('点数は週によって上下します。新しいシーンやむずかしいフレーズに挑戦した週は、下がることもあります。大切なのは、毎日続けることです。')
    else if (mEsta != null && mAntes != null && mEsta === mAntes) linha('点数が同じ週は、耳が新しい音に慣れている途中です。続けていれば、ある日まとめて伸びます。')
  }
  linha('今週のチャレンジとミッションは、こちらから確認できます。')
  return `<div style="font-family:-apple-system,'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP',Meiryo,sans-serif;max-width:480px;margin:0 auto;padding:28px 22px;color:#1d1b18">
<p style="font-weight:900;letter-spacing:3px;font-size:12px;color:#7a746a">FLUENCY ROUTE · 速習コース</p>
<h1 style="font-size:22px;line-height:1.5">今週の発音レポート</h1>
${L.join('\n')}
<a href="${p.link}" style="display:inline-block;margin:8px 0 22px;background:#F4B740;color:#2A1C00;font-weight:900;font-size:16px;padding:16px 28px;border-radius:12px;text-decoration:none">今週のプランを開く ▶</a>
<p style="font-size:14px;color:#7a746a;line-height:1.7">ご質問は、このメールにそのままご返信ください。</p>
<p style="font-size:14px;color:#7a746a">— ユイ（Fluency Route 講師）</p></div>`
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET, key = process.env.SUPABASE_SERVICE_KEY || '', resend = process.env.RESEND_API_KEY || ''
  const url = new URL(req.url)
  const auth = req.headers.get('authorization')
  if (!secret || (auth !== `Bearer ${secret}` && url.searchParams.get('key') !== secret)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (!key) return NextResponse.json({ error: 'config' }, { status: 500 })
  const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const test = (url.searchParams.get('test') || '').trim().toLowerCase(), dry = url.searchParams.get('dry') === '1'
  const agora = Date.now()

  // compradores do 速習コース japonês
  const alvos: any[] = []
  for (let page = 1; page <= 50; page++) {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: H, cache: 'no-store' })
    const j = await r.json().catch(() => ({}))
    const us: any[] = j.users || []
    for (const u of us) {
      const c = u.app_metadata?.latam_coach
      if (c?.lang !== 'ja' || c?.plano !== 'fast' || !u.email) continue
      if (test && u.email.toLowerCase() !== test) continue
      alvos.push(u)
    }
    if (us.length < 1000) break
  }

  const out: any[] = []
  for (const u of alvos) {
    const c = u.app_metadata.latam_coach
    if (!test && c.rel && agora - new Date(c.rel).getTime() < 6 * DIA) { out.push({ email: u.email, pulou: 'ja-enviado' }); continue }
    const rr = await fetch(`${SUPA_URL}/rest/v1/manu_gravacoes?select=ts,score,words:result->words&user_id=eq.${encodeURIComponent((test && dry && url.searchParams.get('rec')) || u.id)}&ts=gte.${agora - 14 * DIA}&order=ts.desc&limit=500`, { headers: H, cache: 'no-store' })
    const recs: Rec[] = await rr.json().catch(() => [])
    const html = montar({ nome: String(c.nome || u.user_metadata?.name || '').split(' ')[0], link: linkCoach(key, u.email), recs: Array.isArray(recs) ? recs : [], agora, data: c.data })
    if (dry) return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    if (!resend) { out.push({ email: u.email, erro: 'sem resend' }); continue }
    const e = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Fluency Route <contato@acesso.fluencyroute.com.br>', to: u.email, subject: '今週の発音レポートが届きました', html }),
    })
    if (e.ok && !test) {
      await fetch(`${SUPA_URL}/auth/v1/admin/users/${u.id}`, { method: 'PUT', headers: H, body: JSON.stringify({ app_metadata: { ...u.app_metadata, latam_coach: { ...c, rel: new Date().toISOString() } } }) })
    }
    out.push({ email: u.email, ok: e.ok, gravacoes: Array.isArray(recs) ? recs.length : 0 })
  }
  return NextResponse.json({ ok: true, alvos: alvos.length, out })
}
