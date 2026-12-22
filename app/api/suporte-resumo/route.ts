// /api/suporte-resumo — 1 e-mail por dia pro dono (cron 11:00 UTC = 8h de Brasília). 19/12/2026.
// Só o que é decisão DELE: pedidos de reembolso em aberto e casos escalados pelo atendente, mais os números do dia.
// Destino: env DIGEST_EMAIL (sem ela, só devolve o JSON). Teste: ?key=CRON_SECRET&dry=1
import { NextResponse } from "next/server";
import { sql } from "../../lib/suporte-agente";

export const runtime = "nodejs";
export const maxDuration = 60;
const esc = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(req: Request) {
  const u = new URL(req.url);
  const k = process.env.CRON_SECRET || "";
  if (!k || (req.headers.get("authorization") !== `Bearer ${k}` && u.searchParams.get("key") !== k)) return NextResponse.json({ error: "auth" }, { status: 401 });

  const esc_ = await sql<{ de: string; nota: string; quando: string; nome: string | null; produto: string | null; valor: number | null; compra: string | null }>(`
    select distinct on (e.de) e.de, e.nota, e.recebido_em::date::text quando, o.customer_name nome, coalesce(o.product, e.produto) produto, o.amount_cents/100 valor, o.created_at::date::text compra
    from suporte_emails e left join lateral (select * from orders where lower(customer_email)=e.de and status='paid' order by created_at desc limit 1) o on true
    where e.status='revisar' and e.recebido_em>now()-interval '45 days' and e.nota like 'ESCALAR:%'
    order by e.de, e.id desc`);
  const reemb = esc_.filter((x) => /^ESCALAR:reembolso/.test(x.nota));
  const outros = esc_.filter((x) => !/^ESCALAR:reembolso/.test(x.nota));
  const [n] = await sql<{ respondidos: number; acessos: number; resgates: number }>(`
    select (select count(*) from suporte_emails where respondido_em>now()-interval '24 hours') respondidos,
           (select count(*) from suporte_emails where respondido_em>now()-interval '24 hours' and nota like '%liberou acesso%') acessos,
           (select count(*) from auth.users where (raw_user_meta_data->>'resgate_em')::timestamptz>now()-interval '24 hours') resgates`);
  const wpp = await sql<{ tel: string; nome: string | null; aluno: boolean; n: number; quando: string; motivo: string }>(`
    select tel, max(nome) nome, bool_or(coalesce(comprador,false)) aluno, count(*)::int n, to_char(max(criado_em) at time zone 'America/Sao_Paulo','DD/MM HH24:MI') quando,
      (array_agg(left(coalesce(substring(texto from '\\[REVISAR[^:]*: *([^\\]]+)'), texto), 260) order by id desc))[1] motivo
    from wa_mensagens where direcao='in' and status='revisar' and criado_em > now() - interval '20 days'
    group by tel order by bool_or(coalesce(comprador,false)) desc, max(criado_em) desc limit 40`);
  const linha = (x: (typeof esc_)[0]) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(x.nome || x.de.replace(/^(.{3}).*@/, "$1***@"))}</td><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(x.produto || "")}${x.valor ? ` · R$${x.valor}` : ""}${x.compra ? ` · comprou ${x.compra.slice(8, 10)}/${x.compra.slice(5, 7)}` : ""}</td><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(x.nota.replace(/^ESCALAR:\w+:\s*/, "").split(" | ")[0])}</td></tr>`;
  const html = `<div style="font:15px/1.6 Arial,sans-serif;color:#222;max-width:720px">
<p><b>Suporte nas últimas 24 h:</b> ${n?.respondidos ?? 0} respostas do atendente, ${n?.acessos ?? 0} acessos liberados em conversa, ${n?.resgates ?? 0} compradores que nunca tinham entrado receberam o acesso.</p>
<h3 style="margin:18px 0 6px">Reembolsos esperando a sua decisão (${reemb.length})</h3>
${reemb.length ? `<table style="border-collapse:collapse;width:100%;font-size:14px">${reemb.map(linha).join("")}</table>` : "<p>Nenhum.</p>"}
<h3 style="margin:18px 0 6px">Outros casos pra você (${outros.length})</h3>
${outros.length ? `<table style="border-collapse:collapse;width:100%;font-size:14px">${outros.map(linha).join("")}</table>` : "<p>Nenhum.</p>"}
<h3 style="margin:18px 0 6px">WhatsApp esperando alguém (${wpp.length} pessoas)</h3>
${wpp.length ? `<table style="border-collapse:collapse;width:100%;font-size:14px">${wpp.map((w) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(w.nome || "")} · final ${w.tel.slice(-4)}</td><td style="padding:6px 8px;border-bottom:1px solid #eee">${w.aluno ? "aluno" : "ainda não comprou"} · ${w.quando} · ${w.n} msg</td><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(w.motivo)}</td></tr>`).join("")}</table>` : "<p>Ninguém.</p>"}
<p style="color:#777;font-size:13px">Pra decidir, fale com o Claude ("aprova o reembolso do fulano" / "nega e responde"). Cada cliente já recebeu resposta do atendente.</p></div>`;
  const dest = process.env.DIGEST_EMAIL;
  if (u.searchParams.get("dry") === "1" || !dest) return NextResponse.json({ reembolsos: reemb.length, outros: outros.length, whatsapp: wpp.length, numeros: n, destino: !!dest, enviado: false });
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Atendente Fluency <contato@acesso.fluencyroute.com.br>", to: [dest], subject: `Suporte: ${reemb.length} reembolso(s), ${outros.length} caso(s) no e-mail e ${wpp.length} no WhatsApp`, html }) });
  return NextResponse.json({ ok: r.ok, reembolsos: reemb.length, outros: outros.length });
}
