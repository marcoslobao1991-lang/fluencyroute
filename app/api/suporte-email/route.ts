// /api/suporte-email — caixa de SUPORTE da Fluency Route (25/11/2026).
// O Resend recebe tudo que chega em *@acesso.fluencyroute.com.br (MX acesso → receive-sae1.forge.rmta.net)
// e manda o webhook email.received pra cá. Aqui: grava em suporte_emails, vê se o remetente é comprador
// e responde na hora. Comprador ganha senha nova + link do app + resposta ao que escreveu (gpt-4.1-mini).
// Pedido de reembolso NÃO é negado nem prometido: a resposta resolve o acesso e diz que o pedido segue aberto.
// O que a IA não resolve fica com status 'revisar' pro Claude cuidar na sessão.
import { NextResponse } from "next/server";
import crypto from "node:crypto";

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const FROM = "Suporte Fluency Route <contato@acesso.fluencyroute.com.br>";
const APP = "https://app.fluencyroute.com.br/manu";

function sb() {
  const K = process.env.SUPABASE_SERVICE_KEY!;
  return { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" };
}

// assinatura svix (Resend webhooks)
function assinaturaOk(body: string, h: Headers) {
  const secret = process.env.RESEND_INBOUND_SECRET;
  if (!secret) return true; // sem segredo configurado: aceita (só grava e responde; não expõe nada)
  const id = h.get("svix-id") || "", ts = h.get("svix-timestamp") || "", sig = h.get("svix-signature") || "";
  if (!id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const esperado = crypto.createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  return sig.split(" ").some((s) => s.split(",")[1] === esperado);
}

// 17/12/2026: a IA às vezes volta vazia (8 e-mails sem resposta de 14 a 17/12). Tenta mais 2 modelos e guarda o erro.
let ultimoErroIA = "";
async function oa(init: RequestInit): Promise<Response> {
  const body = JSON.parse(String(init.body || "{}"));
  for (const model of [body.model, "gpt-4.1", "gpt-4o-mini"]) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", { ...init, body: JSON.stringify({ ...body, model }) });
      const j = await r.json().catch(() => ({}));
      if (String(j?.choices?.[0]?.message?.content || "").trim()) return new Response(JSON.stringify(j));
      ultimoErroIA = `${model}: http ${r.status} ${j?.error?.code || ""} ${String(j?.error?.message || "vazio").slice(0, 120)} fim=${j?.choices?.[0]?.finish_reason || ""}`;
    } catch (e) { ultimoErroIA = `${model}: ${(e as Error).message}`; }
  }
  return new Response("{}");
}
// resposta-padrão quando a IA falha nas 3 tentativas (a pessoa nunca fica sem resposta; o caso vai pra revisar)
const PADRAO: Record<Lang, string> = {
  pt: "Recebemos sua mensagem. Uma pessoa da nossa equipe vai ler com atenção e te responder por aqui em até 24 horas.",
  es: "Recibimos tu mensaje. Una persona de nuestro equipo lo va a leer con atención y te responde por aquí en menos de 24 horas.",
  it: "Abbiamo ricevuto il tuo messaggio. Una persona del nostro team lo leggerà con attenzione e ti risponderà qui entro 24 ore.",
  fr: "Nous avons bien reçu ton message. Une personne de notre équipe va le lire attentivement et te répondre ici sous 24 heures.",
  en: "We got your message. A person from our team will read it carefully and reply here within 24 hours.",
  ja: "メッセージを受け取りました。担当者が内容を確認し、24時間以内にこちらからご返信いたします。",
  tr: "Mesajını aldık. Ekibimizden biri dikkatlice okuyup 24 saat içinde buradan yanıt verecek.",
};

function emailDe(s: string) {
  const m = (s || "").match(/<([^>]+)>/);
  return (m ? m[1] : s || "").trim().toLowerCase();
}

