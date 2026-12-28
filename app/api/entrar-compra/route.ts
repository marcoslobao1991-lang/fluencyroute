// 17/12/2026 · Acesso SEM depender de e-mail (comprador Hotmart).
// Motivo: e-mail de operadora japonesa (@ezweb.ne.jp etc.) aceita e some com o e-mail da senha; o comprador só vê o PDF
// da Hotmart e pede reembolso ("arquivos não abrem"). Aqui ele digita o e-mail + o código da compra (HP...) que a Hotmart
// mostra em "Minhas compras" e recebe uma senha nova NA TELA. Página: public/entrar.html (link nos PDFs da Hotmart).
import { NextResponse } from "next/server";
import crypto from "crypto";

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const KEY = process.env.SUPABASE_SERVICE_KEY || "";
const sb = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" });
const APP = "https://ruta-fluency-es.vercel.app/manu";
const LANGS = ["es", "it", "fr", "ja", "tr", "ar", "ko"];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email || "").trim().toLowerCase();
  const tx = String(b?.tx || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!email.includes("@") || !/^HP\d{6,}$/.test(tx)) return NextResponse.json({ ok: false, erro: "dados" }, { status: 400 });

  const r = await fetch(`${SUPA}/rest/v1/rpc/get_user_id_by_email`, { method: "POST", headers: sb(), body: JSON.stringify({ p_email: email }) });
  let uid: unknown = r.ok ? await r.json() : null;
  if (Array.isArray(uid)) uid = uid[0]?.id || uid[0];
  if (uid && typeof uid === "object") uid = (uid as { id?: string }).id;
  if (!uid) { await espera(1200); return NextResponse.json({ ok: false, erro: "nao_achou" }, { status: 404 }); }

  const q = await fetch(`${SUPA}/rest/v1/subscriptions?select=status,plan,pagarme_order_id&user_id=eq.${uid}&pagarme_order_id=like.HP*`, { headers: sb(), cache: "no-store" });
  const subs: { status: string; pagarme_order_id: string }[] = q.ok ? await q.json() : [];
  if (!subs.some((s) => s.pagarme_order_id === tx)) { await espera(1200); return NextResponse.json({ ok: false, erro: "nao_achou" }, { status: 404 }); }
  if (!subs.some((s) => s.status === "active")) return NextResponse.json({ ok: false, erro: "inativo" }, { status: 403 });

  const c = "abcdefghjkmnpqrstuvwxyz23456789";
  let pass = "";
  for (let i = 0; i < 8; i++) pass += c[crypto.randomInt(c.length)];
  const up = await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { method: "PUT", headers: sb(), body: JSON.stringify({ password: pass }) });
  if (!up.ok) return NextResponse.json({ ok: false, erro: "senha" }, { status: 500 });
  const u = await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { headers: sb(), cache: "no-store" }).then((x) => x.json()).catch(() => null);
  const l = String(u?.user_metadata?.lang || "es");
  const lang = LANGS.includes(l) ? l : "es";
  return NextResponse.json({ ok: true, email, senha: pass, lang, link: `${APP}?lang=${lang}` });
}
