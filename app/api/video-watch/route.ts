// ═══════════════════════════════════════════════════════════════════
//  /api/video-watch — vigia do vídeo das VSLs (cron a cada 5 min, vercel.json).
//  Faz GET no manifesto HLS e num segmento do R2 (video.fluencyroute.com.br)
//  e no espelho da VPS. Guarda o estado em public.video_watch e avisa o
//  Marcos no WhatsApp (Z-API) quando uma origem cai e quando volta.
//  Enquanto estiver fora, repete o aviso a cada 60 min.
//  Auth: Authorization: Bearer CRON_SECRET ou ?key=CRON_SECRET.
// ═══════════════════════════════════════════════════════════════════
import { NextResponse } from "next/server";
import { sendAlert } from "../../lib/whatsapp.js";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const REALERT_MIN = 60;

// 14/12: a VPS caiu e o vigia não avisou (olhava vídeos velhos, a tabela recusava gravar e a Z-API venceu).
// Agora olha todas as VSLs do ar no Cloudflare, as PÁGINAS e a VPS, e avisa por e-mail (Z-API segue como 2º canal).
const R2 = "https://video.fluencyroute.com.br/";
const TARGETS: { key: string; label: string; base?: string; url?: string; marca?: string; sql?: string; falta?: string; minimo?: number; meta?: boolean; chave?: boolean }[] = [
  { key: "r2-remake", label: "VSL do /vsl (inglês)", base: R2 + "vsl-ingles-remake" },
  { key: "r2-friends", label: "VSL do /friends (Brasil)", base: R2 + "vsl-ingles-friends" },
  { key: "r2-latam", label: "VSL da LATAM", base: R2 + "vsl-friends-latam" },
  { key: "r2-it", label: "VSL da Itália", base: R2 + "vsl-it-cf" },
  { key: "r2-fr", label: "VSL da França", base: R2 + "vsl-fr-cf" },
  { key: "r2-ja", label: "VSL do Japão", base: R2 + "vsl-ja-cf" },
  { key: "pg-friends", label: "Página /friends", url: "https://fluencyroute.com.br/friends", marca: "vsl-ingles-friends" },
  { key: "pg-es", label: "Página /es/friends", url: "https://fluencyroute.com.br/es/friends", marca: "vsl-friends-latam" },
  { key: "pg-ja", label: "Página /ja/friends", url: "https://fluencyroute.com.br/ja/friends", marca: "vsl-ja-cf" },
  { key: "pg-tr", label: "Página /tr/friends", url: "https://fluencyroute.com.br/tr/friends", marca: "vsl-tr-cf" },
  { key: "r2-ko", label: "VSL da Coreia", base: R2 + "vsl-ko-cf" },
  { key: "pg-ko", label: "Página /ko/friends", url: "https://fluencyroute.com.br/ko/friends", marca: "vsl-ko-cf" },
  { key: "r2-ar", label: "VSL árabe", base: R2 + "vsl-ar-cf" },
  { key: "pg-ar", label: "Página /ar/friends", url: "https://fluencyroute.com.br/ar/friends", marca: "vsl-ar-cf" },
  { key: "app", label: "Aplicativo dos alunos", url: "https://ruta-fluency-es.vercel.app/manu", marca: "<" },
  { key: "pg-it", label: "Página /it/friends", url: "https://fluencyroute.com.br/it/friends", marca: "vsl-it-cf" },
  { key: "pg-fr", label: "Página /fr/friends", url: "https://fluencyroute.com.br/fr/friends", marca: "vsl-fr-cf" },
  { key: "pg-mimitore", label: "Página do Japão isolada", url: "https://mimitore.vercel.app/", marca: "vsl-" },
  { key: "stats", label: "Lobão Stats", url: "https://lobaostats.vercel.app/", marca: "<" },
  // a própria máquina de suporte: cliente sem resposta há mais de 30 min
  { key: "sup-email", label: "Atendente de e-mail", sql: "select count(*)::int n from suporte_emails where status in ('novo','processando') and recebido_em < now() - interval '30 minutes' and recebido_em > now() - interval '3 days'" },
  { key: "sup-wpp", label: "Robô do WhatsApp", sql: "select count(*)::int n from wa_mensagens where direcao='in' and status='novo' and criado_em < now() - interval '30 minutes' and criado_em > now() - interval '2 days'" },
  // 22/12: acesso. Pagou e não ganhou acesso em 30 min = alarme (olha as últimas 48 h)
  { key: "acesso-br", label: "Acesso de quem comprou (Kiwify)", falta: "compra(s) paga(s) sem acesso", sql: "select count(*)::int n from orders o left join auth.users u on lower(u.email)=lower(o.customer_email) where o.status='paid' and o.amount_cents>0 and o.product ~* '(rota da flu|ingl[eê]s funcional|acesso vital)' and o.created_at between now()-interval '48 hours' and now()-interval '30 minutes' and not exists (select 1 from subscriptions s where s.user_id=u.id and s.status in ('active','refunded'))" },
  { key: "acesso-hotmart", label: "Acesso de quem comprou (Hotmart)", falta: "compra(s) paga(s) sem acesso", sql: "select count(*)::int n from funnel_events e where e.event='purchase' and e.detail like 'hotmart:HP%' and e.funnel in ('ingles-ja','ingles-latam','ingles-it','ingles-fr','ingles-tr','ingles-ar','ingles-ko') and e.ts between now()-interval '48 hours' and now()-interval '30 minutes' and not exists (select 1 from subscriptions s where s.pagarme_order_id=replace(e.detail,'hotmart:','')) and not exists (select 1 from funnel_events f join subscriptions s on s.pagarme_order_id=replace(f.detail,'hotmart:','') where f.session_id=e.session_id and f.event='purchase' and s.status='active')" },
  { key: "ia-email", label: "IA do atendente de e-mail", falta: "falha(s) nas últimas 2 h", sql: "select count(*)::int n from suporte_emails where recebido_em > now()-interval '2 hours' and (nota ~ '^tentativa [2-9]' or nota like '%atendente falhou%' or nota like 'envio %')" },
  { key: "ia-wpp", label: "IA do WhatsApp", falta: "aviso(s) de espera na última hora (a IA não respondeu)", minimo: 2, sql: "select count(*)::int n from wa_mensagens where direcao='out' and criado_em > now()-interval '1 hour' and (texto like 'Recebi! Já estou verificando%' or texto like '¡Recibido! Ya lo estoy%')" },
  { key: "wpp-mudo", label: "WhatsApp recebendo mensagens", falta: "dia sem nenhuma mensagem chegando", sql: "select (case when exists(select 1 from wa_mensagens where direcao='in' and criado_em > now()-interval '20 hours') then 0 else 1 end)::int n" },
  { key: "wpp-meta", label: "Conta oficial do WhatsApp na Meta", meta: true },
  { key: "login", label: "Login dos aplicativos", url: "https://petrtewismhpzidcmmwb.supabase.co/auth/v1/health", marca: "GoTrue", chave: true },
  { key: "vps", label: "Servidor da Hostinger (VidroZap, Sofy, Sílaba, Tabuada)", base: "https://media.srv1198551.hstgr.cloud/vsl-ingles-fk1" },
];