function semCitacao(t: string) {
  // corta o histórico citado ("Em ... escreveu:", "> ...")
  const linhas = (t || "").split(/\r?\n/);
  const out: string[] = [];
  for (const l of linhas) {
    if (/^(Em |On ).{5,120}(escreveu|wrote):?\s*$/i.test(l.trim()) || /^\d{4}年\d{1,2}月\d{1,2}日.{0,120}[:：]\s*$/.test(l.trim()) || /^-{2,}\s*(Mensagem|Original)/i.test(l.trim())) break;
    if (l.trim().startsWith(">")) continue;
    out.push(l);
  }
  return out.join("\n").trim().slice(0, 4000);
}

async function comprador(email: string) {
  const r = await fetch(
    `${SUPA}/rest/v1/orders?select=product,created_at&customer_email=ilike.${encodeURIComponent(email)}&status=eq.paid&order=created_at.desc&limit=5`,
    { headers: sb(), cache: "no-store" },
  );
  const j = r.ok ? await r.json() : [];
  return Array.isArray(j) && j.length ? (j as { product: string }[]).map((o) => o.product).join(", ") : null;
}


// 17/12/2026: a pessoa escreve de OUTRO e-mail mas manda o código da compra (HP...) ou o e-mail da compra no texto.
// Antes recebia 6 vezes "mande o e-mail da compra" (cliente JP HP1148479722 desistiu). Código HP prova a compra:
// a resposta com a senha vai pra quem escreveu. Só o e-mail (sem HP): a senha vai pro e-mail DA COMPRA, nunca pra outro.
async function compradorNoTexto(t: string, de: string): Promise<{ email: string; porHP: boolean } | null> {
  const hp = (t.match(/HP\s?\d{8,}/i) || [""])[0].replace(/\s/g, "").toUpperCase();
  if (hp) {
    const q = await fetch(`${SUPA}/rest/v1/subscriptions?select=user_id&pagarme_order_id=eq.${hp}&limit=1`, { headers: sb(), cache: "no-store" });
    const j = q.ok ? await q.json() : [];
    const uid = Array.isArray(j) && j[0]?.user_id;
    if (uid) {
      const u = await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { headers: sb(), cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (u?.email) return { email: String(u.email).toLowerCase(), porHP: true };
    }
  }
  const emails = [...new Set((t.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []).map((e) => e.toLowerCase()))].filter((e) => e !== de && !/fluencyroute|hotmart|kiwify/.test(e)).slice(0, 3);
  for (const e of emails) if ((await comprador(e)) || (await compradorHotmart(e))) return { email: e, porHP: false };
  return null;
}

// 13/12/2026 HOTMART: quem compra pela Hotmart não está em orders. LATAM/IT/FR = subscriptions (transação HP…) com user_metadata.lang;
// espanhol (Trick) = spanish_access. Antes caíam em "não achamos sua compra", e em português.
type Lang = "pt" | "es" | "it" | "fr" | "en" | "ja" | "tr"; // 14/12: + japonês; 17/12: + turco
type Hotmart = { produto: string; lang: Lang; ativo: boolean; link: string; senha: boolean };

async function compradorHotmart(email: string): Promise<Hotmart | null> {
  const t = await fetch(`${SUPA}/rest/v1/spanish_access?select=token&email=ilike.${encodeURIComponent(email)}&limit=1`, { headers: sb(), cache: "no-store" });
  const tj = t.ok ? await t.json() : [];
  if (Array.isArray(tj) && tj[0]?.token)
    return { produto: "Essential Spanish Fluency (Hotmart)", lang: "en", ativo: true, link: `https://fluencyroute.com.br/spanish-app.html?k=${tj[0].token}`, senha: false };
  const r = await fetch(`${SUPA}/rest/v1/rpc/get_user_id_by_email`, { method: "POST", headers: sb(), body: JSON.stringify({ p_email: email }) });
  let uid = r.ok ? await r.json() : null;
  if (Array.isArray(uid)) uid = uid[0]?.id || uid[0];
  if (uid && typeof uid === "object") uid = (uid as { id?: string }).id;
  if (!uid) return null;
  const q = await fetch(`${SUPA}/rest/v1/subscriptions?select=status&user_id=eq.${uid}&pagarme_order_id=like.HP*`, { headers: sb(), cache: "no-store" });
  const subs = q.ok ? await q.json() : [];
  if (!Array.isArray(subs) || !subs.length) return null;
  const u = await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { headers: sb(), cache: "no-store" }).then((x) => x.json()).catch(() => null);
  const l = u?.user_metadata?.lang;
  const lang: Lang = l === "it" || l === "fr" || l === "ja" || l === "tr" ? l : "es";
  return { produto: "Fluency Route app (Hotmart)", lang, ativo: subs.some((x: { status: string }) => x.status === "active"), link: `https://ruta-fluency-es.vercel.app/manu?lang=${lang}`, senha: true };
}

