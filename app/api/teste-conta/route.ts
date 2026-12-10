// ═══════════════════════════════════════════════════════════════════
//  /api/teste-conta — TESTE GRÁTIS do app como isca (10/12, Marcos: "um teste grátis REAL, que a gente envia até
//  senha de acesso pra pessoa sentir que já está no APP; a página vira captura; a experiência é limitada em quantidade").
//  Chamado pela capa do teste (app.fluencyroute.com.br/teste-gratis e /teste-de-ingles), 1 pergunta por tela:
//    e-mail → nome → WhatsApp. Cada passo grava em quiz_leads (source "teste_gratis", upsert por id).
//  No último passo (fim): cria a CONTA de verdade no app (auth.users, e-mail + senha, user_metadata.teste = true,
//  SEM assinatura: o que ela libera é só o teste guiado de 1 cena), manda o acesso por e-mail (login + senha) e
//  pelo WhatsApp oficial (modelo teste_gratis_acesso, sem a senha: a Meta recusa senha em modelo) e Lead na CAPI.
//  Quem já é ALUNO (assinatura ativa) não tem a senha trocada: volta { aluno: true } e a página manda entrar no app.
//  Depois a página manda { id, nota } quando a pessoa recebe a nota (ou "demo").
// ═══════════════════════════════════════════════════════════════════
import crypto from "crypto";

export const runtime = "nodejs";

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const KEY = process.env.SUPABASE_SERVICE_KEY || "";
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const PIXEL = "938768337634102";
const APP = "https://app.fluencyroute.com.br";

const ORIGENS = [/^https:\/\/app\.fluencyroute\.com\.br$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost:\d+$/];
function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGENS.some((r) => r.test(o)) ? o : APP,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}
export async function OPTIONS(req: Request) { return new Response(null, { status: 204, headers: cors(req) }); }

const senhaNova = () => { const c = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; for (let i = 0; i < 8; i++) s += c[crypto.randomInt(c.length)]; return s; };
const sha = (v: string) => crypto.createHash("sha256").update(v.toLowerCase().trim()).digest("hex");
function waNumero(raw: string) {
  const p = String(raw || "").replace(/\D/g, "").replace(/^0+/, "");
  if (p.startsWith("55") && (p.length === 12 || p.length === 13)) return p.length === 12 ? p.slice(0, 4) + "9" + p.slice(4) : p;
  if (p.length === 11 && p[2] === "9") return "55" + p;
  if (p.length === 10) return "55" + p.slice(0, 2) + "9" + p.slice(2);
  return p;
}