async function probeMeta() {
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_CLOUD_PHONE_ID}?fields=quality_rating,status`, { headers: { Authorization: `Bearer ${process.env.WA_CLOUD_TOKEN}` }, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, detail: `Meta ${r.status}: ${String(j?.error?.message || "").slice(0, 90)}` };
    if (j.quality_rating === "RED") return { ok: false, detail: "qualidade do número no vermelho" };
    return { ok: true, detail: `qualidade ${j.quality_rating || "?"}, ${j.status || "ativo"}` };
  } catch (e: any) {
    return { ok: false, detail: String(e?.message || e).slice(0, 80) };
  }
}

async function probeUrl(url: string, marca: string, chave = false) {
  try {
    const t0 = Date.now();
    const r = chave ? await fetch(url, { headers: { apikey: process.env.SUPABASE_SERVICE_KEY || "" }, cache: "no-store", signal: AbortSignal.timeout(10000) }) : await fetchT(url + "?fr_no_track=1&w=" + Date.now(), 10000);
    const txt = await r.text();
    return r.ok && txt.includes(marca) ? { ok: true, detail: `${Date.now() - t0} ms` } : { ok: false, detail: `página ${r.status}` };
  } catch (e: any) {
    return { ok: false, detail: e?.name === "AbortError" ? "timeout" : String(e?.message || e).slice(0, 80) };
  }
}

// conta quem ficou sem resposta: zero = máquina de pé
async function probeSql(q: string, falta = "mensagem(ns) sem resposta há mais de 30 min", minimo = 1) {
  try {
    const r = await sb("rpc/admin_select", { method: "POST", body: JSON.stringify({ q }) });
    const j = await r.json();
    if (!r.ok || !Array.isArray(j)) return { ok: false, detail: `banco ${r.status}` };
    const n = Number(j[0]?.n || 0);
    return n >= minimo ? { ok: false, detail: `${n} ${falta}` } : { ok: true, detail: "em dia" };
  } catch (e: any) {
    return { ok: false, detail: String(e?.message || e).slice(0, 80) };
  }
}

async function avisa(msg: string) {
  await sendAlert(msg).catch(() => null);
  // destinatário: variável ALERTA_EMAIL na Vercel, preenchida pelo Marcos. Sem ela, só grava o estado em video_watch.
  // 22/12: ALERTA_EMAIL nunca foi preenchida e o vigia ficou mudo; cai no DIGEST_EMAIL, que já recebe o resumo do suporte.
  const dest = process.env.ALERTA_EMAIL || process.env.DIGEST_EMAIL;
  if (!dest) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY || ""}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Vigia Fluency <contato@acesso.fluencyroute.com.br>", to: dest, subject: msg.split("\n")[0].replace(/\*/g, ""), text: msg.replace(/\*/g, "") }),
  }).catch(() => null);
  return !!r && r.ok;
}

async function fetchT(url: string, ms: number) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { cache: "no-store", signal: ctl.signal, headers: { "User-Agent": "fluency-video-watch/1" } });
  } finally {
    clearTimeout(t);
  }
}

async function probe(base: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const t0 = Date.now();
    const m = await fetchT(base + "/main.m3u8?w=" + Date.now(), 8000);
    const txt = await m.text();
    if (!m.ok || !txt.startsWith("#EXTM3U")) return { ok: false, detail: `manifesto ${m.status}` };
    const lvl = txt.split("\n").find((l) => l && !l.startsWith("#"));
    if (!lvl) return { ok: false, detail: "manifesto sem níveis" };
    const l = await fetchT(base + "/" + lvl.trim(), 8000);
    const ltxt = await l.text();
    const seg = ltxt.split("\n").find((x) => x && !x.startsWith("#"));
    if (!l.ok || !seg) return { ok: false, detail: `nível ${l.status}` };
    const dir = lvl.includes("/") ? lvl.slice(0, lvl.lastIndexOf("/") + 1) : "";
    const s = await fetchT(base + "/" + dir + seg.trim(), 10000);
    if (!s.ok) return { ok: false, detail: `segmento ${s.status}` };
    await s.arrayBuffer();
    return { ok: true, detail: `${Date.now() - t0} ms` };
  } catch (e: any) {
    return { ok: false, detail: e?.name === "AbortError" ? "timeout" : String(e?.message || e).slice(0, 80) };
  }
}

function sb(path: string, init: RequestInit = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY || "";
  return fetch(SUPA + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store",
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = req.headers.get("authorization") || "";
  const key = url.searchParams.get("key");
  const secret = process.env.CRON_SECRET;
  if (!secret || (auth !== `Bearer ${secret}` && key !== secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const stRes = await sb("video_watch?select=*");
  const states: any[] = stRes.ok ? await stRes.json() : [];
  const out: any[] = [];

  const teste = url.searchParams.get("teste") === "1"; // manda 1 aviso de teste
  if (teste) return NextResponse.json({ ok: await avisa("🟢 Vigia das VSLs ligado\nSe uma VSL, uma página ou o aplicativo cair, o aviso chega aqui em até 10 minutos.") });
  const olha = (t: (typeof TARGETS)[number]) => t.meta ? probeMeta() : t.sql ? probeSql(t.sql, t.falta, t.minimo) : (t.url ? probeUrl(t.url, t.marca || "<", !!t.chave) : probe(t.base!));
  let res = await Promise.all(TARGETS.map(olha));
  // 2ª olhada antes de acusar: soluço de rede não vira alarme
  if (res.some((r) => !r.ok)) {
    await new Promise((r) => setTimeout(r, 8000));
    res = await Promise.all(res.map((r, i) => (r.ok ? r : olha(TARGETS[i]))));
  }
  for (const [i, t] of TARGETS.entries()) {
    const r = res[i];
    const prev = states.find((s) => s.key === t.key) || { key: t.key, down: false, since: null, last_alert: null };
    const wasDown = !!prev.down;
    let alert: string | null = null;

    if (!r.ok && !wasDown) {
      alert = `🔴 ${t.label}: PROBLEMA\nMotivo: ${r.detail}\n${now.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
    } else if (!r.ok && wasDown) {
      const last = prev.last_alert ? new Date(prev.last_alert).getTime() : 0;
      if (now.getTime() - last > REALERT_MIN * 60 * 1000) {
        const mins = prev.since ? Math.round((now.getTime() - new Date(prev.since).getTime()) / 60000) : 0;
        alert = `🔴 ${t.label} continua fora há ${mins} min\nMotivo: ${r.detail}`;
      }
    } else if (r.ok && wasDown) {
      const mins = prev.since ? Math.round((now.getTime() - new Date(prev.since).getTime()) / 60000) : 0;
      alert = `🟢 ${t.label} voltou (ficou ${mins} min fora)\nResposta: ${r.detail}`;
    }

    if (alert) await avisa(alert);

    const row = {
      key: t.key,
      down: !r.ok,
      since: !r.ok ? (wasDown ? prev.since : now.toISOString()) : null,
      last_alert: alert ? now.toISOString() : prev.last_alert || null,
      last_check: now.toISOString(),
      detail: r.detail,
    };
    await sb("video_watch", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(row) });
    out.push({ ...row, alerted: !!alert });
  }

  return NextResponse.json({ ok: true, checked_at: now.toISOString(), targets: out });
}
