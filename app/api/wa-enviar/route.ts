// 04/12/2026: resposta MANUAL da equipe pelo WhatsApp oficial (caso Cláudio: o bot prometeu "te respondo em instantes" e
// não havia como responder sem o app). Mesma trava da /api/wa-template: header x-key = chave service do Supabase.
// POST { tel: "5511...", texto: "..." } → manda texto livre (só entrega dentro da janela de 24 h) e grava em wa_mensagens.
const PH = process.env.WA_CLOUD_PHONE_ID || "";
const TOKEN = process.env.WA_CLOUD_TOKEN || "";
const KEY = process.env.SUPABASE_SERVICE_KEY || "";
const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";

async function autorizado(req: Request) {
  const k = req.headers.get("x-key") || "";
  if (!k) return false;
  if (KEY && k === KEY) return true;
  const r = await fetch(`${SUPA}/auth/v1/admin/users?per_page=1`, { headers: { apikey: k, Authorization: `Bearer ${k}` } }).catch(() => null);
  return !!r && r.ok;
}

export async function POST(req: Request) {
  if (!(await autorizado(req))) return new Response("no", { status: 401 });
  // 09/12: { template: "nome_aprovado" } manda um modelo aprovado SEM variáveis (fora da janela de 24 h); texto = o que fica no histórico
  const { tel, texto, template } = (await req.json()) as { tel?: string; texto?: string; template?: string };
  if (!tel || !/^\d{10,15}$/.test(tel) || !texto) return Response.json({ erro: "tel e texto" }, { status: 400 });
  if (template && !/^[a-z0-9_]{3,60}$/.test(template)) return Response.json({ erro: "template" }, { status: 400 });
  const r = await fetch(`https://graph.facebook.com/v21.0/${PH}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(
      template
        ? { messaging_product: "whatsapp", to: tel, type: "template", template: { name: template, language: { code: "pt_BR" } } }
        : { messaging_product: "whatsapp", to: tel, type: "text", text: { body: texto, preview_url: true } },
    ),
  });
  const j = await r.json().catch(() => ({}));
  await fetch(`${SUPA}/rest/v1/wa_mensagens`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ tel, direcao: "out", texto, status: r.ok ? "enviado_manual" : "falhou" }),
  }).catch(() => null);
  return Response.json({ ok: r.ok, meta: j }, { status: r.ok ? 200 : 502 });
}