async function userIdPorEmail(email: string): Promise<string | null> {
  try {
    const r = await fetch(`${SUPA}/rest/v1/rpc/get_user_id_by_email`, { method: "POST", headers: H, body: JSON.stringify({ p_email: email }) });
    const uid = await r.json();
    return typeof uid === "string" && uid ? uid.replace(/"/g, "") : null;
  } catch { return null; }
}
async function temAssinatura(uid: string) {
  const r = await fetch(`${SUPA}/rest/v1/subscriptions?user_id=eq.${uid}&status=eq.active&select=expires_at`, { headers: H }).catch(() => null);
  const a = r && r.ok ? await r.json() : [];
  return Array.isArray(a) && a.some((s: { expires_at?: string }) => !s.expires_at || new Date(s.expires_at) > new Date());
}

function emailHtml(nome: string, email: string, senha: string, link: string) {
  return `<!doctype html><html><body style="margin:0;background:#0A0A0A;font-family:-apple-system,'Segoe UI',sans-serif;color:#fff">
  <div style="max-width:480px;margin:0 auto;padding:32px 24px">
    <p style="font-weight:900;letter-spacing:3px;font-size:12px;margin:0">FLUENCY <span style="color:#4ECDC4">ROUTE</span></p>
    <h1 style="font-size:24px;font-weight:900;line-height:1.25;margin:22px 0 10px">${nome ? nome + ", seu" : "Seu"} acesso ao teste grátis está pronto.</h1>
    <p style="font-size:16px;color:rgba(255,255,255,.7);line-height:1.6;margin:0 0 18px">É o app de verdade, com a cena de Friends: você escuta, repete, fala igual a eles e recebe a sua nota de pronúncia.</p>
    <div style="background:#151515;border:1px solid rgba(78,205,196,.25);border-radius:14px;padding:18px 20px">
      <p style="margin:0 0 4px;font-size:11px;letter-spacing:2px;color:#4ECDC4;font-weight:700">SEUS DADOS DE ACESSO</p>
      <p style="margin:8px 0 0;font-size:15px">Login: <b>${email}</b></p>
      <p style="margin:6px 0 0;font-size:15px">Senha: <code style="background:rgba(78,205,196,.15);color:#4ECDC4;padding:2px 8px;border-radius:4px;font-size:16px;letter-spacing:1px">${senha}</code></p>
    </div>
    <a href="${link}" style="display:inline-block;margin:22px 0;background:#4ECDC4;color:#0A0A0A;font-weight:900;font-size:16px;padding:16px 28px;border-radius:12px;text-decoration:none">ENTRAR NO APP E FAZER O TESTE</a>
    <p style="font-size:13px;color:rgba(255,255,255,.5);line-height:1.6">O teste é 1 cena completa. Use fone, se tiver.<br>Marcos Lobão · Fluency Route</p>
  </div></body></html>`;
}

interface Body {
  id?: string; email?: string; nome?: string; zap?: string; nota?: number | string; angulo?: string; fim?: boolean;
  utm?: Record<string, string>; eventId?: string; fbc?: string; fbp?: string; url?: string;
}

export async function POST(req: Request) {
  const hd = cors(req);
  const res = (o: unknown, status = 200) => Response.json(o, { status, headers: hd });
  let b: Body;
  try { b = await req.json(); } catch { return res({ ok: false }, 400); }
  const id = (b.id || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res({ ok: false }, 400);
  const email = (b.email || "").trim().toLowerCase().slice(0, 200);
  const nome = (b.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const zapRaw = (b.zap || "").replace(/\D/g, "").slice(0, 20);
  const zap = zapRaw ? waNumero(zapRaw) : "";
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res({ ok: false, erro: "email" }, 400);
  const qa = (b.utm?.utm_source || "").startsWith("qa");

  // 1) lead (cada passo grava; chave vazia nunca vai, pra não zerar o que já foi gravado)
  const row: Record<string, unknown> = { id, source: qa ? "qa_teste_gratis" : "teste_gratis" };
  if (email) row.email = email;
  if (nome) row.name = nome;
  if (zap) row.phone = zap;
  const answers: Record<string, unknown> = {};
  if (b.angulo) answers.angulo = String(b.angulo).slice(0, 20);
  if (b.nota != null && b.nota !== "") { answers.nota = b.nota; answers.nota_em = new Date().toISOString(); }
  if (Object.keys(answers).length) row.answers = answers;
  if (b.utm && Object.keys(b.utm).length) row.utms = b.utm;
  if (KEY) await fetch(`${SUPA}/rest/v1/quiz_leads?on_conflict=id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) }).catch(() => null);

  if (!b.fim) return res({ ok: true });
  if (!email || !zap || !KEY) return res({ ok: false }, 400);

  // 2) conta no app
  let uid = await userIdPorEmail(email);
  if (uid && (await temAssinatura(uid))) return res({ ok: true, aluno: true, email });
  const senha = senhaNova();
  const meta = { full_name: nome, phone: zap, teste: true, teste_lead: id };
  if (uid) {
    await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { method: "PUT", headers: H, body: JSON.stringify({ password: senha, user_metadata: meta }) }).catch(() => null);
  } else {
    const r = await fetch(`${SUPA}/auth/v1/admin/users`, { method: "POST", headers: H, body: JSON.stringify({ email, password: senha, email_confirm: true, user_metadata: meta }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    uid = j?.id || null;
    if (!uid) { console.error("[TESTE-CONTA] criar usuário:", JSON.stringify(j).slice(0, 300)); return res({ ok: false, erro: "conta" }, 500); }
  }
  const link = `${APP}/teste-gratis?l=${id}`;
  const primeiro = nome.split(" ")[0] || "";

  // 3) acesso por e-mail (login + senha) e WhatsApp (modelo sem senha) — leads de teste (qa) não recebem
  if (!qa && process.env.RESEND_API_KEY) {
    await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>", to: [email],
        subject: primeiro ? `${primeiro}, seu acesso ao teste grátis do app` : "Seu acesso ao teste grátis do app", html: emailHtml(primeiro, email, senha, link) }),
    }).then(async (r) => { if (!r.ok) console.error("[TESTE-CONTA] resend:", r.status, await r.text()); }).catch(() => null);
  }
  let waOk = false;
  if (!qa && process.env.WA_CLOUD_TOKEN && process.env.WA_CLOUD_PHONE_ID) {
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_CLOUD_PHONE_ID}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${process.env.WA_CLOUD_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: zap, type: "template",
        template: { name: "teste_gratis_acesso", language: { code: "pt_BR" }, components: [
          { type: "body", parameters: [{ type: "text", text: primeiro || "tudo bem" }, { type: "text", text: email }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: id }] },
        ] } }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    waOk = !!j?.messages?.[0]?.id;
    if (!waOk) console.error("[TESTE-CONTA] whatsapp:", JSON.stringify(j).slice(0, 300));
    await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: { ...H, Prefer: "return=minimal" },
      body: JSON.stringify({ tel: zap, direcao: "out", status: waOk ? "teste_acesso" : "teste_acesso_falhou", texto: `[teste grátis ${waOk ? "enviado" : "NÃO enviado"}] acesso de ${email}` }) }).catch(() => null);
  }

  // 4) Lead na CAPI (dedup com o navegador pelo eventId)
  if (!qa && process.env.META_CAPI_TOKEN) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    let fbc = b.fbc; if (!fbc && b.utm?.fbclid) fbc = `fb.1.${Date.now()}.${b.utm.fbclid}`;
    const ud: Record<string, unknown> = { em: [sha(email)], ph: [sha(zap)], client_ip_address: ip, client_user_agent: req.headers.get("user-agent") || "" };
    if (primeiro) ud.fn = [sha(primeiro)];
    if (fbc) ud.fbc = fbc; if (b.fbp) ud.fbp = b.fbp;
    await fetch(`https://graph.facebook.com/v21.0/${PIXEL}/events?access_token=${process.env.META_CAPI_TOKEN}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [{ event_name: "Lead", event_time: Math.floor(Date.now() / 1000), event_id: b.eventId || "tlead_" + id,
        action_source: "website", event_source_url: b.url || APP + "/teste-gratis", user_data: ud, custom_data: { content_name: "teste_gratis_app" } }] }),
    }).catch(() => null);
  }

  return res({ ok: true, email, senha, wa: waOk });
}
