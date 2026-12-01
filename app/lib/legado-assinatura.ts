// 01/12/2026: aluno antigo da Kiwify (kiwify_legado) liberado pela /acesso ou pelo WhatsApp ganhava conta e pedido,
// mas NÃO ganhava assinatura → o app (que só deixa entrar quem tem subscription ativa) mandava de volta pro login.
// Casos Hamilton e Marcos Ramalho (01/12). O curso antigo foi vendido com acesso vitalício, então a linha é 'lifetime'
// com validade 2099 (mesmo formato do upsell vitalício). Só cria se a pessoa não tiver nenhuma assinatura ativa.
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://petrtewismhpzidcmmwb.supabase.co";

export async function garanteAssinaturaLegado(userId: string, email: string): Promise<boolean> {
  const KEY = process.env.SUPABASE_SERVICE_KEY || "";
  if (!userId || !KEY) return false;
  const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
  try {
    const r = await fetch(`${SUPA}/rest/v1/subscriptions?user_id=eq.${userId}&status=eq.active&select=id&limit=1`, { headers: H, cache: "no-store" });
    const rows = await r.json().catch(() => []);
    if (Array.isArray(rows) && rows.length > 0) return true;
    const ins = await fetch(`${SUPA}/rest/v1/subscriptions`, {
      method: "POST",
      headers: { ...H, Prefer: "return=minimal" },
      body: JSON.stringify({
        user_id: userId,
        status: "active",
        plan: "lifetime",
        pagarme_order_id: `legado-kiwify-${email}`,
        started_at: new Date().toISOString(),
        expires_at: "2099-12-31T00:00:00.000Z",
      }),
    });
    if (!ins.ok) console.error("[legado-assinatura] falhou", ins.status, (await ins.text()).slice(0, 200));
    return ins.ok;
  } catch (e: any) {
    console.error("[legado-assinatura] erro", e?.message);
    return false;
  }
}
