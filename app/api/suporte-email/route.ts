// /api/suporte-email — caixa de SUPORTE da Fluency Route.
// O Resend recebe tudo que chega em *@acesso.fluencyroute.com.br (MX acesso → receive-sae1.forge.rmta.net)
// e manda o webhook email.received pra cá. 19/12/2026: aqui SÓ GRAVA (status 'novo'). Quem responde é o atendente
// /api/suporte-agente (cron a cada 5 min): espera a pessoa terminar de escrever, lê a conversa inteira e manda UMA resposta.
// Antes o robô respondia cada e-mail na hora, sem histórico, e trocava a senha a cada resposta (ver app/lib/suporte-agente.ts).
import { NextResponse } from "next/server";
import crypto from "node:crypto";

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";

function sb() {
  const K = process.env.SUPABASE_SERVICE_KEY!;
  return { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" };
}

// assinatura svix (Resend webhooks)
function assinaturaOk(body: string, h: Headers) {
  const secret = process.env.RESEND_INBOUND_SECRET;
  if (!secret) return true;
  const id = h.get("svix-id") || "", ts = h.get("svix-timestamp") || "", sig = h.get("svix-signature") || "";
  if (!id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const esperado = crypto.createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  return sig.split(" ").some((s) => s.split(",")[1] === esperado);
}

function emailDe(s: string) {
  const m = (s || "").match(/<([^>]+)>/);
  return (m ? m[1] : s || "").trim().toLowerCase();
}

function semCitacao(t: string) {
  // corta o histórico citado ("Em ... escreveu:", "> ...")
  const linhas = (t || "").split(/\r?\n/);
  const out: string[] = [];
  for (const l of linhas) {
    if (/^(Em |On ).{5,120}(escreveu|wrote):?\s*$/i.test(l.trim()) || /^\d{4}年\d{1,2}月\d{1,2}日.{0,120}[:：]\s*$/.test(l.trim()) || /^-{2,}\s*(Mensagem|Original)/i.test(l.trim()) || /^From:\s.+/i.test(l.trim())) break;
    if (l.trim().startsWith(">")) continue;
    out.push(l);
  }
  return out.join("\n").trim().slice(0, 4000);
}

export async function POST(req: Request) {
  const body = await req.text();
  if (!assinaturaOk(body, req.headers)) return NextResponse.json({ error: "assinatura" }, { status: 401 });
  const ev = JSON.parse(body || "{}");
  if (ev.type !== "email.received") return NextResponse.json({ ok: true, ignorado: ev.type });
  const d = ev.data || {};
  const rid: string = d.email_id || d.id || "";
  const de = emailDe(d.from || "");
  const para = Array.isArray(d.to) ? d.to.join(", ") : d.to || "";
  const assunto: string = d.subject || "";
  // 29/12/2026: o aviso do Resend é por CONTA. Esta outra caixa tem atendente próprio.
  if (/\.concursocantado\.com\.br/i.test(para) && !/@acesso\.fluencyroute\.com\.br/i.test(para)) return NextResponse.json({ ok: true, ignorado: "outra_caixa" });

  let texto = d.text || "";
  if (rid) {
    const r = await fetch(`https://api.resend.com/emails/receiving/${rid}`, {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "User-Agent": "fluencyroute-suporte" },
      cache: "no-store",
    });
    if (r.ok) {
      const e = await r.json();
      texto = e.text || (e.html || "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ") || texto;
    }
  }
  texto = semCitacao(texto);

  // grava (idempotente por resend_id)
  const ins = await fetch(`${SUPA}/rest/v1/suporte_emails?on_conflict=resend_id`, {
    method: "POST",
    headers: { ...sb(), Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({ resend_id: rid || null, de, para, assunto, texto, status: "novo" }),
  });
  if (!ins.ok) return NextResponse.json({ error: "banco" }, { status: 503 }); // 22/12: o Resend reenvia; antes a mensagem se perdia calada
  const linha = (await ins.json())[0];
  if (!linha) return NextResponse.json({ ok: true, duplicado: true });
  const marca = (status: string, nota: string | null) =>
    fetch(`${SUPA}/rest/v1/suporte_emails?id=eq.${linha.id}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status, nota }) });

  // robô / nós mesmos / respostas automáticas: não responder
  if (!de || /acesso\.fluencyroute\.com\.br$|no-?reply|mailer-daemon|postmaster/i.test(de) || /^(auto|resposta autom|out of office|fora do escrit|自動返信)/i.test(assunto)) {
    await marca("ignorado", "automático");
    return NextResponse.json({ ok: true, ignorado: "automatico" });
  }
  // avisos das plataformas: o de estorno JÁ FEITO da Kiwify só registra; os outros vão pro resumo do dono
  if (/@([\w-]+\.)*(hotmart|kiwify)\.com(\.br)?$/i.test(de)) {
    const feito = /estorno foi realizado|reembolso foi realizado|foi reembolsad/i.test(texto);
    await marca(feito ? "respondido" : "revisar", feito ? "aviso Kiwify: estorno já feito pela plataforma" : "ESCALAR:outro: aviso da plataforma");
    return NextResponse.json({ ok: true, plataforma: feito ? "estorno_feito" : "revisar" });
  }
  return NextResponse.json({ ok: true, novo: linha.id });
}
