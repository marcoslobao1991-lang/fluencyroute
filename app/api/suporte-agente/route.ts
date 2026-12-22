// /api/suporte-agente — o ATENDENTE (cron a cada 5 min, vercel.json). 19/12/2026.
// Pega quem tem e-mail 'novo' e parou de escrever há 2 min, lê a conversa inteira dessa pessoa (30 dias), roda o agente
// (app/lib/suporte-agente.ts) e manda UMA resposta. Reembolso/cobrança/técnico vão com ESCALAR na nota pro resumo do dono.
// Teste sem enviar nem mexer em nada: ?key=CRON_SECRET&dry=1&ate=<id>  (roda a conversa daquela pessoa até o e-mail <id>)
import { NextResponse } from "next/server";
import { atender, montarHtml, detectaLang, PADRAO, sql, sb, SUPA, FROM_SUP, type Msg, type Resultado } from "../../lib/suporte-agente";

export const runtime = "nodejs";
export const maxDuration = 300;

const autorizado = (req: Request, u: URL) => {
  const k = process.env.CRON_SECRET || "";
  return !!k && (req.headers.get("authorization") === `Bearer ${k}` || u.searchParams.get("key") === k);
};

async function conversa(de: string, ateId?: number): Promise<Msg[]> {
  const rows = await sql<{ id: number; recebido_em: string; de: string; assunto: string; texto: string; resposta: string | null }>(
    `select id, recebido_em, de, coalesce(assunto,'') assunto, left(coalesce(texto,''),1500) texto, left(coalesce(resposta,''),1200) resposta from suporte_emails
     where de=${"'" + de.replace(/'/g, "''") + "'"} and recebido_em>now()-interval '30 days' ${ateId ? `and id<=${Number(ateId)}` : ""} order by id desc limit 20`);
  return rows.reverse().map((r) => ({ id: r.id, quando: r.recebido_em, de: r.de, assunto: r.assunto, texto: r.texto, resposta: ateId && r.id === ateId ? null : r.resposta || null }));
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (!autorizado(req, u)) return NextResponse.json({ error: "auth" }, { status: 401 });

  // ── teste sem efeito ──
  if (u.searchParams.get("dry") === "1") {
    const ate = Number(u.searchParams.get("ate"));
    const [m] = await sql<{ de: string }>(`select de from suporte_emails where id=${ate}`);
    if (!m) return NextResponse.json({ error: "id" }, { status: 404 });
    const conv = await conversa(m.de, ate);
    // no teste a última mensagem e as seguidas sem resposta contam como "a responder"
    const r = await atender(conv, m.de, { dry: true });
    return NextResponse.json({ de: m.de.replace(/^(.{3}).*@/, "$1***@"), mensagens: conv.length, lang: r.lang, acoes: r.acoes, escalar: r.escalar, acesso: r.acesso ? { link: r.acesso.link } : null, resposta: r.resposta });
  }

  // ── rodada normal ──
  // 22/12: se uma rodada morreu no meio, o e-mail ficava em 'processando' pra sempre. A função vive no máximo 5 min: depois de 20 min volta pra fila.
  await fetch(`${SUPA}/rest/v1/suporte_emails?status=eq.processando&respondido_em=is.null&recebido_em=lt.${new Date(Date.now() - 20 * 60e3).toISOString()}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "novo" }) }).catch(() => null);
  const pend = await sql<{ de: string; ids: number[] }>(
    `select de, array_agg(id order by id) ids from suporte_emails where status='novo' group by de having max(recebido_em) < now()-interval '2 minutes' order by min(id) limit 4`);
  const feito: unknown[] = [];
  for (const p of pend) {
    // trava: marca 'processando' antes (evita duas rodadas responderem a mesma pessoa)
    await fetch(`${SUPA}/rest/v1/suporte_emails?id=in.(${p.ids.join(",")})&status=eq.novo`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "processando" }) });
    let enviado = false;
    try {
      const conv = await conversa(p.de);
      const r = await atender(conv, p.de, { dry: false });
      const ult = conv[conv.length - 1];
      const env = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "User-Agent": "fluencyroute-suporte" },
        body: JSON.stringify({ from: FROM_SUP, to: p.de, reply_to: "contato@acesso.fluencyroute.com.br", subject: /^re:/i.test(ult?.assunto || "") ? ult.assunto : `Re: ${ult?.assunto || "Fluency Route"}`, html: montarHtml(r) }),
      });
      if (!env.ok && (env.status === 429 || env.status >= 500)) throw new Error("envio " + env.status);
      enviado = env.ok;
      const nota = [r.escalar ? `ESCALAR:${r.escalar.motivo}: ${r.escalar.resumo}` : "", r.acoes.join(" · ")].filter(Boolean).join(" | ").slice(0, 900);
      const agora = new Date().toISOString();
      const ultimo = p.ids[p.ids.length - 1];
      await fetch(`${SUPA}/rest/v1/suporte_emails?id=in.(${p.ids.filter((i) => i !== ultimo).join(",") || 0})`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "respondido", nota: "respondido junto com #" + ultimo }) });
      await fetch(`${SUPA}/rest/v1/suporte_emails?id=eq.${ultimo}`, {
        method: "PATCH", headers: sb(),
        body: JSON.stringify({ status: !env.ok ? "revisar" : r.escalar ? "revisar" : "respondido", resposta: r.resposta, respondido_em: env.ok ? agora : null, comprador: !!r.cliente, produto: r.cliente?.compras.map((c) => c.produto).join(", ").slice(0, 200) || null, nota: env.ok ? nota : `envio ${env.status} | ${nota}` }),
      });
      feito.push({ ids: p.ids, ok: env.ok, acoes: r.acoes, escalar: r.escalar?.motivo || null });
    } catch (e) {
      // 22/12: antes a 1ª falha (IA fora, limite, rede) já deixava o cliente sem nenhuma resposta. Agora tenta 3 vezes (5 em 5 min) e, se seguir fora, manda a confirmação.
      const erro = String((e as Error).message).slice(0, 160), filtro = `id=in.(${p.ids.join(",")})`;
      const grava = (b: Record<string, unknown>) => fetch(`${SUPA}/rest/v1/suporte_emails?${filtro}`, { method: "PATCH", headers: sb(), body: JSON.stringify(b) });
      const [t] = await sql<{ n: number }>(`select coalesce(max(substring(nota from '^tentativa ([0-9]+)')::int),0)::int n from suporte_emails where id in (${p.ids.join(",")})`);
      const vez = Number(t?.n || 0) + 1;
      if (enviado) await grava({ status: "respondido", respondido_em: new Date().toISOString(), nota: "respondido; o registro falhou (" + erro + ")" }); // já saiu: nunca repetir
      else if (vez < 3) await grava({ status: "novo", nota: `tentativa ${vez}: ${erro}` });
      else {
        const conv = await conversa(p.de).catch(() => [] as Msg[]), ult = conv[conv.length - 1], lang = detectaLang(ult?.texto || "") || "pt";
        const r: Resultado = { resposta: PADRAO[lang], lang, acesso: null, escalar: null, cliente: null, acoes: [], enviar: true };
        const env = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "User-Agent": "fluencyroute-suporte" },
          body: JSON.stringify({ from: FROM_SUP, to: p.de, reply_to: "contato@acesso.fluencyroute.com.br", subject: /^re:/i.test(ult?.assunto || "") ? ult.assunto : `Re: ${ult?.assunto || "Fluency Route"}`, html: montarHtml(r) }) }).catch(() => null);
        await grava({ status: "revisar", nota: `ESCALAR:tecnico: o atendente falhou 3 vezes (${erro}); ${env?.ok ? "cliente recebeu só a confirmação" : "nem a confirmação saiu"}`, ...(env?.ok ? { resposta: r.resposta, respondido_em: new Date().toISOString() } : {}) });
      }
      feito.push({ ids: p.ids, erro: (e as Error).message });
    }
  }
  return NextResponse.json({ ok: true, atendidos: feito });
}
