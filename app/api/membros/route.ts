// ═══════════════════════════════════════════════════════════════════
//  /api/membros — ÁREA DE MEMBROS DO FUNIL DO EBOOK (10/12/2026, Marcos: "a Kiwify vai ser apenas processar
//  pagamento, vamos usar nossa área de membros exclusiva... uma área só pra esse funil, junto com o ebook,
//  otimizada pra novas vendas").
//  GET ?l=<id do lead em quiz_leads> → { ok, nome, curso }. O id é o mesmo do link do ebook (/ebook/ler?l=<id>),
//  então todo lead do ebook já tem a área; quem compra o Curso em Vídeo (R$27, Kiwify y3yjhRN) tem o curso
//  liberado pelo pedido pago no mesmo e-mail (orders, gravado pelo /api/ebook-kiwify-webhook).
//  Sem tabela nova de propósito (não forçar o Supabase).
// ═══════════════════════════════════════════════════════════════════
export const runtime = "nodejs";

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const CURSO = "Curso em Vídeo do Ebook da Fluência";

export async function GET(req: Request) {
  const key = process.env.SUPABASE_SERVICE_KEY || "";
  const l = new URL(req.url).searchParams.get("l") || "";
  if (!/^[0-9a-f-]{36}$/i.test(l) || !key) return Response.json({ ok: false }, { status: 400 });
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  try {
    const r = await fetch(`${SUPA}/rest/v1/quiz_leads?id=eq.${l}&select=name,email,utms`, { headers: H, cache: "no-store" });
    const rows = r.ok ? await r.json() : [];
    const lead = Array.isArray(rows) ? rows[0] : null;
    if (!lead) return Response.json({ ok: false, motivo: "lead" }, { status: 404 });
    const email = String(lead.email || "").toLowerCase().trim();
    let curso = false;
    if (email) {
      const o = await fetch(
        `${SUPA}/rest/v1/orders?customer_email=eq.${encodeURIComponent(email)}&product=eq.${encodeURIComponent(CURSO)}&status=eq.paid&select=id&limit=1`,
        { headers: H, cache: "no-store" }
      );
      const a = o.ok ? await o.json() : [];
      curso = Array.isArray(a) && a.length > 0;
    }
    // 10/12 noite: lead da campanha de COMPRA (ROTA R$27) é o braço da SLO: aulas trancadas até comprar. Os outros ganham as aulas de bônus.
    const slo = /120257207229380321/.test(String(lead.utms?.utm_campaign || ""));
    const nome = String(lead.name || "").trim().split(/\s+/)[0] || "";
    return Response.json({ ok: true, nome, curso, slo }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
