// ═══════════════════════════════════════════════════════════════════
//  /api/acesso-magico — ponte de acesso pra plataforma nova.
//  POST {email}: se o e-mail tem compra paga (orders), gera magic link
//  do Supabase e envia por e-mail (Resend). Usado pela página /acesso
//  (linkada no curso antigo/área de membros Kiwify e nos e-mails).
// ═══════════════════════════════════════════════════════════════════
import { NextResponse } from "next/server";
import { garanteAssinaturaLegado } from "../../lib/legado-assinatura";

export const runtime = "nodejs";
export const maxDuration = 30;

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const APP_URL = process.env.APP_URL || "https://app.fluencyroute.com.br";
const FROM = "Rota da Fluência <contato@acesso.fluencyroute.com.br>";

export async function POST(request: Request) {
  const SK = process.env.SUPABASE_SERVICE_KEY!;
  const RESEND = process.env.RESEND_API_KEY!;
  const H = { apikey: SK, Authorization: `Bearer ${SK}`, "Content-Type": "application/json" };

  let email = "";
  try {
    const body = await request.json();
    email = String(body.email || "").toLowerCase().trim();
  } catch {}
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ ok: false, motivo: "email_invalido" }, { status: 400 });
  }

  // 1. é comprador? (qualquer pedido pago, sem reembolso)
  const ped = await fetch(
    `${SUPA}/rest/v1/orders?select=id&customer_email=ilike.${encodeURIComponent(email)}&status=eq.paid&limit=1`,
    { headers: H, cache: "no-store" }
  );
  const pedidos = await ped.json().catch(() => []);
  if (!Array.isArray(pedidos) || pedidos.length === 0) {
    // 1b. 30/11 ALUNO ANTIGO DA KIWIFY (Marcos: "quando eles entrarem na área de membros da Kiwify, eles consigam acessar").
    //     Comprou antes do sistema atual: não tem pedido nem conta. public.kiwify_legado = export da Kiwify (só vendas PAGAS de inglês).
    //     Achou → cria a conta e UM pedido manual (amount 0, utm_source legado-kiwify) só dessa pessoa, na hora em que ela entra.
    //     Nada é enviado pra ninguém de forma ativa: só libera quem digita o próprio e-mail aqui.
    const lg = await fetch(`${SUPA}/rest/v1/kiwify_legado?select=email,nome,celular,produtos,primeira&email=eq.${encodeURIComponent(email)}&limit=1`, { headers: H, cache: "no-store" });
    const leg: any[] = await lg.json().catch(() => []);
    const l = Array.isArray(leg) ? leg[0] : null;
    if (!l) return NextResponse.json({ ok: false, motivo: "compra_nao_encontrada" });
    await fetch(`${SUPA}/auth/v1/admin/users`, { method: "POST", headers: H, body: JSON.stringify({ email, password: crypto.randomUUID(), email_confirm: true, user_metadata: { full_name: l.nome, phone: l.celular } }) }).catch(() => null); // já existe = 422, segue
    const produto = /Inglês Funcional/.test(l.produtos || "") ? "Inglês Funcional" : String(l.produtos || "Inglês Funcional").split(", ")[0];
    const op = await fetch(`${SUPA}/rest/v1/orders`, { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ pagarme_order_id: `legado-kiwify-${email}`, customer_name: l.nome, customer_email: email, product: produto, amount_cents: 0, payment_method: "manual", installments: 12, status: "paid", utm_source: "legado-kiwify", utm_medium: `liberacao automatica (/acesso): compra Kiwify ${l.primeira} (Pago), anterior ao sistema atual` }) }).catch(() => null);
    if (!op || (!op.ok && op.status !== 409)) {
      console.error("[acesso-magico] legado: pedido manual falhou", op?.status);
      return NextResponse.json({ ok: false, motivo: "erro_link" }, { status: 500 });
    }
    await fetch(`${SUPA}/rest/v1/kiwify_legado?email=eq.${encodeURIComponent(email)}`, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ liberado_em: new Date().toISOString() }) }).catch(() => null);
  }

  // 2. gera magic link
  const gl = await fetch(`${SUPA}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ type: "magiclink", email, options: { redirect_to: APP_URL } }),
  });
  const glJson: any = await gl.json().catch(() => null);
  const tokenHash = glJson?.hashed_token || glJson?.properties?.hashed_token;
  // 01/12: aluno antigo da Kiwify precisa de assinatura, senão o app manda de volta pro login (lib/legado-assinatura)
  {
    const uid = glJson?.id || glJson?.user?.id;
    const ehLegado = await fetch(`${SUPA}/rest/v1/orders?select=id&customer_email=ilike.${encodeURIComponent(email)}&pagarme_order_id=like.legado-kiwify-*&limit=1`, { headers: H, cache: "no-store" }).then((r) => r.json()).catch(() => []);
    if (uid && Array.isArray(ehLegado) && ehLegado.length > 0) await garanteAssinaturaLegado(uid, email);
  }
  // 26/11 Marcos ("para de gastar e-mail que nem um louco"): o backup por e-mail só vai no PRIMEIRO acesso (lido antes do verify, que atualiza o login)
  const jaEntrouAntes = Boolean(glJson?.last_sign_in_at || glJson?.user?.last_sign_in_at);
  if (!gl.ok || !tokenHash) {
    console.error("[acesso-magico] generate_link falhou:", gl.status, JSON.stringify(glJson).slice(0, 200));
    return NextResponse.json({ ok: false, motivo: "erro_link" }, { status: 500 });
  }

  // 2b. 24/08/2026: NÃO usar o action_link do Supabase. O redirect_to só vale se
  //     a URL estiver na allow-list do projeto (não está) e o Supabase manda pra
  //     Site URL, que é o MAESTRO (mesmo projeto). Verificamos o token aqui no
  //     servidor e entregamos a sessão direto pro app, no fragmento (#), que o
  //     app lê e guarda como ic_token/ic_refresh.
  const vr = await fetch(`${SUPA}/auth/v1/verify`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ type: "magiclink", token_hash: tokenHash }),
  });
  const sess: any = await vr.json().catch(() => null);
  if (!vr.ok || !sess?.access_token) {
    console.error("[acesso-magico] verify falhou:", vr.status, JSON.stringify(sess).slice(0, 200));
    return NextResponse.json({ ok: false, motivo: "erro_link" }, { status: 500 });
  }
  const link = `${APP_URL}/#access_token=${encodeURIComponent(sess.access_token)}&refresh_token=${encodeURIComponent(sess.refresh_token || "")}&via=acesso`;
  // link do e-mail de backup: volta pra /acesso já com o e-mail preenchido e entra sozinho
  const emailLink = `https://fluencyroute.com.br/acesso?email=${encodeURIComponent(email)}&auto=1`;

  // 3. entrada instantânea: devolve o link pro browser redirecionar na hora.
  //    (Backup por e-mail em paralelo, sem bloquear a resposta.)
  const html = `<!doctype html><html><body style="margin:0;background:#FAFAF6;font-family:-apple-system,'Segoe UI',sans-serif;color:#15201E">
  <div style="max-width:480px;margin:0 auto;padding:32px 24px">
    <p style="font-weight:900;letter-spacing:3px;font-size:12px">FLUENCY <span style="color:#12B5AC">ROUTE</span></p>
    <h1 style="font-size:24px;font-weight:900;letter-spacing:-1px;line-height:1.25;margin:18px 0 10px">Seu atalho pro app de treino.</h1>
    <p style="font-size:16px;color:#3D4A49;line-height:1.65">Você acabou de entrar no seu app de treino (Listening e Shadowing com cenas de série). Pra entrar de novo qualquer dia, use o botão abaixo: ele te leva pra entrada sem senha. As aulas do curso também ficam dentro do app: na tela inicial, em Seus bônus, toque em Aulas e materiais complementares.</p>
    <a href="${emailLink}" style="display:inline-block;margin:16px 0 8px;background:#0B6E68;color:#fff;font-weight:900;font-size:16px;padding:16px 28px;border-radius:12px;text-decoration:none">ENTRAR NO APP DE TREINO</a>
  </div></body></html>`;
  if (!jaEntrouAntes) fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: email, subject: "Seu atalho pro app de treino (bônus)", html }),
  }).catch(() => {});

  return NextResponse.json({ ok: true, link });
}