const T: Record<Lang, { oi: string; correo: string; senha: string; botao: string; fim: string; abraco: string; assina: string }> = {
  pt: { oi: "Oi,", correo: "E-mail", senha: "Senha nova", botao: "ENTRAR NO APP PELO CELULAR", fim: "Qualquer coisa, é só responder este e-mail.", abraco: "Um abraço,", assina: "Suporte Fluency Route" },
  es: { oi: "Hola,", correo: "Correo", senha: "Contraseña nueva", botao: "ENTRAR A LA APP", fim: "Cualquier cosa, solo responde este correo.", abraco: "Un abrazo,", assina: "Soporte Fluency Route" },
  it: { oi: "Ciao,", correo: "Email", senha: "Nuova password", botao: "ENTRA NELL'APP", fim: "Per qualsiasi cosa, rispondi pure a questa email.", abraco: "Un abbraccio,", assina: "Assistenza Fluency Route" },
  fr: { oi: "Bonjour,", correo: "E-mail", senha: "Nouveau mot de passe", botao: "ENTRER DANS L'APP", fim: "Pour toute question, réponds simplement à cet e-mail.", abraco: "À bientôt,", assina: "Support Fluency Route" },
  en: { oi: "Hi,", correo: "Email", senha: "New password", botao: "OPEN THE APP", fim: "If you need anything else, just reply to this email.", abraco: "Best,", assina: "Fluency Route Support" },
  tr: { oi: "Merhaba,", correo: "E-posta", senha: "Yeni şifre", botao: "UYGULAMAYA GİR", fim: "Başka bir şey olursa bu e-postayı yanıtlaman yeterli.", abraco: "Sevgiler,", assina: "Fluency Route Destek" },
  ja: { oi: "お問い合わせありがとうございます。", correo: "メールアドレス", senha: "新しいパスワード", botao: "アプリを開く", fim: "ほかにもご不明な点がありましたら、このメールにそのままご返信ください。", abraco: "今後ともよろしくお願いいたします。", assina: "Fluency Route サポート" },
};
const IDIOMA: Record<Lang, string> = { pt: "português do Brasil", es: "espanhol neutro da América Latina (tuteo)", it: "italiano", fr: "francês (tu)", en: "inglês americano", ja: "japonês educado (です・ます), natural, como um atendimento de empresa japonesa", tr: "turco (sen), natural e cordial" };
const PEDE_REEMBOLSO = /reembols|rembols|rermbols|refund|rimbors|devoluci|devuelv|money back|chargeback|reclamo|cancel|annul|返金|返品|キャンセル|解約|退会/i;

async function redigirHotmart(texto: string, assunto: string, c: Hotmart, querReembolso: boolean) {
  const sys = `Você responde o e-mail de suporte da Fluency Route. Escreva SOMENTE em ${IDIOMA[c.lang]}, tom humano, caloroso e direto, no máximo 5 frases curtas, sem emoji, sem travessão, sem saudação de abertura (ela já vem) e sem assinatura.
FATOS:
- Esta pessoa É compradora e a compra foi pela Hotmart. NUNCA peça o e-mail da compra nem diga que não achou a compra.
- ${c.lang === "en" ? "O produto é um app de espanhol" : "O produto é um app de inglês com cenas de séries"}, abre no navegador do celular, não precisa baixar em loja.
- ${querReembolso ? "A pessoa pediu reembolso ou cancelamento. Não fale de senha, botão nem link." : !c.ativo ? "O acesso dela não está ativo: diga que uma pessoa da equipe vai conferir." : c.senha ? "Logo abaixo da sua resposta o sistema coloca sozinho uma senha nova e o botão de entrar. A senha da Hotmart não serve no app." : "Logo abaixo da sua resposta o sistema coloca sozinho o botão que entra direto, sem senha."}
- NUNCA escreva uma senha, um código ou um link: diga só que estão logo abaixo.
- O app pode ser salvo na tela inicial do celular.
REGRAS:
- Reembolso ou cancelamento: só fale disso se a pessoa pediu. Se pediu, não negue, não discuta, não peça para testar nada: diga que o pedido foi recebido e que uma pessoa da equipe vai cuidar dele e responder por aqui. Não prometa prazo nem que o dinheiro já voltou.
- Nunca invente preço, prazo, bônus ou funcionalidade fora dos fatos.
- Se não der pra entender o pedido, pergunte em uma frase o que ela precisa.`;
  const r = await oa({
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1-mini", temperature: 0.3, messages: [{ role: "system", content: sys }, { role: "user", content: `Assunto: ${assunto}\n\n${texto || "(e-mail vazio)"}` }] }),
  });
  const j = await r.json().catch(() => ({}));
  return (j?.choices?.[0]?.message?.content || "").trim();
}

// 13/12/2026 QUEM NÃO É COMPRADOR: descobre a língua (pela 1ª mensagem que a pessoa mandou, porque depois ela pode só estar
// acompanhando a língua em que respondemos) e o tipo do pedido. Dúvida antes de comprar é venda: responde a pergunta, não pede e-mail de compra.
type Tipo = "duvida_antes_de_comprar" | "acesso" | "reembolso" | "outro";
async function classificar(texto: string, assunto: string, primeira: string): Promise<{ lang: Lang; tipo: Tipo }> {
  const r = await oa({
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4.1-mini", temperature: 0, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `Classifique um e-mail de suporte de um app de idiomas. Responda só JSON: {"idioma_primeira":"pt|es|it|fr|ja|en","idioma_atual":"pt|es|it|fr|ja|en","tipo":"duvida_antes_de_comprar|acesso|reembolso|outro"}.
idioma_primeira = língua em que está escrita a PRIMEIRA MENSAGEM, olhando só para ela. idioma_atual = língua da MENSAGEM ATUAL. As duas podem ser diferentes. Outra língua = "en".
tipo: duvida_antes_de_comprar = ainda não comprou e pergunta sobre preço, pagamento, prazo, garantia ou como funciona; perguntar como é a garantia ou o reembolso antes de comprar também é duvida_antes_de_comprar. acesso = já comprou e não consegue entrar. reembolso = já comprou e quer o dinheiro de volta ou cancelar.` },
        { role: "user", content: `PRIMEIRA MENSAGEM:\n${primeira || "(vazia)"}\n\nMENSAGEM ATUAL (assunto: ${assunto}):\n${texto || "(vazia)"}` },
      ],
    }),
  });
  const j = await r.json().catch(() => ({}));
  let o: { idioma_primeira?: string; idioma_atual?: string; tipo?: string } = {};
  try { o = JSON.parse(j?.choices?.[0]?.message?.content || "{}"); } catch {}
  const id = (primeira ? o.idioma_primeira : o.idioma_atual) || "";
  const lang = (["pt", "es", "it", "fr", "ja", "en", "tr"].includes(id) ? id : "pt") as Lang;
  const tipo = (["duvida_antes_de_comprar", "acesso", "reembolso"].includes(o.tipo || "") ? o.tipo : "outro") as Tipo;
  return { lang, tipo };
}

async function primeiraMensagem(email: string) {
  const r = await fetch(`${SUPA}/rest/v1/suporte_emails?select=texto&de=eq.${encodeURIComponent(email)}&order=id.asc&limit=1`, { headers: sb(), cache: "no-store" });
  const j = r.ok ? await r.json() : [];
  return String(j?.[0]?.texto || "").slice(0, 1500);
}

const EUROPA = (preco: string) => `Custa ${preco}, imposto incluído, em pagamento ÚNICO: não há renovação automática nem cobrança depois. O acesso dura 12 MESES (plano anual), NÃO é vitalício. Garantia incondicional de 30 dias: reembolso integral, mesmo que a pessoa já tenha usado o app e começado as aulas, sem precisar explicar o motivo, pedido direto na Hotmart. Há ainda uma garantia estendida de 90 dias para quem aplica o método.`;
const OFERTA: Record<Lang, string> = {
  fr: EUROPA("67 €"),
  it: EUROPA("49 € (preço com desconto; o vídeo fala em 67 €, mas hoje a pessoa paga 49 €)"),
  ja: EUROPA("9.800 ienes (escreva 9,800円（税込）)"),
  tr: EUROPA("US$ 39"),
  es: "Pagamento ÚNICO, sem renovação automática. O acesso dura 12 MESES (plano anual), NÃO é vitalício. Garantia de 7 dias com reembolso integral, pedido direto na Hotmart. O preço na moeda da pessoa aparece na página de pagamento: não escreva valor.",
  pt: "O acesso do plano principal dura 12 MESES, NÃO é vitalício. Garantia de 7 dias com reembolso integral. O preço e o parcelamento aparecem na página de pagamento: não escreva valor.",
  en: "O preço, o prazo de acesso e a garantia estão na página de pagamento. Não afirme nenhum desses números: se a pessoa perguntar, diga que alguém da equipe confirma por aqui.",
};

async function redigirSemCompra(texto: string, assunto: string, lang: Lang, tipo: Tipo) {
  const sys = `Você responde o e-mail de suporte da Fluency Route. Escreva SOMENTE em ${IDIOMA[lang]}, mesmo que a mensagem esteja em outra língua. Tom humano, caloroso e direto, frases curtas, sem emoji, sem travessão, sem saudação de abertura (ela já vem) e sem assinatura.
FATOS DO PRODUTO:
- ${lang === "en" ? "Temos apps de idiomas com cenas de séries (inglês e espanhol)." : "É um app de inglês com cenas de séries como Friends: ouvir, repetir e treinar a pronúncia com nota."} Abre no navegador do celular, não precisa baixar em loja.
- ${OFERTA[lang]}
SITUAÇÃO:
- ${tipo === "duvida_antes_de_comprar" ? "A pessoa AINDA NÃO COMPROU e quer tirar dúvidas. Responda TODAS as perguntas dela, uma a uma, só com os fatos acima. Não peça e-mail de compra, não fale como se ela já tivesse pedido reembolso e não mande testar nada." : tipo === "reembolso" ? "A pessoa quer reembolso ou cancelamento e não achamos compra com este e-mail. Não negue, não discuta, não peça para testar nada. Diga que o pedido foi recebido e que uma pessoa da equipe vai cuidar dele, e peça o e-mail usado na compra. Não prometa prazo. No máximo 4 frases." : tipo === "acesso" ? "Não achamos compra com este e-mail. Peça o e-mail usado na compra (pode ser outro, o que aparece no recibo da compra) para liberar o acesso. No máximo 4 frases." : "Se for agradecimento ou recado, agradeça em uma ou duas frases. Se não der para entender o pedido, pergunte em uma frase o que ela precisa."}
REGRAS:
- NUNCA invente preço, prazo, bônus ou funcionalidade. Se a resposta não está nos fatos, diga que alguém da equipe vai confirmar por aqui.
- NUNCA escreva senha, código ou link.`;
  const r = await oa({
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1", temperature: 0.3, messages: [{ role: "system", content: sys }, { role: "user", content: `Assunto: ${assunto}\n\n${texto || "(e-mail vazio)"}` }] }),
  });
  const j = await r.json().catch(() => ({}));
  return (j?.choices?.[0]?.message?.content || "").trim();
}

async function senhaNova(email: string) {
  const r = await fetch(`${SUPA}/rest/v1/rpc/get_user_id_by_email`, { method: "POST", headers: sb(), body: JSON.stringify({ p_email: email }) });
  let uid = r.ok ? await r.json() : null;
  if (Array.isArray(uid)) uid = uid[0]?.id || uid[0];
  if (uid && typeof uid === "object") uid = (uid as { id?: string }).id;
  const c = "abcdefghjkmnpqrstuvwxyz23456789";
  let pass = "";
  for (let i = 0; i < 8; i++) pass += c[crypto.randomInt(c.length)];
  if (uid) {
    const up = await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { method: "PUT", headers: sb(), body: JSON.stringify({ password: pass }) });
    if (up.ok) return pass;
  } else {
    const cr = await fetch(`${SUPA}/auth/v1/admin/users`, { method: "POST", headers: sb(), body: JSON.stringify({ email, password: pass, email_confirm: true }) });
    if (cr.ok) return pass;
  }
  return null;
}

async function redigir(texto: string, assunto: string, produto: string | null) {
  const sys = `Você responde o e-mail de suporte da Fluency Route (curso de inglês). Português do Brasil, tom humano, caloroso e direto, no máximo 5 frases curtas, sem emoji, sem travessão, sem saudação de abertura (ela já vem) e sem assinatura.
FATOS:
- O produto agora é um APP que funciona no celular: app.fluencyroute.com.br/manu. Friends, How I Met Your Mother e Two and a Half Men minuto a minuto (ouve sem legenda, repete até o som grudar, teste), pronúncia com nota, discursos famosos, e a Manu (professora de IA) no botão Ajuda.
- As aulas antigas na área da Kiwify são a versão anterior; o app é o principal.
- Sem senha: fluencyroute.com.br/acesso, digita o e-mail da compra e entra na hora.
- ${produto ? `Esta pessoa É compradora (${produto}). Uma senha nova vai logo abaixo da sua resposta, não escreva senha.` : "Não achamos compra com o e-mail de onde a pessoa escreveu. Peça o e-mail usado na compra (pode ser outro) para liberarmos."}
REGRAS:
- Reembolso: não negue, não prometa, não discuta. Diga que o pedido dela continua aberto e é respeitado, e peça só que teste o app hoje (minuto 1 de Friends, uns 10 minutos). Se mesmo assim quiser, é só manter o pedido.
- Nunca invente preço, prazo, bônus ou funcionalidade fora dos fatos.
- Se não der pra entender o pedido, pergunte em uma frase o que ela precisa.`;
  const r = await oa({
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1-mini", temperature: 0.4, messages: [{ role: "system", content: sys }, { role: "user", content: `Assunto: ${assunto}\n\n${texto || "(e-mail vazio)"}` }] }),
  });
  const j = await r.json().catch(() => ({}));
  return (j?.choices?.[0]?.message?.content || "").trim();
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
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

  // conteúdo completo
  let texto = d.text || "";
  let messageId = d.message_id || "";
  if (rid) {
    const r = await fetch(`https://api.resend.com/emails/receiving/${rid}`, {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "User-Agent": "fluencyroute-suporte" },
      cache: "no-store",
    });
    if (r.ok) {
      const e = await r.json();
      texto = e.text || (e.html || "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ") || texto;
      messageId = e.message_id || e.headers?.["message-id"] || messageId;
    }
  }
  texto = semCitacao(texto);

  // grava (idempotente por resend_id)
  const ins = await fetch(`${SUPA}/rest/v1/suporte_emails?on_conflict=resend_id`, {
    method: "POST",
    headers: { ...sb(), Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({ resend_id: rid || null, de, para, assunto, texto }),
  });
  const linha = ins.ok ? (await ins.json())[0] : null;
  if (!linha) return NextResponse.json({ ok: true, duplicado: true });

  // não responder robô / nós mesmos / respostas automáticas
  if (!de || /acesso\.fluencyroute\.com\.br$|no-?reply|mailer-daemon|postmaster/i.test(de) || /^(auto|resposta autom|out of office|fora do escrit)/i.test(assunto)) {
    await fetch(`${SUPA}/rest/v1/suporte_emails?id=eq.${linha.id}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "ignorado" }) });
    return NextResponse.json({ ok: true, ignorado: "automatico" });
  }

  // aviso das próprias plataformas (venda, reembolso): não responder, fica pra revisão
  if (/@([\w-]+\.)*(hotmart|kiwify)\.com(\.br)?$/i.test(de)) {
    await fetch(`${SUPA}/rest/v1/suporte_emails?id=eq.${linha.id}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "revisar", nota: "aviso da plataforma" }) });
    return NextResponse.json({ ok: true, revisar: "plataforma" });
  }

  let quem = de, porHP = false;
  if (!(await comprador(de)) && !(await compradorHotmart(de))) {
    const achou = await compradorNoTexto(`${assunto}\n${texto}`, de);
    if (achou) { quem = achou.email; porHP = achou.porHP; }
  }
  const destino = quem === de || porHP ? de : quem;
  const prodKiwify = await comprador(quem);
  const hot = prodKiwify ? null : await compradorHotmart(quem);
  const produto = prodKiwify || hot?.produto || null;
  const sem = produto ? null : await classificar(texto, assunto, await primeiraMensagem(de));
  const lang: Lang = hot?.lang || sem?.lang || "pt";
  const tx = T[lang];
  const querReembolso = hot ? PEDE_REEMBOLSO.test(texto) : sem?.tipo === "reembolso";
  let resposta = hot ? await redigirHotmart(texto, assunto, hot, querReembolso) : sem ? await redigirSemCompra(texto, assunto, sem.lang, sem.tipo) : await redigir(texto, assunto, produto);
  const iaFalhou = !resposta;
  if (iaFalhou) resposta = PADRAO[lang];
  const pass = hot ? (hot.senha && hot.ativo && !querReembolso ? await senhaNova(quem) : null) : produto ? await senhaNova(quem) : null;

  const bloco = produto && !querReembolso && (!hot || hot.ativo)
    ? `<div style="background:#EFFBFA;border:1px solid #BFEDE9;border-radius:12px;padding:16px 18px;margin:16px 0">
<p style="margin:0 0 6px"><b>${tx.correo}:</b> ${esc(quem)}</p>
${pass ? `<p style="margin:0"><b>${tx.senha}:</b> <span style="font-family:monospace;font-size:17px;background:#fff;padding:2px 8px;border-radius:4px">${pass}</span></p>` : ""}
</div>
<p style="text-align:center;margin:20px 0"><a href="${hot ? hot.link : APP}" style="display:inline-block;background:#12B5AC;color:#fff;font-weight:700;padding:15px 28px;border-radius:10px;text-decoration:none">${tx.botao}</a></p>
${hot ? "" : `<p>Sem senha: <a href="https://fluencyroute.com.br/acesso">fluencyroute.com.br/acesso</a>, digite este e-mail e você entra na hora.</p>`}`
    : "";
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;color:#1a1a1a;font-size:15px;line-height:1.65">
<p>${tx.oi}</p>
${resposta.split(/\n{2,}|\n/).filter(Boolean).map((p: string) => `<p>${esc(p)}</p>`).join("\n")}
${bloco}
<p>${tx.fim}</p>
<p>${tx.abraco}<br>${tx.assina}</p>
</div>`;

  const env = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "User-Agent": "fluencyroute-suporte" },
    body: JSON.stringify({
      from: FROM,
      to: destino,
      reply_to: "contato@acesso.fluencyroute.com.br",
      subject: /^re:/i.test(assunto) ? assunto : `Re: ${assunto || "Fluency Route"}`,
      html,
      headers: messageId ? { "In-Reply-To": messageId, References: messageId } : undefined,
    }),
  });

  await fetch(`${SUPA}/rest/v1/suporte_emails?id=eq.${linha.id}`, {
    method: "PATCH",
    headers: sb(),
    body: JSON.stringify({
      comprador: !!produto,
      produto,
      resposta,
      respondido_em: env.ok ? new Date().toISOString() : null,
      status: !env.ok || querReembolso || iaFalhou ? "revisar" : produto || (sem && sem.tipo !== "acesso") ? "respondido" : "aguardando_email_compra",
      nota: iaFalhou ? `IA sem resposta (padrão enviado): ${ultimoErroIA}`.slice(0, 300) : !env.ok ? `envio ${env.status}` : querReembolso ? (hot ? "pediu reembolso (Hotmart)" : "pediu reembolso, compra não encontrada") : sem?.tipo === "duvida_antes_de_comprar" ? `dúvida antes de comprar (${sem.lang})` : null,
    }),
  });
  return NextResponse.json({ ok: true });
}
