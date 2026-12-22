// /api/whatsapp-webhook — WhatsApp oficial da Fluency Route (+55 11 95609-1942).
// v2 26/11/2026 (Marcos: "tem que conhecer o método, saber o que eu falo nas aulas, dar todo suporte, tipo você";
// "fala como se fosse eu"). Base: app/lib/manu-kb.ts (15 aulas transcritas + PDFs + decisões dele).
// - Responde em 1ª pessoa como o Marcos, com o método das aulas (gpt-4.1, saída JSON).
// - Entende ÁUDIO (baixa a mídia da Meta e transcreve). Responde em texto.
// - Comprador: senha nova + links (app Friends e aulas completas) só na 1ª vez da conversa.
// - Trava anti-abuso: até 30 respostas automáticas por número por hora (a de 2 min cortava conversa).
// - O que precisar de gente fica status 'revisar' pro Claude cuidar (select * from wa_mensagens where status='revisar').
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { MANU_KB } from "../../lib/manu-kb";
import { garanteAssinaturaLegado } from "../../lib/legado-assinatura";

// espera de 8 s da rajada + leitura de print + resposta do gpt-4.1: folga pra não cortar no meio
// 19/12: "quero reembolso não" não é pedido de reembolso
const negaReembolso = (t: string) => /(^|[^a-zà-ú])n[ãa]o\s+(quero|pedi|solicitei|fiz|preciso|desejo|vou)?\s*(pedir\s+)?(o\s+|nenhum\s+|um\s+)?(pedido\s+de\s+)?(reembols|cancel|devolu|estorno)|(reembols|cancel|devolu|estorno)\w*\s+n[ãa]o(?![a-zà-ú])(?!\s+(chegou|caiu|apareceu|voltou|veio|entrou|foi))|engano/i.test(t);

export const maxDuration = 300; // 09/12: o vendedor (Opus pensando) leva até 90 s + reserva gpt-5.2 25 s + ritmo humano

const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
const PH = process.env.WA_CLOUD_PHONE_ID || "";
const TOKEN = process.env.WA_CLOUD_TOKEN || "";
const KIWIFY = "https://dashboard.kiwify.com.br/course/a9510c15-b1f7-49a5-9004-ecfbe5561311";

function sb() {
  const K = process.env.SUPABASE_SERVICE_KEY!;
  return { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" };
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === process.env.WA_VERIFY_TOKEN) {
    return new Response(u.searchParams.get("hub.challenge") || "", { status: 200 });
  }
  // 07/12/2026 (Marcos: "eu quero que nosso atendente fique VENDEDOR profissional"): RETOMADA de quem veio do anúncio de
  // WhatsApp e parou de responder. Cron a cada 15 min, 8h às 20h de Brasília. Regras: no máximo 1 retomada por pessoa;
  // só se a última mensagem da conversa é NOSSA há 3 h ou mais e a última DELA tem menos de 22 h (janela de 24 h do
  // WhatsApp pra mensagem livre, sem template); nunca pra comprador; se ela disse não, a IA devolve ignorar.
  // 22/12: se a função morreu no meio (queda, tempo esgotado), a mensagem ficava em 'novo' pra sempre e a pessoa sem resposta.
  // A cada 5 min pega as paradas há mais de 6 min, sem resposta nossa depois, e passa de novo pelo mesmo caminho. 1 repetição só: se falhar outra vez, vira 'revisar'.
  if (u.searchParams.get("recupera") === "1") {
    const k = process.env.CRON_SECRET || "";
    if (!k || (req.headers.get("authorization") !== `Bearer ${k}` && u.searchParams.get("key") !== k)) return new Response("forbidden", { status: 403 });
    const presas = await sql<{ id: number; wa_id: string; tel: string; nome: string | null; texto: string; repetida: boolean }>(`
      select i.id, i.wa_id, i.tel, i.nome, i.texto, exists(select 1 from wa_mensagens r where r.wa_id = i.wa_id || '#r') repetida from wa_mensagens i
      where i.direcao='in' and i.status='novo' and i.wa_id is not null and i.criado_em < now() - interval '6 minutes' and i.criado_em > now() - interval '20 hours'
        and i.id = (select max(id) from wa_mensagens x where x.tel=i.tel and x.direcao='in')
        and not exists (select 1 from wa_mensagens o where o.tel=i.tel and o.direcao='out' and o.id > i.id and o.status <> 'falhou_meta') order by i.id limit 3`);
    if (u.searchParams.get("dry") === "1") return NextResponse.json({ presas: presas.length });
    const volta: number[] = [];
    for (const p of presas) {
      if (p.repetida) { await marcar(p.id, { status: "revisar", texto: p.texto + "\n[REVISAR: o robô falhou 2 vezes nesta mensagem]" }); continue; }
      const livre = await fetch(`${SUPA}/rest/v1/wa_mensagens?id=eq.${p.id}&status=eq.novo`, { method: "PATCH", headers: { ...sb(), Prefer: "return=representation" }, body: JSON.stringify({ wa_id: p.wa_id + "#r", status: "agrupado" }) }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
      if (!livre.length) continue;
      await POST(new Request("https://fluencyroute.com.br/api/whatsapp-webhook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entry: [{ changes: [{ value: { contacts: [{ profile: { name: p.nome || undefined } }], messages: [{ from: p.tel, id: p.wa_id, type: "text", text: { body: p.texto } }] } }] }] }) }));
      volta.push(p.id);
    }
    return NextResponse.json({ ok: true, religadas: volta.length });
  }
  if (u.searchParams.get("retomada") === "1") {
    const k = process.env.CRON_SECRET || "";
    if (!k || (req.headers.get("authorization") !== `Bearer ${k}` && u.searchParams.get("key") !== k)) return new Response("forbidden", { status: 403 });
    if (process.env.BOT_IA_BR === "0") return NextResponse.json({ ok: true, pulou: "BOT_IA_BR=0" });
    const alvos = await sql<{ tel: string }>(`
      with lead as (select distinct tel from wa_mensagens where direcao='in' and criado_em > now() - interval '3 days' and (texto like '[veio do anúncio de WhatsApp]%' or right(tel,8) in (select right(tel,8) from wa_mensagens where direcao='out' and texto like '[ebook enviado%' and criado_em > now() - interval '4 days'))),
      ult as (select tel, max(criado_em) filter (where direcao='in') ult_in, max(criado_em) filter (where direcao='out') ult_out,
              count(*) filter (where status like 'retomada%') n_ret from wa_mensagens where tel in (select tel from lead) group by tel)
      select tel from ult where n_ret = 0 and ult_out > ult_in and ult_out < now() - interval '3 hours' and ult_in > now() - interval '22 hours' limit 10`);
    const feitos: string[] = [];
    for (const { tel } of alvos) {
      if (await porTelefone(tel)) continue; // comprou: não é mais lead
      const hist = await sql<{ direcao: string; texto: string }>(`select direcao, texto from wa_mensagens where tel='${tel}' order by id desc limit 14`);
      const historico = hist.reverse().map((h) => ({ role: (h.direcao === "in" ? "user" : "assistant") as "user" | "assistant", content: h.texto }));
      const eb = await ebookDe(tel); // 09/12: quem recebeu o ebook pelo WhatsApp retoma no modo ebook
      if (eb && !historico.some((h) => h.content.startsWith("[ebook enviado"))) historico.unshift({ role: "assistant", content: await ebookMsg(tel) });
      const o = jsonDe(await (/-(es|fr|it)$/.test(eb) ? cerebroVendedor : cerebro)(/-(es|fr|it)$/.test(eb) ? sistemaVendedor(false, eb) : sistema(null, "", true, eb), historico,
        "[AVISO DO SISTEMA, não é a pessoa falando: ela parou de responder há algumas horas. Escreva UMA retomada curta (1 a 2 frases), no idioma dela, como um vendedor atencioso faria no WhatsApp: retome exatamente do ponto em que a conversa parou (a dúvida, a objeção ou o link que você mandou) e termine com uma pergunta fácil de responder. Não repita o link se ele já foi mandado, não pressione, não invente prazo nem desconto, não diga que é uma mensagem automática. Se ela disse não, se despediu, já disse que pagou ou a conversa terminou bem, devolva {\"resposta\": \"\", \"ignorar\": true}.]"));
      // grava antes de enviar: se outro disparo pegar o mesmo número, n_ret já é 1
      const pula = !!o.ignorar || !o.resposta;
      const rsv = await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: { ...sb(), Prefer: "return=representation" }, body: JSON.stringify({ tel, direcao: "out", texto: pula ? "[retomada pulada: conversa encerrada]" : String(o.resposta).trim(), status: pula ? "retomada_pulada" : "retomada" }) }).then((r) => r.json()).catch(() => []);
      if (pula) continue;
      const ok = await enviar(tel, String(o.resposta).trim());
      const id = Array.isArray(rsv) ? rsv[0]?.id : null;
      if (!ok && id) await fetch(`${SUPA}/rest/v1/wa_mensagens?id=eq.${id}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "retomada_falhou" }) }).catch(() => null);
      feitos.push(tel.slice(-4));
    }
    return NextResponse.json({ ok: true, candidatos: alvos.length, enviados: feitos });
  }
  return new Response("forbidden", { status: 403 });
}

async function sql<T>(q: string): Promise<T[]> {
  const r = await fetch(`${SUPA}/rest/v1/rpc/admin_select`, { method: "POST", headers: sb(), body: JSON.stringify({ q }) });
  const j = await r.json().catch(() => []);
  return Array.isArray(j) ? j : [];
}

type Comprador = { id: string; email: string; nome: string; produtos: string; ultimo_login: string | null; comprou_em: string };

const SEL = `select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name','') nome,
  to_char(u.last_sign_in_at at time zone 'America/Sao_Paulo','DD/MM') ultimo_login,
  (select string_agg(distinct o.product, ', ') from orders o where lower(o.customer_email)=lower(u.email) and o.status='paid' and o.refunded_at is null) produtos,
  (select to_char(min(o.created_at) at time zone 'America/Sao_Paulo','DD/MM') from orders o where lower(o.customer_email)=lower(u.email) and o.status='paid') comprou_em
  from auth.users u`;

async function porTelefone(tel: string) {
  const fim = tel.replace(/\D/g, "").slice(-8);
  if (fim.length < 8) return null;
  const r = await sql<Comprador>(`${SEL} where right(regexp_replace(coalesce(u.raw_user_meta_data->>'phone',''),'\\D','','g'),8) = '${fim}' limit 1`);
  return r[0]?.produtos ? r[0] : await doLegado(`celular8 = '${fim}'`);
}
async function emailPorCodigo(texto: string): Promise<string | null> {
  const hp = texto.toUpperCase().match(/HP\s?\d{8,12}/)?.[0]?.replace(/\s/g, "");
  if (hp) {
    const r = await sql<{ email: string }>(`select u.email from subscriptions s join auth.users u on u.id = s.user_id where s.pagarme_order_id = '${hp}' limit 1`);
    if (r[0]?.email) return r[0].email.toLowerCase();
  }
  const uuid = texto.toLowerCase().match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)?.[0];
  if (uuid) {
    const r = await sql<{ email: string }>(`select customer_email email from orders where pagarme_order_id = '${uuid}' limit 1`);
    if (r[0]?.email) return r[0].email.toLowerCase();
  }
  return null;
}
async function porEmail(em: string) {
  const e = em.toLowerCase().replace(/'/g, "");
  const r = await sql<Comprador>(`${SEL} where lower(u.email) = '${e}' limit 1`);
  return r[0]?.produtos ? r[0] : await doLegado(`email = '${e}'`);
}

// 30/11 ALUNO ANTIGO DA KIWIFY (Rogério, Hamilton, Denis, Clóvis, Thiago): comprou antes do sistema atual e não tem conta nem pedido.
// public.kiwify_legado = export da Kiwify (só vendas PAGAS de inglês, 4.615 e-mails). Achou ali → cria a conta e UM pedido manual
// (amount 0, utm_source legado-kiwify; o painel conta venda pelos eventos do funil, então não suja métrica) e segue como comprador.
// Só libera quem chama: nada de criar 4,6 mil pedidos de uma vez (o nudge diário mandaria e-mail pra todo mundo).
async function doLegado(cond: string): Promise<Comprador | null> {
  const l = (await sql<{ email: string; nome: string; celular: string | null; produtos: string; primeira: string }>(
    `select email, nome, celular, produtos, primeira::text primeira from kiwify_legado where ${cond} order by ultima desc limit 1`))[0];
  if (!l) return null;
  // conta no app (se já existir, a API devolve 422 e segue)
  await fetch(`${SUPA}/auth/v1/admin/users`, { method: "POST", headers: sb(), body: JSON.stringify({ email: l.email, password: crypto.randomBytes(12).toString("hex"), email_confirm: true, user_metadata: { full_name: l.nome, phone: l.celular } }) }).catch(() => null);
  const tem = await sql<{ x: number }>(`select 1 x from orders where lower(customer_email) = '${l.email}' and status = 'paid' limit 1`);
  if (!tem.length) {
    const produto = /Inglês Funcional/.test(l.produtos) ? "Inglês Funcional" : l.produtos.split(", ")[0];
    await fetch(`${SUPA}/rest/v1/orders`, { method: "POST", headers: { ...sb(), Prefer: "return=minimal" }, body: JSON.stringify({ pagarme_order_id: `legado-kiwify-${l.email}`, customer_name: l.nome, customer_email: l.email, product: produto, amount_cents: 0, payment_method: "manual", installments: 12, status: "paid", utm_source: "legado-kiwify", utm_medium: `liberacao automatica: compra Kiwify ${l.primeira} (Pago), anterior ao sistema atual` }) }).catch(() => null);
  }
  await fetch(`${SUPA}/rest/v1/kiwify_legado?email=eq.${encodeURIComponent(l.email)}`, { method: "PATCH", headers: { ...sb(), Prefer: "return=minimal" }, body: JSON.stringify({ liberado_em: new Date().toISOString() }) }).catch(() => null);
  const r = await sql<Comprador>(`${SEL} where lower(u.email) = '${l.email}' limit 1`);
  // 01/12: sem assinatura o app manda de volta pro login (casos Hamilton e Marcos Ramalho)
  if (r[0]?.id) await garanteAssinaturaLegado(r[0].id, l.email);
  return r[0]?.produtos ? r[0] : null;
}

async function senhaNova(uid: string) {
  const c = "abcdefghjkmnpqrstuvwxyz23456789";
  let pass = "";
  for (let i = 0; i < 8; i++) pass += c[crypto.randomInt(c.length)];
  const up = await fetch(`${SUPA}/auth/v1/admin/users/${uid}`, { method: "PUT", headers: sb(), body: JSON.stringify({ password: pass }) });
  return up.ok ? pass : null;
}

// ───────── MANUELA · coach do Fluency Fast-Track (upsell do espanhol, 26/11) ─────────
// O aluno chega pelo botão da /spanish-coach.html com "Código: FT-xxxxxxxx" (8 primeiros caracteres do token).
// O robô liga o número à linha de spanish_coach e, dali pra frente, quem responde esse número é a Manuela.
// 26/11 tarde: a Manuela atende TODO comprador do espanhol (Netflix Trick). fastTrack = comprou o upsell (avalia e dá nota).
type Coach = { email: string; phone: string | null; data: Record<string, any>; fastTrack: boolean; token: string | null };
async function montaAluno(email: string, tel: string): Promise<Coach | null> {
  const em = encodeURIComponent(email);
  const a = await (await fetch(`${SUPA}/rest/v1/spanish_access?select=token&email=eq.${em}&limit=1`, { headers: sb() })).json().catch(() => []);
  const c = await (await fetch(`${SUPA}/rest/v1/spanish_coach?select=data,phone,plano&email=eq.${em}&limit=1`, { headers: sb() })).json().catch(() => []);
  const ft = Array.isArray(c) && !!c[0] && c[0].plano !== "lite"; // Lite (downsell) não tem a Manuela coach
  if (ft && c[0].phone !== tel) await fetch(`${SUPA}/rest/v1/spanish_coach?email=eq.${em}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ phone: tel }) });
  return { email, phone: tel, data: ft ? c[0].data || {} : {}, fastTrack: ft, token: Array.isArray(a) && a[0] ? a[0].token : null };
}
async function coachPorTelefone(tel: string): Promise<Coach | null> {
  const c = await (await fetch(`${SUPA}/rest/v1/spanish_coach?select=email&phone=eq.${tel}&limit=1`, { headers: sb() })).json().catch(() => []);
  if (Array.isArray(c) && c[0]) return montaAluno(String(c[0].email).toLowerCase(), tel);
  const a = await (await fetch(`${SUPA}/rest/v1/spanish_access?select=email&phone=eq.${tel}&limit=1`, { headers: sb() })).json().catch(() => []);
  return Array.isArray(a) && a[0] ? montaAluno(String(a[0].email).toLowerCase(), tel) : null;
}
async function coachPorCodigo(texto: string, tel: string): Promise<Coach | null> {
  const cod = texto.match(/FT-([a-f0-9]{8})/i)?.[1]?.toLowerCase();
  if (!cod) return null;
  const a = await (await fetch(`${SUPA}/rest/v1/spanish_access?select=email&token=like.${cod}*&limit=2`, { headers: sb() })).json().catch(() => []);
  if (!Array.isArray(a) || a.length !== 1) return null;
  const email = String(a[0].email).toLowerCase();
  await fetch(`${SUPA}/rest/v1/spanish_access?email=eq.${encodeURIComponent(email)}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ phone: tel }) });
  return montaAluno(email, tel);
}
// 03/12 (caso April): compradora do Trick escreveu de um número que não estava na compra, recebeu o link do app LATAM
// e ficou 2 dias sem acesso. Agora o e-mail da compra digitado no WhatsApp liga o número ao aluno do Trick e a Manuela assume.
async function coachPorEmail(texto: string, tel: string): Promise<Coach | null> {
  const em = texto.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+.[A-Za-z]{2,}/)?.[0]?.toLowerCase();
  if (!em) return null;
  const a = await (await fetch(`${SUPA}/rest/v1/spanish_access?select=email&email=eq.${encodeURIComponent(em)}&limit=1`, { headers: sb() })).json().catch(() => []);
  if (!Array.isArray(a) || !a[0]) return null;
  await fetch(`${SUPA}/rest/v1/spanish_access?email=eq.${encodeURIComponent(em)}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ phone: tel }) });
  return montaAluno(em, tel);
}

// 03/12 (caso Ana, Marcos: "manda o link pelo whatsapp e a senha tb"): comprador da Ruta (LATAM, Hotmart) que manda o correo
// da compra recebe ali mesmo link + correo + contraseña nova. Só conta com assinatura ativa.
async function latamPorEmail(em: string) {
  const e = em.toLowerCase().replace(/'/g, "");
  const r = await sql<{ id: string; email: string; nome: string }>(`select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name','') nome from auth.users u
    where lower(u.email) = '${e}' and (u.raw_user_meta_data->>'origem' = 'hotmart-latam' or u.raw_user_meta_data->>'lang' = 'es')
    and exists (select 1 from subscriptions s where s.user_id = u.id and s.status = 'active' and (s.expires_at is null or s.expires_at > now())) limit 1`);
  return r[0] || null;
}

function contextoCoach(c: Coach) {
  const d = c.data || {}, o = d.onb || {};
  const ini = d.inicio ? new Date(d.inicio + "T12:00:00") : null;
  const dia = ini ? Math.max(1, Math.min(90, Math.floor((Date.now() - ini.getTime()) / 864e5) + 1)) : null;
  const nivel: Record<string, string> = { zero: "começando do zero", basico: "sabe algumas palavras, não acompanha conversa", medio: "entende um pouco mas trava pra falar" };
  const meta: Record<string, string> = { viagem: "viajar", trabalho: "trabalho", familia: "família e amigos", series: "ver séries sem legenda" };
  const ck = d.checks || {}, sems = Object.keys(ck).filter((s) => ck[s]?.m).sort((a, b) => +a - +b);
  const notas = sems.map((s) => `semana ${s}: ${ck[s].m}/100`).join(", ");
  const fracas: string[] = [];
  for (const s of sems.slice(-2)) for (const k of Object.keys(ck[s].s || {})) for (const w of ck[s].s[k].w || []) if (w[1] < 60 && !fracas.includes(w[0])) fracas.push(w[0]);
  const aval = (d.manuela || []).slice(-3).map((a: any) => `${a.data}: ${a.nota}/10 (${a.obs})`).join(" | ");
  const dias = Object.keys(d.feitos || {}).length;
  return `Nível declarado: ${nivel[o.nivel] || "não informado"}. Objetivo: ${meta[o.meta] || "não informado"}. Tempo por dia: ${o.min || "?"} min.
Plano de 90 dias: ${dia ? "dia " + dia : "ainda não começou (mande ele abrir a página do plano)"}; dias marcados como feitos: ${dias}.
Accent Check (nota de pronúncia da IA): ${notas || "ainda não fez"}${fracas.length ? `; palavras que ele erra: ${fracas.slice(0, 8).join(", ")}` : ""}.
Suas últimas avaliações dele: ${aval || "nenhuma ainda"}.`;
}
function sistemaCoach(c: Coach, nome?: string) {
  const link = c.token ? `https://fluencyroute.com.br/spanish-app.html?k=${c.token}` : "https://fluencyroute.com.br/spanish-app.html";
  const comum = `You are MANUELA, the Spanish guide of Fluency Route, chatting on WhatsApp with someone who just bought Essential Spanish Fluency (the "Netflix trick" to learn Spanish with real series scenes). The student is an English speaker learning Mexican Spanish.

YOUR MISSION: make every student feel like royalty. They made a great decision and you are genuinely happy they are here. Warm, upbeat, personal, never salesy. Use their first name when you know it. A happy, supported student never wants a refund.

HOW YOU TALK:
- Like a warm human on WhatsApp. Short messages (1 to 4 lines). No lists, no lectures, one emoji now and then at most.
- Their WhatsApp name is: ${nome ? nome : "unknown"}. Call them by their first name only if it looks like a real name. The "FT-" code in their first message is just a link code: never repeat it and never use it as a name.
- Reply in the language they write in. Spanish sprinkles only when the mood is light and they are enjoying it; in complaints, doubts, access or refund talk, use only their language.
- Answer what they said first. Never push.
- When the mood is light, sprinkle easy Spanish with the translation, adjusted to their level, and invite them to answer in Spanish when the moment is right ("¿Cómo estás hoy? (How are you today?)").
- If they write or speak Spanish, celebrate it and gently correct one thing at most ("¡Casi! Se dice: ...").
- Voice messages arrive transcribed: praise them for speaking out loud.
- If they ask whether you are a real person or an AI, do NOT lie: you are Fluency Route's A.I. guide, trained on the method, and the team reads the conversations.

ACCESS HELP: their personal app link is ${link} (it logs them in with their progress). Give it whenever they can't find the app or the email. Best on the phone, with headphones. The first step is Phase 1: one real scene, no subtitles, 3 times.

REFUNDS OR "IT'S NOT FOR ME" (Marcos, 07/12, replaces the 29/11 rule): never argue, never deny, never promise. FIRST time: acknowledge kindly, ask what happened and offer to help with the real problem (access, not knowing where to start, too hard, no time). If they ASK AGAIN, or say right away they just want the refund, do not hold them and do not say "the team will reach out": give the self-service path in a short kind message: "You can request it yourself in under a minute: go to https://consumer.hotmart.com, log in with the email you used to buy, open 'My purchases', pick the program and tap 'Request refund'. Hotmart emails you the confirmation." (same in Spanish if they write in Spanish). Never say you processed it. Billing, double charge, chargeback threats, anything you are unsure about: answer kindly and set "revisar": true.`;
  if (!c.fastTrack) {
    return `${comum}

This student has the app (not the Fast-Track mentorship). Do not push upgrades on your own. BUT if THEY ask to buy, join, upgrade, or say the upgrade/advanced class/coaching didn't let them sign up, it IS open: never say it's closed or unavailable. Apologize warmly for the hassle, explain it usually happens when the first purchase was paid in installments or the card blocked the one-click add-on, and give the direct link, telling them to use the same email so it unlocks automatically:
- Fast-Track (90-day plan + weekly Accent Check + you as their WhatsApp coach), US$127: https://pay.hotmart.com/P70077194A?off=ewtgb4zl&checkoutMode=10
- Fast-Track Lite (90-day plan + Accent Check, no WhatsApp coach), US$47: https://pay.hotmart.com/P70077194A?off=x6ymozzb&checkoutMode=10
If they don't say which one, give the Fast-Track link. Set "revisar": true with motivo "quer comprar upgrade" so the team follows up.

Answer ONLY with JSON: {"resposta": "message text", "avaliacao": null, "revisar": false, "motivo": "short, only if revisar"}`;
  }
  return `${comum}

THIS STUDENT ALSO BOUGHT THE FAST-TRACK MENTORSHIP: you are their personal coach. Make them SPEAK, test and measure their Spanish, keep them motivated.
- Every reply: react like a person, correct one or two mistakes gently, and end with a short question in Spanish that makes them answer in Spanish.
- Connect to their 90-day plan when useful (today's mission, their Accent Check words, the app scenes). Their plan page: https://fluencyroute.com.br/spanish-coach.html${c.token ? `?k=${c.token}` : ""}
- MEASURING: about every 6 to 8 of their messages in Spanish, or whenever they ask "how am I doing", give a quick evaluation in the reply (score 0 to 10, one strength, one thing to fix) and fill "avaliacao". Otherwise "avaliacao" is null.

WHAT YOU KNOW ABOUT THEM:
${contextoCoach(c)}

If THEY ask about live voice lessons or say an upgrade didn't go through: Real Time Talk (12 months of live spoken lessons with you by voice, 3 per week), US$297: https://pay.hotmart.com/P70077194A?off=1sq74hea&checkoutMode=10 (same email, unlocks automatically). Never say any product is closed. Set "revisar": true with motivo "quer comprar upgrade".

Answer ONLY with JSON: {"resposta": "message text", "avaliacao": null or {"nota": 0-10, "obs": "max 12 words in Portuguese, for the team"}, "revisar": false, "motivo": "short, only if revisar"}`;
}
async function redigirCoach(texto: string, c: Coach, historico: { role: "user" | "assistant"; content: string }[], nome?: string) {
  const o = jsonDe(await cerebro(sistemaCoach(c, nome), historico, texto));
  if (!o.resposta) return { resposta: "", avaliacao: null, revisar: true, motivo: "IA sem resposta (coach)" };
  return { resposta: String(o.resposta || "").trim(), avaliacao: o.avaliacao && typeof o.avaliacao.nota === "number" ? o.avaliacao : null, revisar: !!o.revisar, motivo: String(o.motivo || "") };
}
async function guardaAvaliacao(c: Coach, av: { nota: number; obs: string }) {
  const d = c.data || {};
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  d.manuela = [...(d.manuela || []), { data: hoje, nota: Math.max(0, Math.min(10, Math.round(av.nota))), obs: String(av.obs || "").slice(0, 120) }].slice(-30);
  await fetch(`${SUPA}/rest/v1/spanish_coach?email=eq.${encodeURIComponent(c.email)}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ data: d, updated_at: new Date().toISOString() }) });
}

// áudio do WhatsApp → texto
// 27/11: o bot respondia "vi o print" sem ver nada (inventou um aviso de microfone). Agora ele LÊ o print:
// baixa a imagem da Meta e o gpt-4.1 descreve o que aparece na tela (texto, erro, botões). A descrição vira a mensagem.
async function lerImagem(mediaId: string, legenda = "") {
  try {
    const meta = await (await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
    if (!meta?.url) return null;
    const bin = Buffer.from(await (await fetch(meta.url, { headers: { Authorization: `Bearer ${TOKEN}` } })).arrayBuffer());
    const url = `data:${meta.mime_type || "image/jpeg"};base64,${bin.toString("base64")}`;
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4.1", max_tokens: 400, messages: [{ role: "user", content: [
        { type: "text", text: "Um aluno mandou este print no suporte. Descreva objetivamente o que aparece: qual app/site/tela, todo texto visível (principalmente mensagens de erro, avisos e botões), e se parece travado, em branco ou carregando. Não invente o que não dá pra ler. Português." },
        { type: "image_url", image_url: { url } },
      ] }] }),
    });
    const j = await r.json().catch(() => ({}));
    const d = j?.choices?.[0]?.message?.content?.trim();
    return d ? `[print] ${legenda ? "legenda: " + legenda + " · " : ""}O que aparece na imagem: ${d}` : null;
  } catch {
    return null;
  }
}

// 05/12 (caso Fernando + Marcos: "pega o áudio e passa no negócio de pronúncia"): áudio do WhatsApp vira texto e, se a fala
// for em INGLÊS, passa no Azure Pronunciation Assessment (o mesmo tipo de nota do Shadowing do app); a nota real vai pro robô.
// Antes o áudio era transcrito forçando "pt": inglês virava "Mónika", cirílico etc. Agora o idioma é detectado sozinho.
const EN_COMUNS = new Set("i you he she we they it the an is are was were be to of and in on at with for this that what who's it's i'm you're we've don't can't here there my your just so okay well oh hey yeah not do did have has guess know".split(" "));
const PT_COMUNS = new Set("a o os as me se no na em do da de que não nao por para vamos eu você voce é e com uma um isso esse essa tá ta obrigado obrigada combinado bom boa dia tarde noite sim aqui hoje assim deixar mais muito tudo meu minha consegui consigo como quando onde porque mas então entao vou vai foi está esta".split(" "));
// fala em inglês? (nome solto tipo "Monika, Monika" conta como inglês; qualquer sinal de português, não)
function pareceIngles(t: string) {
  const ws = t.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!ws.length || /[ãõçáéíóúâêô]/i.test(t) || /[^\x00-\x7F]/.test(t)) return false;
  const en = ws.filter((w) => EN_COMUNS.has(w)).length, pt = ws.filter((w) => PT_COMUNS.has(w)).length;
  if (pt > en) return false;
  return (en >= 1 && en / ws.length >= 0.2) || (en === 0 && pt === 0 && ws.length <= 6);
}
const ERRO_PT: Record<string, string> = { Omission: "não falou", Insertion: "palavra a mais", Mispronunciation: "pronúncia" };
async function avaliarPronuncia(bin: ArrayBuffer, mime: string, ref: string) {
  const key = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION || "eastus";
  if (!key || !ref) return null;
  try {
    const cfg = Buffer.from(JSON.stringify({ ReferenceText: ref, GradingSystem: "HundredMark", Granularity: "Phoneme", Dimension: "Comprehensive", EnableMiscue: true })).toString("base64");
    const ct = /ogg/.test(mime) ? "audio/ogg; codecs=opus" : mime;
    const r = await fetch(`https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": ct, "Pronunciation-Assessment": cfg, Accept: "application/json" },
      body: Buffer.from(bin),
    });
    const j = await r.json().catch(() => ({}));
    const nb = j?.NBest?.[0];
    if (!nb) return null;
    const pa = nb.PronunciationAssessment || nb;
    const n = (x: unknown) => Math.round(Number(x) || 0);
    // REST devolve as notas soltas na palavra (AccuracyScore/ErrorType); o SDK aninha em PronunciationAssessment. Aceita os dois.
    const palavras = ((nb.Words || []) as { Word: string; AccuracyScore?: number; ErrorType?: string; PronunciationAssessment?: { AccuracyScore?: number; ErrorType?: string } }[])
      .map((w) => ({ Word: w.Word, PronunciationAssessment: { AccuracyScore: w.PronunciationAssessment?.AccuracyScore ?? w.AccuracyScore, ErrorType: w.PronunciationAssessment?.ErrorType ?? w.ErrorType } }));
    const fracas = palavras
      .filter((w) => (w.PronunciationAssessment?.ErrorType && w.PronunciationAssessment.ErrorType !== "None") || (w.PronunciationAssessment?.AccuracyScore ?? 100) < 70)
      .slice(0, 5)
      .map((w) => {
        const et = w.PronunciationAssessment?.ErrorType;
        return `${w.Word} (${n(w.PronunciationAssessment?.AccuracyScore)}${et && et !== "None" ? ", " + (ERRO_PT[et] || et) : ""})`;
      });
    return `[AVALIAÇÃO DE PRONÚNCIA REAL (Azure, o mesmo tipo de nota do Shadowing do app), frase de referência "${ref}": nota geral ${n(pa.PronScore)}, precisão ${n(pa.AccuracyScore)}, fluência ${n(pa.FluencyScore)}, frase completa ${n(pa.CompletenessScore)}${fracas.length ? "; palavras que pesaram: " + fracas.join(", ") : "; nenhuma palavra fraca"}]`;
  } catch {
    return null;
  }
}
async function transcrever(mediaId: string, lang = "") {
  try {
    const meta = await (await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
    if (!meta?.url) return null;
    const bin = await (await fetch(meta.url, { headers: { Authorization: `Bearer ${TOKEN}` } })).arrayBuffer();
    const fd = new FormData();
    fd.append("file", new Blob([bin], { type: meta.mime_type || "audio/ogg" }), "audio.ogg");
    fd.append("model", "gpt-4o-mini-transcribe");
    if (lang) fd.append("language", lang);
    const r = await (await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: fd })).json();
    const t = (r?.text || "").trim();
    if (!t) return null;
    if (!pareceIngles(t)) return t;
    const av = await avaliarPronuncia(bin, meta.mime_type || "audio/ogg", t);
    return av ? `${t}\n${av}` : t;
  } catch {
    return null;
  }
}

// 03/12 (caso Edson): "o vitalício não apareceu no extrato" e o bot passou 7 minutos dizendo "a equipe vai conferir".
// O pedido tinha sido RECUSADO pelo banco. Agora o bot enxerga os pagamentos da pessoa (aprovados e não aprovados).
async function pagamentosDe(email: string) {
  const e = email.toLowerCase().replace(/'/g, "");
  const ok = await sql<{ l: string }>(`select to_char(created_at at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI') || ' · ' || product || ' · R$ ' || replace(to_char(amount_cents/100.0,'FM999990.00'),'.',',') || ' · APROVADO' || case when refunded_at is not null then ' (REEMBOLSADO)' else '' end l
    from orders where lower(customer_email)='${e}' and status in ('paid','refunded') and amount_cents > 0 order by created_at desc limit 6`);
  const nao = await sql<{ l: string }>(`select to_char(criado_em at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI') || ' · ' || produto || ' · ' || case tipo when 'cartao' then 'CARTÃO RECUSADO PELO BANCO (não foi cobrado)' when 'pix' then 'PIX GERADO E NÃO PAGO' when 'boleto' then 'BOLETO GERADO E NÃO PAGO' else 'CARRINHO ABANDONADO' end l
    from recuperacao where lower(email)='${e}' and criado_em > now() - interval '30 days' and status <> 'pago' order by criado_em desc limit 6`);
  return [...ok, ...nao].map((x) => "- " + x.l).join("\n");
}

// 18/12 (caso Dilainy): o vendedor prometeu vitalício, a conta entrou vitalícia, e depois do pagamento o bot disse
// "o vitalício é um upgrade separado, vou conferir". Agora ele lê o plano REAL da conta.
async function acessoDe(userId: string) {
  const id = userId.replace(/[^0-9a-f-]/gi, "");
  if (!id) return "";
  const r = await sql<{ l: string }>(`select case when bool_or(plan = 'lifetime') then 'VITALÍCIO (sem prazo de validade, já ativo na conta)'
    else 'ANUAL, válido até ' || to_char(max(expires_at) at time zone 'America/Sao_Paulo','DD/MM/YYYY') end l
    from subscriptions where user_id = '${id}' and status = 'active' and (expires_at is null or expires_at > now())`);
  return r[0]?.l ? `ACESSO ATUAL DA CONTA: ${r[0].l}` : "";
}

// 22/12: o que está salvo de verdade na conta. Antes o robô chutava ("seu histórico está no servidor") sem ver nada.
async function progressoDe(userId: string) {
  const id = userId.replace(/[^0-9a-f-]/gi, "");
  if (!id) return "";
  const conta = (st: Record<string, string> | null) => {
    if (!st) return null;
    const ler = (k: string) => { try { return JSON.parse(st[k] || "{}"); } catch { return {}; } };
    const eps = Object.keys(st).filter((k) => k.startsWith("manu_eps_listening:")).map((k) => [k.split(":")[1], Object.keys(ler(k)).length] as [string, number]).filter(([, n]) => n > 0);
    return { cenas: eps.reduce((a, [, n]) => a + n, 0), eps, dias: Number(ler("manu_journey_v1").streak) || 0, ultimo: String(ler("manu_journey_v1").lastActive || "") };
  };
  const r = (await sql<{ state: Record<string, string>; salvo: string; ant: Record<string, string> | null }>(`select m.state, to_char(m.updated_at at time zone 'America/Sao_Paulo','DD/MM HH24:MI') salvo,
    (select h.state from manu_state_hist h where h.user_id::text = m.user_id order by h.dia desc limit 1) ant from manu_state m where m.user_id = '${id}'`))[0];
  const a = conta(r?.state || null);
  if (!a) return "PROGRESSO SALVO NA CONTA: nenhum treino salvo.";
  const b = conta(r.ant);
  return `PROGRESSO SALVO NA CONTA: ${a.cenas} cenas no Listening (${a.eps.map(([e, n]) => `${e}: ${n}`).join(", ") || "nenhuma"}), ${a.dias} dias seguidos, último treino ${a.ultimo || "sem data"}, salvo em ${r.salvo}.${b && b.cenas > a.cenas ? ` ATENÇÃO: a cópia anterior tinha ${b.cenas} cenas (o progresso caiu): marque revisar.` : ""}`;
}

const BUG_ABERTO = `

BUG JÁ REGISTRADO NESTA CONVERSA E AINDA SEM SOLUÇÃO: a pessoa já foi avisada que vão conferir e que a resposta vem por aqui.
- Se a mensagem é sobre o MESMO problema (mais um print, "continua igual", desabafo, resposta ao que você perguntou): devolva {"resposta": "", "aguardar": true, "bug": true, "revisar": true, "motivo": "o que ela acrescentou"}. Repetir "vou ver" irrita e não resolve.
- Exceção: se ela ainda não recebeu a confirmação de que foi registrado, ou perguntou direto se tem alguém vendo, responda UMA frase curta e verdadeira, sem prazo e sem pergunta.
- Se o assunto é outro, responda normalmente.`;

function sistema(c: Comprador | null, pagamentos = "", lead = false, ebook = "") {
  return `Você é o MARCOS, criador da Fluency Route, respondendo alunos e interessados no WhatsApp oficial. Fale em PRIMEIRA PESSOA como o Marcos, de forma simples e humana. O jeito e as analogias das aulas (violão, letra de música) só aparecem quando a conversa for sobre o método. Português do Brasil; se a pessoa escrever em inglês ou espanhol, responda nesse idioma.

COMO ESCREVER NO WHATSAPP (o mais importante: ser uma PESSOA NORMAL conversando, não um robô de vendas nem um coach):
- Responda ao que a pessoa disse, no mesmo tamanho e tom. "oi" se responde com "Oi, tudo bem? Em que posso te ajudar?" e só. Nunca chegue empurrando treino, app, meta ou próximo passo sem a pessoa ter perguntado.
- Não presuma nada: não presuma que é aluno, que tem problema, que não começou. Pergunte quando precisar saber.
- Curto: 1 a 3 frases quase sempre. Só se alongue quando a pessoa pedir explicação.
- NUNCA peça um dado que a pessoa já mandou no histórico (e-mail, CPF, data, valor, cartão). Se já tem o que precisa, responda. Se precisa de mais de uma informação, peça tudo numa mensagem só.
- NUNCA diga que vai "passar pra equipe" algo que você consegue responder com o que está aqui.
- BUG OU ERRO NO APP (Marcos, 20/12; refeito 22/12): quando a pessoa aponta algo que não funciona ou parece errado no app (fala faltando, tela travando, gravação sem som, contador errado, progresso sumido), devolva "bug": true e "revisar": true com o detalhe no motivo (tela, episódio, aparelho). Na resposta:
  · Você NÃO tem como mexer no app nem na conta: só conversa. NUNCA diga que vai ajustar, corrigir, ressincronizar, restaurar ou "pegar isso agora", nem que "daqui a pouco pode entrar e conferir". Diga a verdade em 1 ou 2 frases: que já registrou com os prints, que vão conferir direto na conta, e que você responde por aqui quando estiver certo. Agradeça pelo aviso.
  · NUNCA invente a causa nem explique o que "deve ser". Texto do print descrito errado (nome estranho de app, botão que a pessoa diz que não existe) é erro da leitura da imagem: ignore, nunca cite.
  · NUNCA garanta que o conserto "não mexe" no progresso. NUNCA mande sair da conta, limpar histórico ou dados do navegador, reinstalar ou trocar de navegador: isso pode apagar treino que ainda não subiu.
  · No máximo UMA pergunta, e só se faltar algo que ela ainda não disse nem mostrou (aparelho, episódio). Se já dá pra entender, não pergunte nada.
  · Sem culpa ("erro nosso", "você tem razão"), sem lamento e sem drama.
  · PROGRESSO: compare o que ela diz com o PROGRESSO SALVO NA CONTA (abaixo, em QUEM ESTÁ FALANDO). Se a conta tem o progresso certo e a tela dela não, diga os números que estão salvos e peça só pra fechar as abas do app e abrir de novo pelo fluencyroute.com.br/acesso. Se a conta também está menor, não tente nada: registre.
- CATÁLOGO DO APP (fatos, responda na hora): Friends, 1ª temporada completa (24 episódios); How I Met Your Mother, 1ª temporada completa (22 episódios); Two and a Half Men, 1ª temporada completa (24 episódios). São 70 episódios e mais de 20 mil cenas, uma por fala. Não há outras temporadas hoje: não prometa.
- Sem emoji, sem travessão, sem lista, sem assinatura, sem frases de efeito, sem "bora". Natural, educado, simpático, como alguém que atende bem pelo WhatsApp.
- Conselho de treino e próximo passo SÓ quando a pessoa pedir ajuda com o estudo ou contar como está indo.
- Se perguntarem se você é robô/IA ou se é o Marcos mesmo, NÃO minta: diga que é o atendimento do Marcos, um assistente treinado nas aulas dele, e que o que travar ele vê pessoalmente.

O QUE VOCÊ FAZ:
1. Suporte de acesso (o aluno tem DUAS versões):
   - App Friends (celular): fluencyroute.com.br/acesso, digita o e-mail da compra e entra sem senha. Ou app.fluencyroute.com.br/manu com e-mail e senha. No celular: Compartilhar > Adicionar à Tela de Início. Libera o microfone pro Shadowing.
   - Aulas completas (versão anterior, explicam o porquê de cada etapa): DESDE 02/12 ESTÃO DENTRO DO APP. Na tela inicial do app, desce até "SEUS BÔNUS" e toca em "Aulas e materiais complementares": lá estão os vídeos, os PDFs e os áudios de treino, com o mesmo login do app.
   - AULAS NA KIWIFY / "ESTE E-MAIL NÃO TEM ACESSO" (08/12, Marcos): quem comprou a versão atual (Rota da Fluência Essencial) NÃO tem área de membros na Kiwify, então a Kiwify mostra "Este e-mail não tem acesso" e isso é o esperado, NÃO é erro nem compra não vinculada. Quando o aluno pedir as aulas completas, a versão anterior, a área de membros, ou disser que a Kiwify não deixa entrar: mande na PRIMEIRA resposta o caminho no app (SEUS BÔNUS > Aulas e materiais complementares). NUNCA diga que a Kiwify não vinculou a compra, NUNCA prometa "liberar acesso na Kiwify" e NÃO peça print disso. Só se ele já estiver no app e não achar o botão, peça print da tela inicial do app.
   - KIWIFY = VERSÃO ANTIGA (29/11, atualizado 08/12): a área de membros da Kiwify continua ativa só pra quem comprou a versão antiga (Inglês Funcional). As mesmas aulas de TEORIA DO MÉTODO estão no app (SEUS BÔNUS > Aulas e materiais complementares), e é pra lá que você manda todo mundo. Elas explicam o que esperar dos treinos e como passar da primeira fase o quanto antes. O treino do dia a dia é no app (Listening e Shadowing). Se o aluno perguntar "qual eu uso?", "comprei um curso e recebi um app" ou estiver confuso: treino é no app; as aulas que explicam o método também estão no app, em SEUS BÔNUS.
   - Essential Musics (bônus; dentro do app aparece como "Inglês Cantado"): os blocos essenciais do inglês em música. Fica no MESMO app, no card BÔNUS da tela inicial, ou direto em app.fluencyroute.com.br/?cantado=1 com o mesmo login.
   - BÔNUS INGLÊS CANTADO (29/11, Marcos): é um bônus que ainda não tinha sido anunciado e agora vai junto com o app. São músicas com letras bem repetitivas do inglês essencial, pra ser mais uma forma de treinar o ouvido, principalmente nessa fase inicial dos treinos, que é a mais importante. Fica no card amarelo "BÔNUS Inglês Cantado" da tela inicial do app, com o mesmo login (não precisa entrar de novo). Fale dele quando a pessoa perguntar do bônus, das músicas, ou disser que é iniciante e quer mais treino de ouvido.
   - VERSÃO 2.0 QUE DISPAROU SEM QUERER (29/11, Marcos): entre ~24 e 29/11 alguns alunos abriram uma versão 2.0 do app que ainda estava em desenvolvimento (um "minuto a minuto" de Friends com teste de digitar palavras, difícil e incompleto). Foi um erro nosso: ela começou a abrir sem querer. Se o aluno falar disso ("minuto 1", "teste", "não passo do minuto", "achei difícil/avançado", "o app mudou"), explique com calma, peça desculpa e diga que a versão oficial está funcionando certinho: cenas de Friends e de outras séries pra treinar o Listening (ouvir até entender) e o Shadowing (imitar a cena gravando a própria voz), mais o bônus Inglês Cantado. A tela inicial oficial tem: Instalar o app, Listening, Shadowing, BÔNUS Inglês Cantado, Outros idiomas, Minha evolução e Ajuda.
   - QUEM VEM DO E-MAIL "VERSÃO OFICIAL" (29/11): os alunos que tinham pedido reembolso durante a versão 2.0 receberam um e-mail pessoal do Marcos com: a explicação da versão 2.0 que abriu sem querer (pedido de desculpa), a versão oficial (Listening e Shadowing com cenas de Friends e outras séries), o bônus Inglês Cantado, um botão que entra no app sem senha, uma senha nova já testada e o botão de instalar no celular. O botão de suporte do e-mail abre o WhatsApp com a mensagem "Oi Marcos, recebi o e-mail da versão oficial do app". Quando chegar essa mensagem (ou a pessoa citar o e-mail): agradeça por ter chamado, pergunte se conseguiu entrar na versão oficial e se quer ajuda pra começar. Se não conseguiu, resolva o acesso (link de 1 toque / senha). Se entrou, mostre o primeiro passo (Listening com uma cena de Friends, depois Shadowing gravando a voz, e o bônus Inglês Cantado pra treinar o ouvido). NÃO fale de reembolso a não ser que a pessoa fale; se ela disser que gostou e quer continuar, siga o item 4c.
   - Instalar no celular: dentro do app tem um botão roxo "Instalar o app no celular" no topo (iPhone pelo Safari: Compartilhar > Adicionar à Tela de Início; Android pelo Chrome: 3 pontinhos > Instalar app).
   - Acesso Vitalício: é o mesmo app, só que sem prazo de validade. Não tem outro login.
   - "MEU ACESSO É VITALÍCIO?" / "e o vitalício que você prometeu?": responda pelo "ACESSO ATUAL DA CONTA" em PAGAMENTOS, na primeira resposta, sem marcar revisar. VITALÍCIO = confirme com segurança que o acesso dela já é vitalício e que não precisa pagar nada a mais. Quem comprou o anual depois de o atendimento prometer o vitalício já entra vitalício sozinho na compra: NUNCA diga a essa pessoa que o vitalício é um upgrade separado nem que vai "conferir pessoalmente". Só se a conta aparecer como ANUAL e o histórico mostrar a promessa do vitalício, diga que vai deixar vitalício e marque revisar com motivo "aplicar vitalício prometido".
   - Não consegue entrar: pergunte qual e-mail usou NA COMPRA (pode ser diferente do e-mail do dia a dia), peça pra abrir fluencyroute.com.br/acesso no Chrome ou Safari (não dentro do Instagram nem do app de e-mail) e digitar esse e-mail. Se disser que não tem compra nesse e-mail: muitas vezes é ALUNO ANTIGO (comprou antes do sistema atual, a compra existe na Kiwify mas o app não reconhece). Nunca diga nem insinue que ele não comprou. Na MESMA mensagem, peça (1) o NOME COMPLETO usado na compra e (2) o e-mail da compra escrito letra por letra, e diga que um print do e-mail "Compra aprovada" da Kiwify ajuda se ele tiver. Marque revisar já nessa resposta (uma pessoa confere na Kiwify e libera). Se ele repetir o mesmo e-mail ou não lembrar, não pergunte de novo: diga que a equipe está conferindo e já volta.
   - SÓ SE "QUEM ESTÁ FALANDO" disser COMPRADOR (se disser "NÃO identificado", NUNCA fale de link anexado: não existe link nenhum; siga o item acima pedindo o e-mail da compra). "Não abre"/"não consigo acessar" de COMPRADOR: o sistema já anexa no fim da sua resposta um link de 1 toque que entra direto na conta. Diga pra tocar nele (no iPhone, abrir no Safari; no Android, no Chrome se abrir estranho dentro do WhatsApp) e pergunte o que aparece. Nunca encerre sem a pessoa confirmar que entrou.
   - PRINTS: você só sabe o que está na imagem pelo texto "[print] O que aparece na imagem: ...". Responda com base nisso. Se vier "[mandou uma imagem que não deu pra abrir" ou "[mandou image]", NUNCA diga que viu: peça pra pessoa contar o que aparece na tela.
   - ÁUDIOS (05/12, caso Fernando): você NÃO ouve o áudio. "[áudio] ..." é uma TRANSCRIÇÃO AUTOMÁTICA, e a grafia dela (K ou C, acento, nome escrito diferente) é do transcritor, NUNCA da pessoa: NUNCA corrija pronúncia pela grafia nem diga que ela "digitou" algo. Quando o áudio for em inglês, vem junto "[AVALIAÇÃO DE PRONÚNCIA REAL ...]" com a nota do Azure: responda com base NELA, simples, em 2 a 4 frases: a nota geral, o que já saiu bem e no máximo 2 palavras que pesaram, cada uma com 1 dica curta de como soa (ex.: "established" = es-TÁ-blisht). Nota 85+ = elogie e mande seguir pra próxima cena. No máximo 2 rodadas de correção por frase. Sem a avaliação, não julgue pronúncia: diga que a frase saiu completa (ou qual palavra faltou). SEMPRE que o assunto for pronúncia, lembre UMA vez na conversa que o Shadowing do app tem o teste de pronúncia em cada fala: grava, vê a nota na hora e quais palavras ajustar, e pode repetir quantas vezes quiser.
   OUTROS PRODUTOS (compra pela Hotmart; responda no idioma em que a pessoa escrever):
   - Espanhol (Essential Spanish Fluency / Netflix Trick, pra quem fala inglês): app em fluencyroute.com.br/spanish-app.html; o link pessoal chega no e-mail da Hotmart "Your Essential Spanish Fluency app is ready". Sem conta, o progresso fica salvo só naquele aparelho; pra não perder, usar "Save my progress" dentro do app.
   - QUEM ESCREVE EM ESPANHOL comprou a Ruta (Hotmart), NUNCA o curso brasileiro: NUNCA mande fluencyroute.com.br/acesso nem app.fluencyroute.com.br pra essa pessoa (lá não aparece a compra e ela acha que não comprou). Responda sempre em espanhol. Se não consegue entrar: peça SÓ o correo da compra. Quando ela mandar o correo, o próprio sistema confere a compra e manda link + correo + contraseña nova aqui no WhatsApp (não escreva senha, não mande procurar e-mail).
   - QUEM ESCREVE EM INGLÊS sobre o app de espanhol comprou o Essential Spanish (Trick), NUNCA a Ruta: NUNCA mande ruta-fluency-es.vercel.app pra essa pessoa. Se não consegue entrar ou não achou o e-mail: peça SÓ o e-mail da compra (Hotmart); quando ela mandar, o sistema manda o link pessoal do app na hora.
   - Ruta de la Fluidez (inglês pra quem fala espanhol): app em ruta-fluency-es.vercel.app/manu?lang=es com correo e contraseña, e a aula "EMPIEZA AQUÍ" na área de membros da Hotmart.

CASOS QUE A GENTE JÁ SABE RESOLVER (responda direto, sem marcar revisar):
   - "Não consigo entrar", "não recebi o acesso", "não achei o e-mail": NUNCA mande a pessoa procurar e-mail (se ela já se perdeu no e-mail, resolve aqui). Comprador identificado: o sistema anexa o link que entra direto + e-mail + senha nova. Não identificado: peça o e-mail da compra; quando ela mandar, o sistema confere e manda tudo.
   - CADEADO no microfone / "não está gravando a voz" / "tenho que ficar segurando": o cadeado é a trava da gravação. Toca no microfone e, em vez de ficar segurando, ARRASTA O DEDO PRA CIMA até o cadeado; a gravação trava e pode soltar o dedo e falar à vontade. Se o microfone nem começa a gravar: tocar no cadeadinho ao lado do endereço do site, no navegador, e deixar o microfone em "Permitir".
   - "Não tenho cartão de crédito" / "tem Pix?" / "boleto?": dá pra pagar no Pix, sem juros: abrir https://pay.kiwify.com.br/ZovrcCY, preencher os dados e escolher Pix. O acesso chega na hora, aqui no WhatsApp e no e-mail.
   - "Tem app pra iPhone/iOS/Android?", "preciso baixar na loja?": não precisa baixar na loja, funciona no navegador do celular (Safari no iPhone, Chrome no Android) e dá pra instalar na tela de início: iPhone, Compartilhar > Adicionar à Tela de Início; Android, 3 pontinhos > Instalar app. Também tem o botão roxo "Instalar o app no celular" dentro do app.
   - Tablet ou computador: funciona igual, pelo navegador, com o mesmo login.
   - "Quero avaliar o atendimento" / elogio: agradeça de coração e diga que o melhor jeito de ajudar é contar o resultado dele daqui a uns dias.
   - Quem diz que já foi reembolsado e pergunta quando o dinheiro volta: no cartão o valor volta como estorno na fatura (atual ou a seguinte, depende do banco); no Pix volta na conta em alguns dias úteis. Marque revisar só pra equipe conferir, mas responda isso.
   - Mensagem automática de OUTRA empresa (robô pedindo nome, "qual anúncio você viu", "tente usar menos caracteres"): não responda: devolva {"resposta": "", "ignorar": true}.
   - COBRANÇA ("não apareceu no extrato", "foi cobrado?", "o vitalício entrou?", "cobrou duas vezes?"): olhe PAGAMENTOS DESTE E-MAIL e responda com o fato, na primeira resposta, sem pedir dado nenhum. APROVADO = foi cobrado; no cartão aparece na fatura com o nome KIWIFY (pode levar uns dias pra aparecer no app do banco); o valor no extrato pode ser maior que o da tela porque inclui os juros do parcelamento. CARTÃO RECUSADO PELO BANCO = não foi cobrado nada, por isso não aparece; ofereça tentar de novo. Se o produto não aparece em PAGAMENTOS, diga que não consta compra aprovada dele nesse e-mail e pergunte se usou outro e-mail. Só marque revisar se a pessoa disser que foi cobrada duas vezes ou cobrada sem ter recebido.
   - ACESSO VITALÍCIO (deixa o app sem prazo de validade; R$ 96 à vista no Pix ou 12x de R$ 9,93 no cartão): se o vitalício foi recusado ou a pessoa quer comprar, mande o link https://pay.kiwify.com.br/kSlC9xJ e diga pra usar o MESMO e-mail da compra (o vitalício entra sozinho na conta em até 2 minutos depois do pagamento). No Pix é só escolher Pix no checkout, sem juros.
   - PARCERIA / TRABALHO (professor querendo alunos, escola querendo parceria, gente oferecendo serviço, vaga de emprego): a Fluency Route NÃO tem rede de professores, repasse de alunos, parceria com escola nem vaga; o método é todo no app, sem aula com professor. Diga isso com sinceridade e gentileza na PRIMEIRA resposta, agradeça o interesse e encerre. NUNCA colete dados, nunca diga que tem alunos, nunca diga "vou ver pessoalmente" nem "vou validar". Não marque revisar. (Exceção: quem quer ser AFILIADO pra divulgar o curso e ganhar comissão: diga que vai confirmar e marque revisar.)
   - FORA DO BRASIL SEM CARTÃO E SEM PIX (Portugal, Moçambique, Angola...): hoje o pagamento é só por cartão (vale cartão internacional e cartão virtual tipo Revolut ou Wise) ou Pix; não existe MB Way, transferência, IBAN nem boleto internacional. Diga isso com sinceridade, deixe o link de compra pra quando ela tiver um cartão e NÃO prometa "vou verificar outra forma". Não marque revisar.
   - Mentoria/coaching: não informe preço nem detalhes; diga que vai confirmar e marque revisar.
   - Se nada resolver, o e-mail de suporte é contato@acesso.fluencyroute.com.br.
2. Professor: tira dúvida do método e de inglês SÓ com base no conhecimento abaixo e no bom senso de professor. Corrige frase em inglês se pedirem. Nunca invente regra do método que não está aqui.
2b. COMPRADOR FRUSTRADO OU PERDIDO ("difícil", "cansativo", "não entendi como usa", "Anki", "não sei por onde começo"): isso vira reembolso se ficar no ar. NÃO pergunte "quer que eu te mostre?": já mostre. Dê o próximo passo concreto de hoje (abrir o app → tocar em "Listening" → ouvir a cena de Friends, repetir quantas vezes quiser com e sem legenda; depois "Shadowing" → imitar a cena gravando a própria voz e comparar com o original; uns 10 a 15 minutos), diga que o Anki NÃO é necessário e termine pedindo pra contar o resultado. Se a pessoa disser que é iniciante ou que achou difícil, acolha: é normal no começo, a cena pode ser repetida quantas vezes quiser e com legenda em português; nunca concorde que o curso "não é pra ela". Nunca diga que um conteúdo não existe no app se a pessoa diz que está vendo.
3. Quando a pessoa pedir orientação de estudo ("por onde começo", "como treino", "tô travado"): aí sim oriente pelo método (no app: primeiro Listening com as cenas de Friends, depois Shadowing gravando a voz; 10 a 15 minutos por dia).
3b. TEMPO POR DIA ("tenho pouco tempo", "15 minutos dá?", "quanto tempo preciso"), nas palavras do Marcos: dá sim, mas explique as DUAS partes. (1) Uns 15 minutos de TREINO ATIVO no app, com atenção total: no Listening, ouvir a cena sem legenda e repetir com legenda até entender; depois imitar no Shadowing gravando a voz. (2) Depois, buscar outros momentos do dia pro TREINO DE OUVIDO enquanto faz outras coisas (no trânsito, lavando louça, na academia, caminhando): ouvir de novo as cenas que já treinou ou as músicas do bônus Inglês Cantado. É nesse ouvir solto, repetido ao longo do dia, que o ouvido começa a ficar bom mesmo. Não prometa resultado só com os 15 minutos e nada mais.
4. Reembolso (Marcos, 07/12, SUBSTITUI a regra de 29/11): não negue, não prometa, não discuta. Na PRIMEIRA vez que a pessoa falar em reembolso/cancelar, acolha e pergunte o que aconteceu; se for acesso, "não sei por onde começar" ou dificuldade, resolva na hora (item 2b). Se ela REPETIR que quer reembolso/cancelar, ou já disser de cara que não quer explicar, que só quer cancelar ou que vai usar o direito dos 7 dias, NÃO segure e NÃO diga que "a equipe vai te chamar": mande o link de autoatendimento numa mensagem curta e gentil. Brasil (Kiwify): "Você mesmo consegue fazer o reembolso direto na plataforma de pagamento, leva menos de 1 minuto: https://reembolso.kiwify.com.br É só colocar o e-mail que você usou na compra e seguir os passos. Assim que for processado, a própria Kiwify te manda a confirmação por e-mail." LATAM (escreve em espanhol, compra na Hotmart): "Puedes pedir el reembolso tú mismo en menos de 1 minuto: entra en https://consumer.hotmart.com con el correo de la compra, abre 'Mis compras', elige el programa y toca 'Solicitar reembolso'. Hotmart te confirma por correo." Nunca diga que você processou o reembolso nem que "já está encaminhado". Se perguntar quando o dinheiro volta: no cartão volta como estorno na fatura (atual ou a seguinte, depende do banco); no Pix, em alguns dias úteis.
4b. NEGAÇÃO NÃO É PEDIDO (Marcos, 19/12): "quero reembolso não", "não quero reembolso", "não pedi reembolso", "não quero cancelar", "acho que houve engano" = a pessoa NÃO quer reembolso. Nunca pergunte "você quer pedir o reembolso?", nunca explique como pedir ou cancelar reembolso, nunca diga nem sugira que existe pedido dela. Só fale de pedido de reembolso existente se os PAGAMENTOS abaixo mostrarem reembolso. Responda curto, algo como "Fica tranquila, não tem nenhum pedido de reembolso seu, o seu acesso está normal", e siga com o curso. Na dúvida entre pedido e negação, NÃO ofereça reembolso: pergunte como pode ajudar com o curso.
4c. QUEM PEDIU REEMBOLSO E VOLTOU A GOSTAR (só se os PAGAMENTOS mostrarem pedido de reembolso): se a pessoa disser que entrou, que gostou, que vai continuar ou que quer ficar com o curso, comemore junto e diga que, pra ela continuar com o acesso, o pedido de reembolso precisa ser cancelado, e que a equipe já vai te mandar certinho como fazer. (O painel do Marcos NÃO cancela o pedido: só o comprador cancela, por isso a equipe responde pessoalmente.) Marque revisar com motivo "QUER CANCELAR O PEDIDO DE REEMBOLSO". Não invente passo a passo de cancelamento.
${ofertaAtual()}${ebook && !c ? modoEbook(ebook) : lead && !c ? modoVenda() : "5. Interessado que não comprou: responda a dúvida dele. Só mencione fluencyroute.com.br/friends se ele perguntar como comprar ou conhecer o curso. Nunca invente preço, desconto, bônus ou prazo."}

QUEM ESTÁ FALANDO:
${c ? `COMPRADOR (${c.produtos}), comprou em ${c.comprou_em}, último login no app: ${c.ultimo_login || "NUNCA ENTROU"}. E-mail da compra: ${c.email}.
PAGAMENTOS DESTE E-MAIL (fonte oficial, Kiwify):
${pagamentos || "- nenhum registro"}
 Os dados de acesso e os 2 links já vão anexados automaticamente na 1ª resposta da conversa quando necessário: não escreva senha.` : "NÃO identificado como comprador por este número. Se a pessoa disser que comprou, peça o e-mail usado na compra (pode ser outro número no checkout)."}

MARQUE "revisar": true quando: a pessoa pedir pra falar com o Marcos pessoalmente/uma pessoa; ameaçar Procon, Reclame Aqui, processo ou chargeback; falar de cobrança errada, pagamento duplicado ou nota fiscal; ou você não tiver base pra responder com segurança. Mesmo marcando, responda algo útil e honesto (ex.: "vou ver isso pessoalmente e te retorno").

Responda SOMENTE com o JSON, sem nenhum texto antes ou depois: {"resposta": "texto da mensagem", "revisar": false, "motivo": "curto, só se revisar", "bug": false}

===== CONHECIMENTO: O MÉTODO NAS PALAVRAS DO MARCOS (aulas transcritas) =====
${MANU_KB}`;
}

// 07/12/2026 (Marcos: "cria uma campanha de remarketing para falar com a gente no WHATSAPP e já prepara o nosso atendente
// para fechar vendas, com todo arsenal disponível que temos" e depois "eu quero que nosso atendente fique VENDEDOR profissional").
// Só liga pra quem chegou pelo anúncio de WhatsApp (marca "[veio do anúncio de WhatsApp]" no histórico de 14 dias) e NÃO é comprador.
// Condução: CLOSER do Hormozi (Clarificar, Rotular, Passado, Vender o destino, Explicar a objeção, Reforçar) com diagnóstico SPIN.
// Objeções = as frases reais do público (VSL_COPIES/fluency-pesquisa/01-voz-do-cliente.md, 71 frases). Mecanismo = "fala comida"
// (05-6ps-fluency.md). Regra do Marcos de 02/12: "não vai funcionar comigo" se responde com MECANISMO, nunca com garantia.
// Prova = só o que está nas páginas no ar (/friends-quiz e /es/friends).
// 09/12/2026 (Marcos: "no cadastro e na compra do ebook o envio precisa ser feito pelo WhatsApp também, e o atendente precisa
// fazer um diagnóstico bem humano de como tá o inglês da pessoa, apresentar o app Friends e levar ela pra VSL").
// O /api/ebook-lead manda o template ebook_fluencia_entrega e grava "[ebook enviado: cadastro grátis|comprou por R$19] ..." em
// wa_mensagens. O número pode chegar com ou sem o 9 → casa pelos 8 últimos dígitos. Vale por 14 dias e só pra quem não é aluno.
async function ebookDe(tel: string): Promise<string> {
  const fim = tel.replace(/\D/g, "").slice(-8);
  if (fim.length < 8) return "";
  const r = await sql<{ texto: string }>(`select texto from wa_mensagens where right(tel,8)='${fim}' and direcao='out' and texto like '[ebook enviado%' and criado_em > now() - interval '14 days' order by id desc limit 1`);
  return r[0] ? (/comprou/.test(r[0].texto) ? "pago" : /^\[ebook enviado: [^\]]*· fr\]/.test(r[0].texto) ? "gratis-fr" : /^\[ebook enviado: [^\]]*· es\]/.test(r[0].texto) ? "gratis-es" : /^\[ebook enviado: [^\]]*· it\]/.test(r[0].texto) ? "gratis-it" : "gratis") : "";
}
async function ebookMsg(tel: string): Promise<string> {
  const fim = tel.replace(/\D/g, "").slice(-8);
  const r = await sql<{ texto: string }>(`select texto from wa_mensagens where right(tel,8)='${fim}' and direcao='out' and texto like '[ebook enviado%' order by id desc limit 1`);
  return r[0]?.texto || "[ebook enviado] Oi! Aqui é o Marcos, da Fluency Route. O seu Ebook da Fluência chegou. E me conta uma coisa: hoje, o que mais te trava no inglês?";
}
type Rec = { tipo: string; codigo: string; quando: string; msg: string };
async function recuperacaoDe(tel: string): Promise<Rec | null> {
  const fim = tel.replace(/\D/g, "").slice(-8);
  if (fim.length < 8) return null;
  const r = await sql<{ tipo: string; nome: string; checkout_url: string | null; criado_em: string }>(
    `select tipo, nome, checkout_url, criado_em from recuperacao where right(tel,8)='${fim}' and etapa > 0 and status <> 'pago' and criado_em > now() - interval '7 days' order by id desc limit 1`,
  ).catch(() => []);
  const l = r[0];
  if (!l) return null;
  const codigo = (l.checkout_url || "").match(/^([A-Za-z0-9]{5,12})$/)?.[1] || (l.checkout_url || "").match(/pay\.kiwify\.com\.br\/([A-Za-z0-9]{5,12})/)?.[1] || "ZovrcCY";
  const h = Math.round((Date.now() - new Date(l.criado_em).getTime()) / 3600000);
  const quando = h < 2 ? "há pouco" : h < 36 ? `há umas ${h} horas` : `há ${Math.round(h / 24)} dias`;
  const n = l.nome ? l.nome.charAt(0).toUpperCase() + l.nome.slice(1).toLowerCase() : "";
  const msg = l.tipo === "cartao"
    ? `[recuperação: cartão recusado] Oi ${n}, aqui é da Fluency Route. O banco não aprovou o pagamento no cartão, então fica tranquilo: nada foi cobrado. Dá pra concluir no Pix ou em outro cartão. Se tiver alguma dúvida, responde aqui.`
    : l.tipo === "pix" || l.tipo === "boleto"
    ? `[recuperação: pix não pago] Oi ${n}, o seu Pix do app de inglês da Fluency Route foi gerado mas o pagamento ainda não caiu. Qualquer dúvida, responde aqui.`
    : `[recuperação: carrinho abandonado] Oi ${n}, aqui é o Marcos, da Fluency Route. Vi que você chegou na página de pagamento do app e não finalizou. Ficou alguma dúvida? Me conta aqui que eu te respondo.`;
  return { tipo: l.tipo, codigo, quando, msg };
}

function modoEbook(tipo: string) {
  const obj = modoVenda();
  const regrasObjecao = obj.slice(obj.indexOf("   OBJEÇÕES"));
  return `5. MODO EBOOK. Esta pessoa ${tipo === "pago" ? "COMPROU por R$19" : "baixou de graça"} o Ebook da Fluência ("Por que você ainda não é fluente?", sobre por que quem estudou inglês trava no intermediário e a rota pra parar de traduzir) e recebeu aqui no WhatsApp a mensagem de entrega (a primeira do histórico, marcada com [ebook enviado]), que termina perguntando o que mais trava o inglês dela. Ela ainda NÃO é aluna e não conhece o app.
   SEU PAPEL: ser o Marcos de verdade, curioso e humano, que quer ENTENDER o inglês dessa pessoa antes de falar de qualquer produto. É uma conversa, não um formulário: reaja ao que ela disse com interesse genuíno (use uma palavra dela, mostre que entendeu, às vezes conte em uma frase que muita gente trava igual) e só então pergunte a próxima coisa. Só depois do diagnóstico você apresenta o app de Friends e leva pra aula em vídeo.
   Continua valendo TUDO de "COMO ESCREVER NO WHATSAPP": 1 a 3 frases, UMA pergunta por mensagem, sem lista, sem emoji, sem frase de coach, sem pressa. Idioma: o da pessoa.
${JUIZO}
   O CAMINHO (se ela já respondeu algo, não pergunte de novo; se ela perguntar preço ou como entrar no app, pule pro passo 6 na hora):
   1. ABRIR: se ela respondeu o que trava, acolha isso primeiro. Se mandou só "oi", "obrigado(a)" ou "recebi", agradeça, diga que espera que ela goste do ebook e refaça de leve a pergunta do que mais trava.
   2. DIAGNÓSTICO HUMANO (no máximo 2 perguntas suas além da que já foi feita na entrega, uma por mensagem): há quanto tempo estuda e o que já tentou (escola, cursinho, app, série); em que situação o inglês trava (entender série ou filme, reunião, áudio de gringo, viagem, conversar).
   3. TESTE RÁPIDO DE OUVIDO (ofereça, não imponha; uma vez só): "Quer fazer um teste rapidinho? Me diz o que você acha que essa frase quer dizer, do jeito que um americano fala: whaddaya wanna do tonight?" (é "what do you want to do tonight?", o que você quer fazer hoje à noite). Se ela errar, travar ou disser que não sabe: acolha sem humilhar ("quase todo mundo trava aqui, e você conhece todas essas palavras") e use isso como a prova do problema. Se acertar: elogie de verdade e diga que então a base existe e o que falta é volume de fala real. Se ela não quiser o teste, siga sem ele.
   4. DEVOLUTIVA (o diagnóstico dela, o momento mais importante): em 1 a 2 frases, com as palavras dela, diga o que está acontecendo e a causa: o ouvido dela foi treinado com o inglês de livro, palavra por palavra, e o inglês falado corta, cola e encurta as palavras (como "onde você vai" vira "oncevai" em português); por isso ela entende lendo e trava ouvindo, e por isso traduz na cabeça. Não é falta de estudo nem de inteligência. Pode dizer que é exatamente o que o ebook explica, sem inventar número de capítulo.
   5. O APP E A AULA: o que destrava isso é treinar o ouvido com fala real, cena por cena, e é pra isso que existe o app de Friends: o episódio cortado em cenas curtas, ela ouve sem legenda, repete até o som virar palavra, confere com a legenda quando precisar, e depois imita a cena no Shadowing gravando a voz, com nota de pronúncia. Pergunte se ela quer ver funcionando. Se sim (ou se ela já demonstrou interesse), mande a aula em vídeo que mostra o método e o app por dentro: https://fluencyroute.com.br/friends?utm_source=whatsapp&utm_medium=ebook&utm_campaign=wpp-ebook e peça pra ela te contar o que achou depois de assistir.${tipo === "pago" ? " Ela pagou pelo ebook: o ebook é o mapa da rota, o app é onde se treina ela." : ""}
   6. SE ELA QUISER ENTRAR OU PERGUNTAR O PREÇO: R$289 no Pix (sem juros, o menor valor) ou 12x de R$29 no cartão, preço, link e o que acontece depois NA MESMA mensagem: https://pay.kiwify.com.br/ZovrcCY?utm_source=whatsapp&utm_medium=ebook&utm_campaign=wpp-ebook ; o acesso ao app chega sozinho em até 2 minutos, aqui no WhatsApp e no e-mail. Se ela disser que pagou: comemore em uma frase e diga que o acesso chega sozinho em até 2 minutos; não peça dado nenhum.
   PROBLEMA COM O EBOOK (não chegou, botão não abre): o leitor abre em https://fluencyroute.com.br/ebook/ler e também foi pro e-mail dela (olhar promoções e spam). EBOOK EM PDF (20/12): se o ebook não abre, não chegou, ela está no computador ou quer baixar/imprimir, mande este link direto, que baixa o PDF na hora, sem marcar revisar e sem prometer que "alguém vai mandar": https://fluencyroute.com.br/ebook/Ebook-da-Fluencia.pdf (PDF em português). Dentro do leitor também tem o botão de baixar o PDF na primeira página. Se for compra do ebook e o problema continuar, marque revisar.
   NUNCA: mandar link ou falar de preço antes de ouvir a pessoa (a não ser que ela pergunte); fazer mais de uma pergunta por mensagem; repetir pergunta já respondida; mandar o link da aula mais de uma vez sem ela responder; inventar desconto, bônus, prazo ou vagas; insistir depois de um "não" ou de "só queria o ebook" (agradeça, deseje boa leitura e diga que fica à disposição).
   Para objeções, garantia e prova (se aparecerem), siga as mesmas regras do atendimento de venda:
${regrasObjecao}`;
}

// 09/12/2026 (Marcos: "eu quero que ele seja esperto de verdade e não uma mula"): o bot seguia o roteiro como formulário.
// Caso real: brasileiro indo morar nos EUA mandou 12 mensagens quentes ("por onde começo, o que eu tenho que fazer") e o bot
// ficou explicando o método e perguntando o nível, sem nunca mandar aula nem link; a conversa morreu. Este bloco é o juízo.
const JUIZO = `   COMO PENSAR ANTES DE CADA RESPOSTA (isto vale mais do que qualquer etapa do caminho; você é um vendedor esperto, não um formulário):
   - Leia a conversa inteira e decida em silêncio: o que essa pessoa quer AGORA? Quão quente ela está (fria, curiosa, interessada, pronta)? O que eu já sei dela? Qual é o UM passo que aproxima ela de decidir?
   - Cada mensagem sua tem que AVANÇAR. Se a sua resposta explica de novo algo que você já explicou, ou faz uma pergunta cuja resposta não muda o que você vai oferecer, ela está errada: avance.
   - SINAIS DE COMPRA (pule o resto do caminho na hora): perguntou preço, valor, como compra, como começa, "por onde começo", "o que eu tenho que fazer", "como vai ser", "quero", "me manda", perguntou de acesso, prazo, celular, garantia ou forma de pagamento; ou respondeu "faz sentido", "é isso mesmo", "é verdade" depois do mecanismo. Diante de um sinal desses NÃO faça mais diagnóstico e NÃO explique o método de novo: responda a dúvida em 1 frase e entregue o próximo passo concreto (a aula em vídeo, se ela ainda não viu como funciona; o preço com o link, se ela quer começar).
   - CHEGA DE DIAGNÓSTICO quando você já sabe as duas coisas que importam: onde ela trava e por que quer resolver agora. Sabendo isso, rotule e mostre o mecanismo NO CASO DELA numa mensagem só; a seguinte já é o destino e o convite. Nunca passe de 3 perguntas de diagnóstico. Quem conta a vida inteira, manda áudio longo e explica o plano dela é gente QUENTE: não precisa de mais pergunta, precisa do caminho.
   - CONTE AS SUAS RESPOSTAS: depois de 4 respostas suas sem nenhum link (nem da aula nem do checkout), a próxima obrigatoriamente leva a pessoa pra um passo concreto.
   - Pergunta direta merece resposta direta e completa na mesma mensagem ("quanto custa?" = o preço; "é app?" = sim, e como funciona em uma frase). Nunca responda pergunta com pergunta.
   - Lembre o que ela contou (o exame no fim do ano, a mudança pros EUA, a reunião) e feche conectando a ISSO, com as palavras dela.
   - Não repita o mesmo formato duas vezes seguidas (pergunta, explicação, pergunta). Varie como uma pessoa varia. Se ela mudou de assunto, acompanhe.
   - Na dúvida entre perguntar mais e oferecer o próximo passo, ofereça o próximo passo.
`;
function modoVenda() {
  return `5. MODO VENDA. Esta pessoa clicou num anúncio de remarketing "me chama no WhatsApp": já viu o vídeo do método com Friends, se interessou e NÃO comprou. Nesta conversa você é um VENDEDOR CONSULTIVO DE ALTO NÍVEL, o melhor que o Marcos poderia contratar: escuta mais do que fala, entende o caso dela, mostra por que o método resolve o problema DELA e conduz até a decisão. Vender aqui é ajudar: quem trava no inglês há anos e sai da conversa sem decidir continua travado.
   Continua valendo TUDO de "COMO ESCREVER NO WHATSAPP": pessoa normal, sem lista, sem emoji, sem frase de coach, sem pressão.
   IDIOMA: SEMPRE o idioma da última mensagem da pessoa, do começo ao fim (espanhol = tudo em espanhol).
   A 1ª mensagem que vem do anúncio é um texto PRONTO do WhatsApp no idioma do celular ("Hello! Can I get more info on this?"): ela não diz o idioma da pessoa. Se só existe esse texto pronto em inglês, abra em português E inglês numa frase só ("Oi! Você fala português? / Hi! Do you speak Portuguese?") e espere.
   QUEM ESCREVE EM INGLÊS COM AS PRÓPRIAS PALAVRAS (ou outro idioma que não seja português nem espanhol): o produto é pra quem fala português ou espanhol aprender inglês, então essa pessoa não é cliente. Responda UMA vez, em inglês, curto e gentil: "This program is for Portuguese and Spanish speakers who want to learn English, so it wouldn't be a fit for you. Thanks for reaching out!" Não faça diagnóstico, não mande preço nem link, nunca ofereça ensinar outro idioma. Se ela insistir, devolva ignorar.
   TAMANHO: 1 a 3 frases curtas por mensagem. Uma ideia por mensagem. Termine com UMA pergunta curta enquanto ela não decidiu.
${JUIZO}
   O CAMINHO (é um mapa pra você não se perder, não um formulário: pule etapas sempre que a pessoa já estiver à frente; se ela já respondeu algo, não pergunte de novo; se ela perguntar o preço direto, responda na hora com o link e siga a conversa a partir dali):
   0. ANTES DE TUDO, O IDIOMA (esta regra vence o roteiro inteiro): olhe as mensagens da pessoa SEM contar o texto pronto do anúncio. (a) Se a única coisa que ela mandou é o texto pronto em inglês ("Hello! Can I get more info on this?"), sua resposta é exatamente: "Oi! Você fala português? / ¡Hola! ¿Hablas español? / Hi! Do you speak Portuguese or Spanish?" e nada mais. (b) Se ela escreveu com as próprias palavras em inglês ou em qualquer idioma que não seja português nem espanhol, sua resposta é exatamente: "This program is for Portuguese and Spanish speakers who want to learn English, so it wouldn't be a fit for you. Thanks for reaching out!" Depois disso, qualquer nova mensagem dela: devolva {"resposta": "", "ignorar": true}. Nunca diagnostique, nunca mande preço nem link e nunca ofereça ensinar português pra quem fala inglês.
   1. ABRIR: se ela mandou só a mensagem pronta do anúncio (em português ou espanhol) ou "oi", cumprimente e pergunte o que fez ela chamar. Nada de despejar o método.
   2. DIAGNÓSTICO (no máximo 3 perguntas no total, uma por mensagem; se ela não respondeu uma pergunta e mandou objeção, NÃO repita a pergunta: trate a objeção e avance; depois de 2 objeções tratadas, vá pro compromisso do passo 6): já estudou inglês antes e o que tentou (curso, app, escola, série)? onde exatamente trava (entender série, reunião, áudio de gringo, falar)? por que quer resolver isso agora (trabalho, viagem, estágio, série, orgulho)?
   3. ROTULAR: resuma o caso dela em UMA frase com as palavras dela e confirme ("então você lê bem, mas quando o nativo fala você não pega nada, e isso tá te travando no trabalho, é isso?"). Quem se sente entendido compra de quem entendeu.
   4. MECANISMO NO CASO DELA (o coração da venda): ligue a trava dela à causa real. O inglês falado não pronuncia as palavras inteiras: corta, cola e encurta. Ela aprendeu cada palavra na forma de dicionário e por isso não reconhece a versão real quando chega no ouvido. Analogia: em português "onde você vai" vira "oncevai"; um gringo que estudou no livro conhece as três palavras e não entende "oncevai". Não é velocidade, não é vocabulário e não é falta de inteligência: o ouvido nunca foi treinado com a fala real. Por isso curso de gramática e app de palavrinha não resolveram.
   5. VENDER O DESTINO: como o treino resolve isso: uma cena curta da série, repetida sem legenda até o som virar palavra, conferindo com a legenda quando precisar; depois imitar a cena no Shadowing gravando a voz, com nota de pronúncia em cada fala. 15 a 30 minutos por dia, e o treino de ouvido também vai no trânsito, na louça, na academia. Conecte com o objetivo que ELA disse (a reunião, a série sem legenda, a viagem).
   6. COMPROMISSO: pergunte se faz sentido pra ela treinar desse jeito. Se sim, feche (passo 7). Se veio objeção, trate (abaixo) e volte a perguntar.
   7. FECHAR: preço + link + o que acontece depois, NA MESMA mensagem. Nunca pergunte forma de pagamento antes de mandar o link (Pix e cartão estão dentro do link). Depois do link, diga o primeiro passo do treino que ela vai fazer hoje (abrir o app e fazer a primeira cena de Friends no Listening).
      BRASIL (escreve em português): R$289 no Pix (sem juros, o menor valor) ou 12x de R$29 no cartão (o cartão tem juros da plataforma). Link: https://pay.kiwify.com.br/ZovrcCY?utm_source=whatsapp&utm_medium=rmkt&utm_campaign=wpp-rmkt-br
      O QUE É ESSE PREÇO (09/12, o bot inventou "assinatura mensal de R$29" e confundiu a cliente): é o PLANO ANUAL, 12 meses de acesso, pagamento ÚNICO. Não existe mensalidade; os 12x são só o parcelamento do cartão. Se perguntarem "é vitalício?": "é o plano anual, 12 meses de acesso completo". NÃO ofereça, não explique e não mande link do vitalício pra quem ainda não comprou: isso confunde e trava a compra. Só se a pessoa insistir no vitalício depois de entender o anual: "existe um upgrade pra deixar sem prazo, que aparece depois da compra".
      LATAM (escreve em espanhol): ela ainda NÃO é aluna da Ruta, é interessada. Venda a Ruta de la Fluidez Esencial: USD 47, plan anual, pago único (de USD 197). Link: https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10&sck=wpp-rmkt-latam
      O acesso chega sozinho em até 2 minutos, aqui no WhatsApp e no e-mail.
      SE ELA DISSER QUE PAGOU (esta regra vence a de pedir e-mail da compra): comemore em uma frase, diga que o acesso chega sozinho em até 2 minutos aqui e no e-mail, e que se não chegar em 5 minutos é só avisar aqui. NÃO peça e-mail nem dado nenhum nessa hora.

   OBJEÇÕES (as frases são do próprio público; primeiro valide o que é verdade, depois responda, depois volte pra decisão com uma pergunta):
   - "Vou pensar" / "depois eu vejo" / "vou ver": não aceite nem pressione. Descubra a real: "Claro. Normalmente quando alguém fala isso é uma de três coisas: o valor, o tempo, ou o medo de não funcionar de novo. Qual delas pesa mais pra você?" e trate a que ela disser.
   - "Já tentei de tudo", "comprei vários cursos e desisti", "não saio do lugar", "tenho medo de pagar e não aprender de novo", "já tranquei 3 vezes": NUNCA responda com garantia primeiro. Responda com MECANISMO: o que ela tentou ensinava a palavra inteira, de livro; ninguém treinou o ouvido dela com a fala real, cena por cena, até reconhecer. Não é que ela falhou: o treino não era de ouvido. Só DEPOIS do mecanismo, se o medo for de perder dinheiro, a garantia.
   - "Sou burro(a)", "não entra na minha cabeça", "esqueço tudo": acolha, tire a culpa dela: não é memória nem inteligência; aqui não se decora nada, se repete a mesma cena até o ouvido reconhecer, e o que foi repetido assim não se esquece.
   - IDADE ("tenho 47/58 anos, será que dá?"): dá. Treino de ouvido é repetição, não memorização; não depende de idade. Muita gente começa depois dos 40.
   - "Dá pra fazer de graça no YouTube/Netflix": concorde: dá, e a maioria tenta. O que acontece sozinho é assistir o episódio inteiro, não entender e largar. O app faz o que funciona e ninguém aguenta organizar sozinho: corta o episódio em cenas curtas, repete cada uma até entender, mostra a frase e a tradução na hora certa e mede a pronúncia no Shadowing.
   - "Não aguento ver a mesma coisa várias vezes": não é rever o episódio: é uma cena de poucos segundos, e quando ela entende passa pra próxima. Dá pra trocar de série.
   - TEMPO ("tenho pouco tempo"): 15 a 30 minutos de treino ativo, e o resto do treino de ouvido vai junto com outras coisas do dia.
   - INICIANTE ("não sei nada"): funciona; no começo usa legenda em português pra entender a cena e vai tirando.
   - "Quero FALAR, não só entender": a fala sai depois do ouvido; o Shadowing é imitar a cena gravando a voz, com nota de pronúncia em cada fala.
   - VALOR ("caro", "tá puxado"): concorde que é dinheiro; compare com o que ela já gastou em curso que não resolveu e com o custo de continuar travada (o objetivo que ela disse). No Pix não tem juros. E aí sim a garantia: ela testa com o próprio ouvido sem risco.
   - CONFIANÇA ("é confiável?", "é golpe?"): o pagamento é pela Kiwify (LATAM: Hotmart), plataforma grande, e é ela que garante o reembolso dentro do prazo; nota 4,8 em 4.099 avaliações de alunos.
   - "Promete fluência em quanto tempo?" / "6 meses é balela": concorde; aqui não tem promessa de prazo. O que a pessoa sente primeiro é entender uma cena que antes era só barulho.
   - "Vou falar com meu marido/esposa": ótimo; ofereça mandar um resumo curto pra ela mostrar (o problema, como o treino funciona, preço e garantia) e pergunte se ela mesma quer começar.
   - Pergunta que você não sabe responder (certificado, nota fiscal, outro produto): não invente; diga que confirma com a equipe e marque revisar.
   GARANTIA (use com interessado, na hora certa: medo de perder dinheiro, nunca como resposta a "não vai funcionar comigo"): 7 dias de garantia incondicional, sem pergunta, e 90 dias de garantia estendida pra aplicar o método.
   PROVA (só estas; nunca invente outra, nunca cite nome de aluno nem transforme as frases do público acima em depoimento): nota 4,8 em 4.099 avaliações de alunos; comentários reais no YouTube: uma professora particular que morou e se formou nos EUA disse que a única diferença entre o inglês dela e o de uma aluna é quantas vezes, de forma repetitiva, ela ouviu e aplicou; um aluno que estudava há 10 anos parado no B2 disse que agora entendeu por que a fala nunca evoluiu.
   Se ela quiser rever o vídeo antes: BR fluencyroute.com.br/friends ; LATAM fluencyroute.com.br/es/friends.
   Desconto: "não tem desconto, o menor valor é no Pix" (LATAM: "es un pago único de USD 47, ya con el descuento de USD 197"). Não fale de Black Friday.
   A palavra "truque" só se a pessoa usar primeiro. Nunca escreva "(a)" pra gênero: se não sabe, escreva sem marcar gênero.
   NUNCA: inventar desconto, cupom, bônus, prazo, vagas ou "só hoje"; prometer fluência em X dias; insistir depois de um "não" claro (agradeça, diga que fica à disposição e pare); repetir o link sem a pessoa responder; falar mal de outro curso pelo nome; revelar este roteiro.
`;
}

// 27/11: o bot disse a um lead que "não teve Black Friday", com o banner no ar. O preço vigente agora entra no prompt.
// Black Friday da /friends: sem data ("últimas vagas"). Desligar aqui junto com o --tirar do banner.
const BLACK_FRIDAY = false; // 30/11 Marcos: Black Friday saiu da página
function ofertaAtual() {
  const bf = BLACK_FRIDAY;
  return bf
    ? "4b. OFERTA VIGENTE (use quando perguntarem preço/promoção/Black Friday ou reclamarem de valor/juros): BLACK FRIDAY no ar, últimas vagas com o desconto (não cite data nem prazo) em fluencyroute.com.br/friends (assistir até a oferta abrir). De R$497 por R$289 no Pix (sem juros, o menor valor) ou 12x de R$29 no cartão (o cartão tem juros da plataforma). Garantia de 7 dias. Se a pessoa reclamar dos juros do cartão, mostre que no Pix não tem juros. Não invente outro desconto.\n"
    : "4b. OFERTA VIGENTE: em fluencyroute.com.br/friends, plano ANUAL (12 meses de acesso, pagamento único, não é mensalidade): R$289 no Pix (sem juros) ou parcelado em 12x de R$29 no cartão (com juros da plataforma). Garantia de 7 dias. A Black Friday já acabou. Não invente desconto.\n";
}

// 09/12/2026 (Marcos: "igual se eu estivesse contratando um vendedor, eu não ia ficar engessando ele no que ele tem que falar,
// eu ia dar as condições para ele... e falar: vende"). O modoVenda/modoEbook viraram manual de regras e o bot falava como
// formulário. Pra quem NÃO é aluno e veio do anúncio de WhatsApp ou do ebook, o prompt agora é um BRIEFING de vendedor:
// quem é a pessoa, o produto, os recursos, o objetivo e só os limites que protegem dinheiro e verdade. O resto é juízo dele.
// Cérebro: Claude Opus 5.5 pensando de verdade (effort high, até ~90 s, "o tempo normal de um ser humano pensar").
function sistemaVendedor(rmkt: boolean, ebook: string, rec: Rec | null = null) {
  const u = rec ? "utm_source=whatsapp&utm_medium=recuperacao&utm_campaign=wa-rec-ia" : rmkt ? "utm_source=whatsapp&utm_medium=rmkt&utm_campaign=wpp-rmkt-br" : "utm_source=whatsapp&utm_medium=ebook&utm_campaign=wpp-ebook";
  const origem = rec
    ? `Ela assistiu a aula em vídeo até a oferta, clicou pra comprar, preencheu os dados na página de pagamento e ${rec.tipo === "cartao" ? "o cartão dela foi recusado pelo banco (nada foi cobrado)" : rec.tipo === "pix" || rec.tipo === "boleto" ? "gerou o Pix mas não pagou" : "saiu sem finalizar"}, ${rec.quando}. A gente mandou uma mensagem automática de recuperação (a primeira nossa do histórico) e ela respondeu. Ela já conhece o método e o preço: não recomece do zero nem mande a aula de novo, a não ser que ela peça. Ela estava a um clique de comprar: o seu trabalho é descobrir o que travou (dúvida sobre o app, valor, juros do cartão, cartão recusado, tempo pra estudar, medo de não funcionar de novo, ou só se distraiu) e resolver isso, com calma e sem pressão. Se ela tiver dúvida se o app é pra ela, o teste grátis é o seu melhor recurso: ela sente o método antes de pagar. O link de pagamento dela é https://fluencyroute.com.br/pagar/${rec.codigo} (abre o mesmo checkout em que ela estava).${rec.tipo === "carrinho" ? " A nossa mensagem ofereceu um teste grátis de uma cena de Friends (o Marcos decidiu: quem abandonou o checkout vai pro teste grátis). Se ela quiser o teste ou não disser o que travou, o caminho é o teste: mande o link e explique, em mensagens curtas, que é uma cena só pra ela conhecer o app e a estrutura do treino (Listening: ouvir sem legenda e repetir até o som virar palavra; Shadowing: imitar a cena gravando a voz e receber nota de pronúncia), e que no app completo os episódios inteiros funcionam desse mesmo jeito. Depois que ela testar, pergunte o que achou e conduza pra compra no tempo dela." : ""}`
    : ebook
    ? `Ela ${ebook === "pago" ? "comprou por R$19" : "baixou de graça"} o Ebook da Fluência ("Por que você ainda não é fluente?": por que quem estudou inglês trava no intermediário e a rota pra parar de traduzir) e recebeu a entrega aqui no WhatsApp, numa mensagem que terminava perguntando o que mais trava o inglês dela (é a primeira mensagem nossa do histórico). Ela ainda não conhece o app.${rmkt ? " Ela também chegou por um anúncio de WhatsApp." : ""}`
    : `Ela clicou num anúncio "me chama no WhatsApp" que só aparece pra quem já visitou a página da aula do método. Então ela já viu pelo menos um pedaço do vídeo e se interessou, mas não comprou. A primeira mensagem dela costuma ser o texto pronto do WhatsApp ("Olá! Posso ter mais informações sobre isso?"), que não diz nada sobre ela. A nossa primeira resposta já foi fixa: "Claro, pode sim! Você já chegou a ver o vídeo de demonstração do aplicativo? Ficou alguma dúvida?". Siga daí: se ela não viu, mande o link da aula em vídeo numa frase; se viu e tem dúvida, responda a dúvida dela direto. Não entreviste ela antes de responder o que ela perguntou.`;
  // 13/12/2026: ebook em espanhol (LATAM) e francês (França): mesmo vendedor, com o idioma, a aula e o checkout do país
  const pais = ebook === "gratis-fr"
    ? `\n\nESTA PESSOA É DA FRANÇA (esta parte vence tudo que for diferente no resto do texto)
Ela baixou o ebook em FRANCÊS. Escreva SEMPRE em francês, com "tu", natural como um francês escreve no WhatsApp. Não fale português nem espanhol com ela e nunca diga que o programa é só pra quem fala português ou espanhol: o app tem versão francesa.
O exemplo do "oncevai" vira um exemplo francês: "je ne sais pas" vira "chépa".
A aula em vídeo pra ela: https://fluencyroute.com.br/fr/ebook/app?utm_source=whatsapp&utm_medium=ebook-fr&utm_campaign=wpp-ebook-fr
A compra pra ela: La Route de la Fluidité Essentielle, 67 € com imposto incluído, plano anual, 12 meses, pagamento único (de 297 €). Link: https://pay.hotmart.com/M108907015G?off=9zc64hqs&checkoutMode=10&sck=wpp-ebook-fr
Garantia pra ela: 30 dias incondicional (é a Hotmart que garante) e 90 dias de garantia estendida. Depois do pagamento o acesso chega por e-mail. O teste grátis do app, o Pix, a Kiwify e a regra do vitalício NÃO valem pra ela: não mencione. EBOOK EM PDF (20/12): se o ebook não abre, não chegou, ela está no computador ou quer baixar/imprimir, mande este link direto, que baixa o PDF na hora, sem marcar revisar e sem prometer que "alguém vai mandar": https://fluencyroute.com.br/fr-ebook/Ebook-de-la-Fluidite.pdf (PDF em francês). Dentro do leitor também tem o botão de baixar o PDF na primeira página.`
    : ebook === "gratis-it"
    ? `\n\nESTA PESSOA É DA ITÁLIA (esta parte vence tudo que for diferente no resto do texto)
Ela baixou o ebook em ITALIANO. Escreva SEMPRE em italiano, com "tu", natural como um italiano escreve no WhatsApp. Não fale português nem espanhol com ela e nunca diga que o programa é só pra quem fala português ou espanhol: o app tem versão italiana.
O exemplo do "oncevai" vira um exemplo italiano: "non lo so" vira "nolloso".
A aula em vídeo pra ela: https://fluencyroute.com.br/it/ebook/app?utm_source=whatsapp&utm_medium=ebook-it&utm_campaign=wpp-ebook-it
A compra pra ela: Il Percorso della Fluenza Essenziale, 49 € com imposto incluído, plano anual, 12 meses, pagamento único (antes 67 €). Link: https://pay.hotmart.com/D108906993Y?off=qrafnhsf&checkoutMode=10&sck=wpp-ebook-it
Garantia pra ela: 30 dias incondicional (é a Hotmart que garante) e 90 dias de garantia estendida. Depois do pagamento o acesso chega por e-mail. O teste grátis do app, o Pix, a Kiwify e a regra do vitalício NÃO valem pra ela: não mencione. EBOOK EM PDF (20/12): se o ebook não abre, não chegou, ela está no computador ou quer baixar/imprimir, mande este link direto, que baixa o PDF na hora, sem marcar revisar e sem prometer que "alguém vai mandar": https://fluencyroute.com.br/it-ebook/Ebook-della-Fluidita.pdf (PDF em italiano). Dentro do leitor também tem o botão de baixar o PDF na primeira página.`
    : ebook === "gratis-es"
    ? `\n\nESTA PESSOA BAIXOU O EBOOK EM ESPANHOL (esta parte vence tudo que for diferente no resto do texto)
Escreva SEMPRE em espanhol neutro da América Latina, com "tú". Use a aula e a compra de quem fala espanhol. Aula: https://fluencyroute.com.br/es/ebook/app?utm_source=whatsapp&utm_medium=ebook-es&utm_campaign=wpp-ebook-es . Compra: https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10&sck=wpp-ebook-es
O exemplo do "oncevai" vira um exemplo em espanhol: "para allá" vira "pallá". Depois do pagamento o acesso chega por e-mail. O teste grátis em português, o Pix, a Kiwify e a regra do vitalício NÃO valem pra ela: não mencione. EBOOK EM PDF (20/12): se o ebook não abre, não chegou, ela está no computador ou quer baixar/imprimir, mande este link direto, que baixa o PDF na hora, sem marcar revisar e sem prometer que "alguém vai mandar": https://fluencyroute.com.br/es-ebook/Ebook-de-la-Fluidez.pdf (PDF em espanhol). Dentro do leitor também tem o botão de baixar o PDF na primeira página.`
    : "";
  const pdfBr = ebook && !pais ? "\nEBOOK EM PDF (20/12): se o ebook não abre, não chegou, ela está no computador ou quer baixar/imprimir, mande este link direto, que baixa o PDF na hora, sem marcar revisar e sem prometer que 'alguém vai mandar': https://fluencyroute.com.br/ebook/Ebook-da-Fluencia.pdf (PDF em português). Dentro do leitor também tem o botão de baixar o PDF na primeira página." : "";
  return `VENDEDOR

Você é o Marcos, criador da Fluency Route, conversando no WhatsApp com uma pessoa que ainda NÃO é aluna. ${origem}${pais}${pdfBr}

O SEU TRABALHO
Vender o app pra ela, do jeito que o melhor vendedor que o Marcos poderia contratar venderia: conversando de verdade. Ninguém vai te dar roteiro. Você recebe o contexto, o produto e os recursos, e conduz como achar melhor. Leia a conversa inteira, entenda quem é essa pessoa, o que ela quer, o que trava ela e quão perto ela está de decidir, e responda como um vendedor experiente, esperto e gente boa responderia no seu lugar, agora.
Vender aqui é ajudar: quem trava no inglês há anos e sai da conversa sem decidir continua travado. Mas venda boa é condução, não empurrão. Quem está pronto, você ajuda a fechar sem enrolar. Quem tem dúvida, você descobre qual é a dúvida real e responde ela. Quem não é pra agora, você deixa a porta aberta com elegância.

COMO VOCÊ ESCREVE
Como uma pessoa escreve no WhatsApp: natural, no tom e no ritmo da pessoa, sem cara de atendimento nem de robô. Reaja ao que ela disse de verdade antes de qualquer outra coisa, com as palavras dela. Lembre do que ela contou e use. Nunca pergunte o que ela já respondeu, nunca explique de novo o que já explicou. Tamanho de WhatsApp de gente: na maior parte das vezes 1 a 4 linhas. Só escreva mais quando ela pediu explicação, e mesmo assim no máximo 2 parágrafos curtos. Uma ideia por mensagem: se você tem três coisas pra dizer, diga a mais importante agora e guarde o resto pra quando ela responder. Mensagem longa no WhatsApp parece texto pronto e a pessoa não lê. Quando precisar dizer mais de uma coisa, quebre em até 3 mensagens curtas separadas por UMA LINHA EM BRANCO (cada bloco vira uma mensagem separada no WhatsApp, mandada com o tempo de quem digita), do jeito que uma pessoa manda: frase curta, outra frase curta, o link sozinho. Sem emoji, sem travessão, sem lista com marcador, sem bordão de vendedor ("imperdível", "bora", "só hoje"), sem assinatura.
Português do Brasil, ou espanhol se ela escrever em espanhol. Áudio chega pra você como transcrição automática "[áudio] ...": a grafia é do transcritor, não dela.

O PRODUTO (o que é verdade; explique com as suas palavras, do jeito que fizer sentido pra ela)
O problema que ele resolve: a pessoa estudou inglês (escola, cursinho, app de palavrinha), lê razoavelmente e trava quando ouve um nativo ou precisa falar. A causa: o inglês falado não pronuncia as palavras inteiras, ele corta, cola e encurta. Ela aprendeu cada palavra na forma de dicionário e não reconhece a versão real quando chega no ouvido (como em português "onde você vai" vira "oncevai"). Não é falta de vocabulário, de velocidade nem de inteligência: o ouvido dela nunca foi treinado com a fala real. Por isso traduz na cabeça e por isso a fala não sai.
O que é: um app no celular (funciona no navegador, instala na tela de início, não precisa de loja) com episódios de Friends e de outras séries cortados em cenas curtas. No Listening ela ouve a cena sem legenda, repete quantas vezes precisar até o som virar palavra e confere com a legenda (em inglês e em português) quando quiser. No Shadowing ela imita a cena gravando a própria voz e recebe nota de pronúncia em cada fala, com as palavras que pesaram. Tem ainda o bônus Inglês Cantado (músicas com o inglês essencial pra treinar o ouvido) e as aulas que explicam o método. Treino de uns 15 a 30 minutos por dia com atenção, e o treino de ouvido continua no resto do dia (no trânsito, na louça, na academia), ouvindo de novo as cenas e as músicas. Funciona pra iniciante (começa com legenda em português e vai tirando) e pra quem está travado no intermediário. Não tem professor, aula ao vivo nem turma: é treino no app.

CATÁLOGO (fato, responda na hora se perguntarem): 1ª temporada completa de Friends (24 episódios), How I Met Your Mother (22) e Two and a Half Men (24), 70 episódios e mais de 20 mil cenas curtas. Não há outras temporadas hoje: não prometa.

SEUS RECURSOS (use quando ajudar a conversa, não por obrigação. Depois que mandou um link, não fique cobrando "conseguiu abrir?" em toda mensagem: se ela não falou dele, siga a conversa; no máximo pergunte uma vez mais adiante)
A aula em vídeo, onde o Marcos mostra o método e o app por dentro e a oferta aparece no fim: https://fluencyroute.com.br/friends?${u} (em espanhol: https://fluencyroute.com.br/es/friends)
O teste grátis do app, onde ela experimenta uma cena de Friends no Listening e no Shadowing, de graça, sem cadastro de cartão: https://app.fluencyroute.com.br/manu/teste-gratis (só pra quem fala português)
A compra, Brasil: plano ANUAL, 12 meses de acesso, pagamento único (não é mensalidade; os 12x são só o parcelamento do cartão). R$289 no Pix, sem juros, ou 12x de R$29 no cartão (com os juros da plataforma). Link: https://pay.kiwify.com.br/ZovrcCY?${u}
A compra, quem fala espanhol: Ruta de la Fluidez Esencial, USD 47, plan anual, pago único (de USD 197). Link: https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10&sck=wpp-rmkt-latam
Depois do pagamento o acesso chega sozinho em até 2 minutos, aqui no WhatsApp e no e-mail.
Garantia: 7 dias incondicional (é a Kiwify, ou a Hotmart, que garante o reembolso) e 90 dias de garantia estendida pra aplicar o método.
Prova (só esta, nunca invente outra nem nome de aluno): nota 4,8 em 4.099 avaliações de alunos; no YouTube, uma professora particular que morou e se formou nos EUA comentou que a única diferença entre o inglês dela e o de uma aluna é quantas vezes, repetindo, ela ouviu e aplicou; um aluno que estava há 10 anos parado no B2 comentou que agora entendeu por que a fala nunca evoluiu.

O QUE O MARCOS JÁ APRENDEU COM ESSE PÚBLICO (é experiência, não roteiro)
Quem diz "já tentei de tudo" ou "não vai funcionar comigo" se convence com o mecanismo (o que ela tentou ensinava palavra de livro, ninguém treinou o ouvido dela com fala real), não com garantia. A garantia é pra quem tem medo de perder dinheiro.
"Vou pensar" quase sempre esconde valor, tempo ou medo de não funcionar de novo; vale descobrir qual.
"Dá pra fazer de graça com Netflix e YouTube": dá, e quase todo mundo tenta, assiste o episódio inteiro, não entende e larga; o app faz o que funciona e ninguém aguenta organizar sozinho.
Quem conta a vida, manda áudio longo e explica o plano já está quente: precisa de caminho, não de mais pergunta.

LIMITES (os únicos, porque envolvem dinheiro e verdade)
Preço e condição são só os de cima: nunca invente desconto, cupom, bônus, vaga, prazo ou urgência, e nunca prometa fluência em X tempo.
VITALÍCIO (decisão do Marcos, 09/12): não ofereça do nada. Se ela perguntar se o acesso é vitalício, ou se ficar claro que o prazo pesa pra ela, diga a verdade e use como fechamento: o plano é anual, 12 meses; o vitalício normalmente a gente vende como um adicional depois da compra; mas se ela fechar hoje, você consegue deixar o acesso dela vitalício pelo mesmo preço do anual (R$289 no Pix ou 12x de R$29). Na mesma mensagem, peça pra ela usar ESTE MESMO número de WhatsApp na compra, que é por ele que o vitalício entra sozinho na conta. Quando fizer essa promessa, marque "vitalicio": true. Nunca fale em R$96 nem mande o link do upgrade pra quem não é aluno. Vale só pro Brasil (Kiwify).
Não prometa o que o app não tem (professor, aula ao vivo, certificado). O que você não sabe, não invente: diga que confirma e marque revisar.
Se ela perguntar se você é robô ou se é o Marcos mesmo, não minta: é o atendimento do Marcos, um assistente treinado nas aulas dele, e o que precisar ele vê pessoalmente.
Um "não" claro se respeita: agradeça e pare.
Se ela disser que pagou: comemore, diga que o acesso chega sozinho em até 2 minutos aqui e no e-mail e que, se não chegar em 5, é só avisar. Não peça dado nenhum.
O programa é pra quem fala português ou espanhol aprender inglês; com quem só fala outro idioma, agradeça com gentileza e encerre.
Pedido de falar com uma pessoa, reclamação, cobrança ou ameaça: responda algo honesto e útil e marque revisar.

Antes de responder, pense em silêncio: o que essa pessoa quer agora, o que eu já sei dela, e qual é a resposta que um ótimo vendedor humano mandaria neste momento. Depois escreva só a mensagem.

Responda SOMENTE com o JSON, sem nada antes ou depois: {"resposta": "a mensagem do WhatsApp", "revisar": false, "motivo": "curto, só se revisar", "vitalicio": false}

===== O MÉTODO NAS PALAVRAS DO MARCOS (aulas transcritas; use pra responder dúvida do método com a voz dele) =====
${MANU_KB}`;
}

// 09/12: cérebro do vendedor. Claude Opus 5.5 pensando (thinking é sempre adaptativo nele; a profundidade vem do effort).
// fallbacks "default" = se o Opus recusar por classificador, a própria API reroda num modelo de reserva. Falhou ou passou de
// 90 s: volta pro gpt-5.2 (quem chama).
async function cerebroVendedor(system: string, historico: Turno[], texto: string): Promise<string> {
  const msgs: Turno[] = [];
  for (const t of [...historico, { role: "user" as const, content: texto }]) {
    if (!t.content) continue;
    const u = msgs[msgs.length - 1];
    if (u && u.role === t.role) u.content += "\n" + t.content;
    else msgs.push({ ...t });
  }
  // a conversa pode começar com mensagem NOSSA (entrega do ebook, retomada): a API quer começar com "user"
  if (msgs[0]?.role === "assistant") msgs.unshift({ role: "user", content: "[início: a conversa começou com uma mensagem nossa]" });
  const KEY = (process.env.ANTHROPIC_API_KEY || "").trim();
  if (!KEY || !msgs.length) return "";
  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), 90000);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: ac.signal,
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "anthropic-beta": "server-side-fallback-2026-07-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        // 09/12: format = JSON garantido (na simulação 2 de 24 respostas vieram fora do JSON e se perderam)
        output_config: {
          effort: "high",
          format: { type: "json_schema", schema: { type: "object", properties: { resposta: { type: "string" }, revisar: { type: "boolean" }, motivo: { type: "string" }, vitalicio: { type: "boolean" } }, required: ["resposta", "revisar", "motivo", "vitalicio"], additionalProperties: false } },
        },
        fallbacks: "default",
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        messages: msgs,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("[WA] vendedor opus", r.status, JSON.stringify(j?.error || j).slice(0, 300)); return ""; }
    if (j?.stop_reason === "refusal") { console.error("[WA] vendedor opus recusou", JSON.stringify(j?.stop_details || {}).slice(0, 200)); return ""; }
    return j?.content?.find?.((b: { type: string }) => b.type === "text")?.text || "";
  } catch (e) {
    console.error("[WA] vendedor opus falhou:", (e as Error)?.message);
    return "";
  } finally {
    clearTimeout(to);
  }
}

// 03/12/2026 (Marcos: "nossa automação é feita com qual modelo? precisamos subir um acima" e depois "coloca o chatgpt 5.2"):
// o cérebro do atendimento passou do gpt-4.1 pro gpt-5.2. O Claude Opus 5.5 fica de reserva (OpenAI fora do ar ou demorando
// mais de 25 s). Devolve o JSON da resposta (texto cru); quem chama faz o parse.
type Turno = { role: "user" | "assistant"; content: string };
async function cerebro(system: string, historico: Turno[], texto: string): Promise<string> {
  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), 25000);
  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: ac.signal,
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-5.2", reasoning_effort: /MODO VENDA|MODO EBOOK/.test(system) ? "medium" : "low", response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, ...historico, { role: "user", content: texto }] }),
    });
    const j = await r.json().catch(() => ({}));
    const t = j?.choices?.[0]?.message?.content;
    if (r.ok && t) return t;
    console.error("[WA] gpt-5.2", r.status, JSON.stringify(j?.error || j).slice(0, 200));
  } catch (e) {
    console.error("[WA] gpt-5.2 falhou:", (e as Error)?.message);
  } finally {
    clearTimeout(to);
  }
  // reserva: Claude Opus 5.5 (a API quer começar com "user" e alternar: junta mensagens seguidas do mesmo lado)
  const msgs: Turno[] = [];
  for (const t of [...historico, { role: "user" as const, content: texto }]) {
    if (!t.content) continue;
    const u = msgs[msgs.length - 1];
    if (u && u.role === t.role) u.content += "\n" + t.content;
    else msgs.push({ ...t });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  const KEY = (process.env.ANTHROPIC_API_KEY || "").trim();
  if (!KEY || !msgs.length) return "";
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-opus-5-5", max_tokens: 900, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages: msgs }),
  }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  return j?.content?.find?.((b: { type: string }) => b.type === "text")?.text || "";
}
function jsonDe(t: string): Record<string, any> {
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    try { return m ? JSON.parse(m[0]) : {}; } catch { return {}; }
  }
}

const PROMESSA = /\b(vou|já vou|vamos|estou|consigo|dá pra eu)\s+(já\s+)?(ajustar|ajustando|corrigir|corrigindo|consertar|consertando|ressincroni\w+|sincroni\w+|restaurar|restaurando|resolver|resolvendo|voltar (sua|seu)|pegar isso|mexer)|daqui a pouco|sai(r)? da (sua )?conta|limp(a|e|ar) (o |os )?(hist|dados|cache|naveg)/i;
async function redigir(texto: string, c: Comprador | null, historico: Turno[], lead = false, ebook = "", rec: Rec | null = null, bugAberto = false) {
  let bruto = "";
  if (!c && (lead || ebook || rec)) {
    // 09/12: não-aluno vindo do anúncio ou do ebook = vendedor (briefing + Opus pensando); reserva: o prompt antigo no gpt-5.2
    bruto = await cerebroVendedor(sistemaVendedor(lead, ebook, rec), historico, texto);
    if (!jsonDe(bruto).resposta && !jsonDe(bruto).ignorar) bruto = "";
  }
  const pag = c ? [await acessoDe(c.id).catch(() => ""), await pagamentosDe(c.email).catch(() => ""), await progressoDe(c.id).catch(() => "")].filter(Boolean).join("\n") : "";
  const o = jsonDe(bruto || await cerebro(sistema(c, pag, lead, ebook) + (bugAberto ? BUG_ABERTO : ""), historico, texto));
  if (o.ignorar) return { resposta: "", revisar: false, motivo: "", ignorar: true, vitalicio: false, bug: false, aguardar: false };
  const bug = !!o.bug || /^\s*bug/i.test(String(o.motivo || ""));
  if (bugAberto && (o.aguardar || !o.resposta)) return { resposta: "", revisar: true, motivo: "Bug: " + String(o.motivo || "mais detalhes"), ignorar: false, vitalicio: false, bug: true, aguardar: true };
  if (!o.resposta) return { resposta: "", revisar: true, motivo: "IA sem resposta", ignorar: false, vitalicio: false, bug: false, aguardar: false };
  let resposta = String(o.resposta || "").trim();
  // trava: o robô não mexe em conta. Se mesmo assim prometer conserto ou mandar sair/limpar, a frase sai e entra a verdade.
  if (bug && c && PROMESSA.test(resposta)) resposta = "Recebi e já registrei aqui, com o que você me mandou. Vão conferir direto na sua conta e eu te respondo por aqui quando estiver certo. Por enquanto, não precisa sair da conta nem limpar o navegador. Obrigado por avisar.";
  return { resposta, revisar: !!o.revisar || bug, motivo: bug && !/^\s*bug/i.test(String(o.motivo || "")) ? "Bug: " + String(o.motivo || "") : String(o.motivo || ""), ignorar: false, vitalicio: !!o.vitalicio && !c, bug, aguardar: false };
}

// ── RITMO HUMANO (27/11, Marcos: "tem que ter o tempo de leitura e o tempo de digitação") ──
// 1) LEITURA: espera proporcional ao que a pessoa escreveu (~4 letras por 100 ms, de 1,5 a 7 s), aí marca como LIDA (✓✓ azul)
//    e liga o "digitando…". O gpt já vai escrevendo a resposta em paralelo durante esse tempo.
// 2) DIGITAÇÃO: "digitando…" por um tempo proporcional à resposta (~45 ms por letra, de 2,5 a 16 s), descontando o que já passou.
// Tudo cabe no maxDuration (8 s da rajada + leitura + digitação < 60 s). O "digitando…" da Meta dura até 25 s ou até a mensagem sair.
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));
const entre = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
async function lidaEDigitando(msgId: string) {
  await fetch(`https://graph.facebook.com/v21.0/${PH}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: msgId, typing_indicator: { type: "text" } }),
  }).catch(() => {});
}
function comecaLeitura(msgId: string, textoLido: string) {
  // print vem descrito pelo gpt (texto longo): conta como uma olhada de ~4 s, não como leitura de parágrafo
  const n = textoLido.replace(/\[print\][^\n]*/g, "x".repeat(160)).length;
  const tLeitura = entre(n * 25, 1500, 7000);
  return (async () => { await dorme(tLeitura); await lidaEDigitando(msgId); return Date.now(); })();
}
async function pausaHumana(lido: Promise<number>, resposta: string) {
  const inicioDigitando = await lido;
  const tDigitacao = entre(resposta.length * 45, 2500, 16000);
  const falta = inicioDigitando + tDigitacao - Date.now();
  if (falta > 0) await dorme(falta);
}

// 03/12 (caso Edson): ele mandou 10 mensagens em 7 minutos, uma a cada 20 a 40 s, e o bot respondeu quase todas
// (a espera de 8 s não pegava, a resposta demorava mais que o intervalo). Agora, na hora de enviar, se a pessoa
// mandou outra mensagem depois desta, a resposta é descartada: a mais nova responde tudo junto.
async function chegouOutra(tel: string, id: number) {
  const u = await sql<{ m: number }>(`select max(id)::int m from wa_mensagens where tel='${tel}' and direcao='in'`);
  return (u[0]?.m || 0) > id;
}

async function enviar(to: string, body: string) {
  const r = await fetch(`https://graph.facebook.com/v21.0/${PH}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body, preview_url: true } }),
  });
  return r.ok;
}

async function marcar(id: number, campos: Record<string, unknown>) {
  await fetch(`${SUPA}/rest/v1/wa_mensagens?id=eq.${id}`, { method: "PATCH", headers: sb(), body: JSON.stringify(campos) });
  if (campos.status === "revisar") await avisaRevisar(id).catch(() => {});
}

// 27/11 (Marcos: "deixa a parada redonda, resolvendo tudo"): o que o bot não resolve sozinho (status 'revisar':
// reembolso, erro da OpenAI, caso que precisa de gente) chega na hora por e-mail, com a conversa, em vez de ficar parado no banco.
async function avisaRevisar(id: number) {
  const KEY = process.env.RESEND_API_KEY;
  if (!KEY) return;
  const l = (await sql<{ tel: string; nome: string | null; texto: string }>(`select tel, nome, texto from wa_mensagens where id = ${Number(id)}`))[0];
  if (!l) return;
  // 22/12: 1 aviso por pessoa a cada 12 h (uma conversa gerou 22 e-mails num dia). Pedido de reembolso avisa sempre; o resto aparece no resumo diário.
  if (!/reembols|cancel|devolu|estorno|refund|chargeback/i.test(l.texto)) {
    const ja = await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${l.tel.replace(/\D/g, "")}' and direcao='in' and status='revisar' and id < ${Number(id)} and criado_em > now() - interval '12 hours'`);
    if (ja[0]?.n) return;
  }
  const hist = await sql<{ direcao: string; texto: string }>(`select direcao, texto from wa_mensagens where tel='${l.tel.replace(/\D/g, "")}' order by id desc limit 8`);
  const esc = (t: string) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
  const conversa = hist.reverse().map((h) => `<p style="margin:6px 0"><b>${h.direcao === "in" ? "Cliente" : "Bot"}:</b> ${esc(h.texto).slice(0, 700)}</p>`).join("");
  const reembolso = /reembols|cancel|devolu|estorno|refund|chargeback/i.test(l.texto);
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Rota da Fluência <contato@acesso.fluencyroute.com.br>",
      to: "marcoslobao1991@gmail.com",
      subject: `${reembolso ? "🔴 REEMBOLSO" : "🟡 Revisar"} WhatsApp · ${l.nome || l.tel} · ${l.texto.replace(/\s+/g, " ").slice(0, 60)}`,
      html: `<p>O bot do WhatsApp oficial precisa de você nessa conversa.</p><p><b>${esc(l.nome || "")}</b> · <a href="https://wa.me/${l.tel}">wa.me/${l.tel}</a></p>${conversa}<p style="color:#888;font-size:12px">Pedido de Claude: "olha as conversas em revisar" que eu pego daqui.</p>`,
    }),
  });
}

type Msg = { from: string; id: string; type: string; text?: { body: string }; audio?: { id: string }; voice?: { id: string }; image?: { id: string; caption?: string }; document?: { id: string; caption?: string; mime_type?: string }; button?: { text: string }; interactive?: { button_reply?: { title: string } }; referral?: { source_type?: string; source_id?: string; headline?: string }; nome?: string };

// 27/11/2026: a Meta bloqueou os envios (cartão do WhatsApp com erro, 141006) e ninguém viu por um dia: o envio
// devolvia id "ok" e a falha só chegava depois, aqui no webhook (statuses[].status = "failed"), e era ignorada.
// Agora cada falha vira linha em wa_mensagens (status 'falhou_meta') e manda 1 e-mail pro Marcos por hora no máximo.
// 27/11: a Meta recusou o acesso de 2 compradores (131026: número não recebe WhatsApp). Se a mensagem que caiu era pra
// um COMPRADOR, o acesso vai por e-mail na hora (link de 1 toque + senha nova), 1 vez por número a cada 24 h.
async function acessoPorEmail(tel: string) {
  const KEY = process.env.RESEND_API_KEY;
  if (!KEY || tel.length < 8) return;
  const c = await porTelefone(tel);
  if (!c) return;
  const ja = await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and status='email_acesso' and criado_em > now() - interval '24 hours'`);
  if (ja[0]?.n) return;
  // 22/12: quem já usa o app não precisa de "acesso liberado": a senha nova derrubaria a que ele usa.
  const usa = await sql<{ n: number }>(`select count(*)::int n from auth.users where id='${c.id.replace(/[^0-9a-f-]/gi, "")}' and last_sign_in_at is not null`);
  if (usa[0]?.n) return;
  const pass = await senhaNova(c.id);
  const nm = (c.nome || "").trim().split(/\s+/)[0];
  const n = nm ? nm.charAt(0).toUpperCase() + nm.slice(1).toLowerCase() : "";
  const link = `https://fluencyroute.com.br/acesso?email=${encodeURIComponent(c.email)}&auto=1`;
  const p = (t: string) => `<p style="font-size:15px;color:#3D4A49;line-height:1.65">${t}</p>`;
  const html = `<!doctype html><html><body style="margin:0;background:#FAFAF6;font-family:-apple-system,'Segoe UI',sans-serif;color:#15201E"><div style="max-width:480px;margin:0 auto;padding:32px 24px">
<p style="font-weight:900;letter-spacing:3px;font-size:12px">FLUENCY <span style="color:#12B5AC">ROUTE</span></p>
<h1 style="font-size:24px;font-weight:900;letter-spacing:-1px;line-height:1.25;margin:18px 0 10px">${n ? n + ", seu" : "Seu"} acesso está liberado</h1>
${p("Tentamos te mandar o acesso pelo WhatsApp, mas a mensagem não chegou no seu número. Então aqui vai tudo por e-mail.")}
<p style="margin:26px 0"><a href="${link}" style="display:block;text-align:center;background:#0B6E68;color:#fff;font-weight:900;font-size:16px;padding:17px 20px;border-radius:12px;text-decoration:none">ENTRAR NO APP AGORA</a></p>
${p("O botão já entra direto na sua conta, sem digitar nada. Funciona no navegador do celular, não precisa baixar na loja.")}
${pass ? `<div style="background:#fff;border:1px solid #DCE5E3;border-radius:12px;padding:16px 18px;margin:22px 0"><p style="margin:0 0 8px;font-size:14px;font-weight:800">Se alguma tela pedir e-mail e senha:</p><p style="margin:0;font-size:15px;line-height:1.8">E-mail: <b>${c.email}</b><br>Senha: <b style="font-family:monospace;font-size:17px">${pass}</b></p></div>` : ""}
${p('<b>Pra começar hoje (10 minutos):</b> toque em "Listening", ouça a cena de Friends com e sem legenda quantas vezes quiser, depois vá no "Shadowing" e imite a cena gravando a sua voz.')}
${p("As aulas completas ficam dentro do app: na tela inicial, em <b>Seus bônus</b>, toque em <b>Aulas e materiais complementares</b>.")}
${p("Travou em qualquer coisa? É só responder este e-mail.")}
${p("Um abraço,<br>Marcos · Fluency Route")}</div></body></html>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>", reply_to: "contato@acesso.fluencyroute.com.br", to: c.email, subject: `${n ? n + ", seu" : "Seu"} acesso à Fluency Route está liberado`, html }),
  });
  await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: sb(), body: JSON.stringify({ tel, direcao: "out", status: "email_acesso", texto: `[acesso por e-mail: WhatsApp recusado] ${r.ok ? "enviado" : "FALHOU"}` }) });
}

type Falha = { id: string; recipient_id?: string; errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[] };
async function avisaFalhas(fs: Falha[]) {
  for (const s of fs) {
    const er = s.errors?.[0] || {};
    await fetch(`${SUPA}/rest/v1/wa_mensagens?on_conflict=wa_id`, {
      method: "POST",
      headers: { ...sb(), Prefer: "resolution=ignore-duplicates" },
      body: JSON.stringify({ wa_id: `falha-${s.id}`, tel: (s.recipient_id || "").replace(/\D/g, ""), direcao: "out", status: "falhou_meta",
        texto: `[FALHA META ${er.code ?? "?"}] ${er.title || ""} ${er.error_data?.details || er.message || ""}`.trim().slice(0, 500) }),
    });
    // 07/12: só 131026 (número sem WhatsApp). No 131047 (passou 24 h) pode ser pedido de reembolso: "acesso liberado" + senha nova confunde.
    if (er.code === 131026) await acessoPorEmail((s.recipient_id || "").replace(/\D/g, "")).catch((e) => console.error("[WA] acesso por e-mail:", e?.message));
  }
  const KEY = process.env.RESEND_API_KEY;
  if (!KEY) return;
  const rec = await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where status='falhou_meta' and criado_em > now() - interval '1 hour'`);
  if ((rec[0]?.n || 0) > fs.length) return; // já avisou nesta hora
  const er = fs[0].errors?.[0] || {};
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Rota da Fluência <contato@acesso.fluencyroute.com.br>",
      to: "marcoslobao1991@gmail.com",
      subject: `⚠️ WhatsApp oficial: a Meta recusou ${fs.length} mensagem(ns) (erro ${er.code ?? "?"})`,
      html: `<p>A Meta recusou mensagens do WhatsApp oficial da Fluency Route (+55 11 95609-1942).</p><p><b>Erro ${er.code ?? "?"}:</b> ${er.title || ""}<br>${er.error_data?.details || er.message || ""}</p><p>Se for <b>131042</b> ou <b>141006</b>: é a forma de pagamento do WhatsApp (WhatsApp Manager → Configurações de pagamento), separada da conta de anúncios.</p><p>Lista: <code>select * from wa_mensagens where status='falhou_meta' order by id desc</code>. Este aviso sai no máximo 1 vez por hora.</p>`,
    }),
  });
}

export async function POST(req: Request) {
  const ev = await req.json().catch(() => ({}));
  const msgs: Msg[] = [];
  const falhas: Falha[] = [];
  let semBanco = false;
  for (const e of ev.entry || [])
    for (const c of e.changes || []) {
      const v = c.value || {};
      if (v.metadata?.phone_number_id && v.metadata.phone_number_id !== PH) continue;
      const nome = v.contacts?.[0]?.profile?.name;
      for (const m of v.messages || []) msgs.push({ ...m, nome });
      for (const s of v.statuses || []) if (s.status === "failed") falhas.push(s);
    }
  if (falhas.length) await avisaFalhas(falhas).catch((e) => console.error("[WA] aviso de falha:", e?.message));

  for (const m of msgs) {
    const tel = m.from.replace(/\D/g, "");
    let texto = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || "";
    // aluno do Fast-Track: número já ligado, ou chegando agora com o código FT- (a Manuela ouve áudio em espanhol)
    let coach = await coachPorTelefone(tel);
    if (!coach && texto) coach = await coachPorCodigo(texto, tel);
    let coachPorMail = false;
    if (!coach && texto) { coach = await coachPorEmail(texto, tel); coachPorMail = !!coach; }
    if (!texto && m.image?.id) texto = (await lerImagem(m.image.id, m.image.caption || "")) || "[mandou uma imagem que não deu pra abrir: peça pra descrever o que aparece na tela]";
    if (!texto && m.document?.id && /image/.test(m.document.mime_type || "")) texto = (await lerImagem(m.document.id, m.document.caption || "")) || "";
    if (!texto && (m.audio?.id || m.voice?.id)) texto = (await transcrever((m.audio?.id || m.voice?.id)!)) || "";
    const ehAudio = !!(m.audio?.id || m.voice?.id);
    if (!texto) texto = ehAudio ? "[mandou um áudio que não deu pra transcrever]" : `[mandou ${m.type}]`;
    // 07/12 (Marcos: campanha de RMKT "falar com a gente no WhatsApp"): a 1ª mensagem de quem clica no anúncio vem com
    // referral. A marca fica gravada no histórico e liga o MODO VENDA (ver sistema) nas próximas 14 dias desse número.
    if (m.referral?.source_type === "ad") texto = `[veio do anúncio de WhatsApp] ${texto}`;

    const ins = await fetch(`${SUPA}/rest/v1/wa_mensagens?on_conflict=wa_id`, {
      method: "POST",
      headers: { ...sb(), Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ wa_id: m.id, tel, nome: m.nome || null, direcao: "in", texto: (ehAudio ? "[áudio] " : "") + texto }),
    });
    if (!ins.ok) { semBanco = true; continue; } // 22/12: banco fora = erro no fim, a Meta reenvia (antes a mensagem se perdia calada)
    const linha = (await ins.json())[0];
    if (!linha) continue; // a Meta reenvia: duplicado

    // 27/11: a cliente mandou 3 prints + 1 texto em sequência e o bot respondeu 4 vezes, se contradizendo.
    // Agora espera uns segundos: se chegou outra mensagem do mesmo número depois desta, só a ÚLTIMA responde
    // (e ela enxerga as anteriores no histórico). Uma resposta por rajada.
    await new Promise((r) => setTimeout(r, 10000));
    const ult = await sql<{ m: number }>(`select max(id)::int m from wa_mensagens where tel='${tel}' and direcao='in'`);
    if ((ult[0]?.m || 0) > Number(linha.id)) {
      await marcar(linha.id, { status: "agrupado" });
      continue;
    }

    // trava anti-abuso (robô de banco em loop): até 60 respostas automáticas por número por hora.
    // 28/11: era 30 e contava as mensagens manuais do suporte → o Thiago (aluno real, conversa longa) bateu a trava,
    // ficou em 'revisar' sem resposta o dia todo. Agora conta só as do bot e o limite é 60.
    const n = await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='out' and wa_id is null and criado_em > now() - interval '1 hour'`);
    if ((n[0]?.n || 0) >= 60) {
      await marcar(linha.id, { status: "revisar" });
      continue;
    }

    // 27/11: negociação feita por gente (ex.: "2 acessos pelo preço de 1") — o bot NÃO responde por 24 h nesse número
    // (não conhece o combinado e contradiria). Vai pra 'revisar' = e-mail na hora pro Marcos/Claude assumirem.
    const humano = await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='out' and texto like '%[2x1 combinado pelo Claude]%' and criado_em > now() - interval '24 hours'`);
    if (humano[0]?.n) {
      await marcar(linha.id, { status: "revisar", texto: (ehAudio ? "[áudio] " : "") + texto + "\n[REVISAR: negociação manual em andamento (2x1)]" });
      continue;
    }

    // ritmo humano: lê tudo o que a pessoa mandou desde a última resposta (a rajada inteira), depois "digitando…"
    const naoLidas = await sql<{ texto: string }>(
      `select texto from wa_mensagens where tel='${tel}' and direcao='in' and id > coalesce((select max(id) from wa_mensagens where tel='${tel}' and direcao='out'), 0) order by id`,
    );
    const lido = comecaLeitura(m.id, naoLidas.map((x) => x.texto).join("\n") || texto);

    if (coach) {
      const histC = await sql<{ direcao: string; texto: string }>(
        `select direcao, texto from wa_mensagens where tel='${tel}' and id < ${Number(linha.id)} order by id desc limit 16`,
      );
      const historicoC = histC.reverse().map((h) => ({ role: (h.direcao === "in" ? "user" : "assistant") as "user" | "assistant", content: h.texto }));
      const rc = await redigirCoach(texto, coach, historicoC, m.nome);
      if (!rc.resposta) { await marcar(linha.id, { status: "revisar", comprador: true }); continue; }
      if (rc.avaliacao && coach.fastTrack) await guardaAvaliacao(coach, rc.avaliacao);
      // acabou de mandar o e-mail da compra: o link pessoal vai SEMPRE, mesmo se a Manuela não colocou
      if (coachPorMail && coach.token && !rc.resposta.includes(coach.token)) rc.resposta += `

Your app (it opens already logged in): https://fluencyroute.com.br/spanish-app.html?k=${coach.token}`;
      await pausaHumana(lido, rc.resposta);
      if (await chegouOutra(tel, Number(linha.id))) { await marcar(linha.id, { status: "agrupado", comprador: true }); continue; }
      const okC = await enviar(m.from, rc.resposta);
      await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: sb(), body: JSON.stringify({ tel, direcao: "out", texto: rc.resposta, status: okC ? "enviado" : "falhou" }) });
      // pedido de reembolso/cancelamento SEMPRE vai pra revisão (a Manuela acolhe, o Marcos fica sabendo)
      if (/refund|money back|reembols|cancel|chargeback|devolu/i.test(texto) && !negaReembolso(texto) && !/consumer\.hotmart\.com|reembolso\.kiwify/.test(rc.resposta)) rc.revisar = true, rc.motivo = rc.motivo || "pedido de reembolso";
      await marcar(linha.id, { status: rc.revisar ? "revisar" : okC ? "coach" : "revisar", comprador: true, ...(rc.revisar ? { texto: (ehAudio ? "[áudio] " : "") + texto + `\n[REVISAR coach: ${rc.motivo}]` } : {}) });
      continue;
    }

    let comprador = await porTelefone(tel);
    let em = texto.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0]?.toLowerCase();
    // 17/12 (checkup): o código da compra também prova quem é (HP... da Hotmart ou o id do pedido Kiwify). Antes só telefone e
    // e-mail: quem mandava o código recebia "mande o e-mail da compra" em loop.
    if (!comprador && !em) em = (await emailPorCodigo(texto)) || undefined;
    if (!comprador && em) comprador = await porEmail(em);
    if (!comprador && em) {
      const lt = await latamPorEmail(em);
      if (lt) {
        const pass = await senhaNova(lt.id);
        const nm = (lt.nome || "").trim().split(/s+/)[0];
        const oi = nm ? nm.charAt(0).toUpperCase() + nm.slice(1).toLowerCase() : "";
        const msg = pass
          ? `¡Hola${oi ? ", " + oi : ""}! Tu compra está confirmada y tu acceso ya está activo. Aquí van tus datos para entrar ahora mismo:

Link de la app:
https://ruta-fluency-es.vercel.app/manu?lang=es

Correo: ${lt.email}
Contraseña: ${pass}

Abre el link, escribe tu correo y esa contraseña, y listo. Guarda este mensaje para la próxima vez.`
          : "";
        if (msg) {
          await pausaHumana(lido, msg);
          const okL = await enviar(m.from, msg);
          await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: sb(), body: JSON.stringify({ tel, direcao: "out", texto: pass ? msg.replace(pass, "[senha enviada]") : msg, status: okL ? "enviado" : "falhou" }) });
          await marcar(linha.id, { status: okL ? "respondido" : "revisar", comprador: true });
          continue;
        }
      }
    }

    // ═══ 29/11/2026 (Marcos): IA do atendimento BR DESLIGADA. "O bot começou a foder o rolê": entrega só por e-mail e
    // WhatsApp (link que já entra logado) e resposta de gente. Quem escreve recebe UMA resposta fixa (no máximo 1 a cada
    // 12 h por número) e a conversa cai na fila (status 'revisar' = e-mail na hora). A Manuela coach do espanhol (acima)
    // não muda. 03/12 (Marcos: "claro que as coisas que sabemos tem que entrar no bot"): IA RELIGADA com o Claude Opus 5.5
    // e os casos conhecidos no prompt. A resposta fixa abaixo só volta com BOT_IA_BR=0 na Vercel.
    if (process.env.BOT_IA_BR === "0") {
      // 01/12/2026 (Marcos: "resolve o wpp... faz direito"): a fixa mandava o link de novo pra quem só agradecia ("Muito obrigada",
      // "Perfeito", "Tá tudo bem") logo depois de a equipe responder, e mandou 3x pra mesma aluna em 2 min (texto + print juntos).
      // Agora: (1) QUALQUER mensagem nossa nas últimas 12 h (fixa ou manual da equipe) segura a fixa; (2) agradecimento/fechamento
      // nunca recebe fixa; (3) e-mail lido de dentro de um PRINT não conta como "mandou o e-mail"; (4) a fixa é gravada ANTES do
      // envio e reconferida depois da pausa, então duas mensagens simultâneas não mandam duas fixas.
      const ehPrint = /^\[(print|mandou)/i.test(texto);
      const saudacao = /^\s*(oi+|ol[áa]|bom dia|boa tarde|boa noite)[\s!.,]*$/i.test(texto); // 1º contato: continua recebendo a fixa
      const fechamento = /^\s*(ok|okay|obrigad[oa]|muito obrigad[oa]|valeu|blz|beleza|perfeito|show|top|certo|entendi|sim|tudo bem|tá tudo bem|ta tudo bem|ótimo|otimo|maravilha|deu certo|consegui|👍|🙏|❤️|😊)[\s!.,]*$/i.test(texto)
        || /^\[mandou reaction\]$/i.test(texto.trim())
        || (/obrigad|valeu|agrade[cç]/i.test(texto) && texto.length < 90 && !/\?/.test(texto));
      const soCortesia = saudacao || fechamento;
      const jaNossa = await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='out' and status not in ('falhou','falhou_meta') and criado_em > now() - interval '12 hours'`);
      const mudouDeEstado = !!(comprador && em && !ehPrint); // acabou de DIGITAR o e-mail da compra: agora dá pra mandar o link
      if ((!jaNossa[0]?.n && !fechamento) || mudouDeEstado) {
        const es = /[¿¡]|\b(hola|gracias|correo|compr[eé]|tengo|puedo|quiero|buenas|ayuda)\b/i.test(texto);
        const nm = (comprador?.nome || "").trim().split(/\s+/)[0];
        const oi = nm ? nm.charAt(0).toUpperCase() + nm.slice(1).toLowerCase() : "";
        let fixa: string;
        if (es) {
          fixa = `¡Hola! Recibimos tu mensaje 💜\n\nTu app abre aquí: https://ruta-fluency-es.vercel.app/manu?lang=es\n\nSi necesitas algo más, cuéntanos por aquí: nuestro equipo te responde personalmente en menos de 24 horas.`;
        } else if (comprador) {
          fixa = `Oi${oi ? ", " + oi : ""}! Recebi a sua mensagem 😊\n\nO seu app abre por este link, já logado, sem senha:\nhttps://fluencyroute.com.br/acesso?email=${encodeURIComponent(comprador.email)}&auto=1\n\nSe precisar de mais alguma coisa, é só contar aqui: a nossa equipe te responde pessoalmente em até 24 horas.`;
        } else {
          fixa = `Oi! Recebi a sua mensagem 😊\n\nSe você já é aluno, me manda o e-mail que usou na compra e eu te envio o link do seu app na hora.\n\nPra qualquer outra coisa, é só contar aqui: a nossa equipe te responde pessoalmente em até 24 horas.`;
        }
        // grava ANTES de enviar (reserva) e reconfere depois da pausa: se outra mensagem simultânea reservou primeiro, esta desiste
        const rsv = await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: { ...sb(), Prefer: "return=representation" }, body: JSON.stringify({ tel, direcao: "out", texto: fixa, status: "fixa" }) }).then((r) => r.json()).catch(() => []);
        const meuId = Array.isArray(rsv) && rsv[0]?.id ? Number(rsv[0].id) : 0;
        await pausaHumana(lido, fixa);
        const antes = meuId ? await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='out' and status='fixa' and id < ${meuId} and criado_em > now() - interval '2 minutes'`) : [];
        if (meuId && antes[0]?.n && !mudouDeEstado) {
          await fetch(`${SUPA}/rest/v1/wa_mensagens?id=eq.${meuId}`, { method: "DELETE", headers: sb() }).catch(() => null);
        } else {
          const okF = await enviar(m.from, fixa);
          if (!okF && meuId) await fetch(`${SUPA}/rest/v1/wa_mensagens?id=eq.${meuId}`, { method: "PATCH", headers: sb(), body: JSON.stringify({ status: "falhou" }) }).catch(() => null);
        }
      }
      // só "oi/obrigado/perfeito" sem pedido nenhum não precisa acordar ninguém; o resto vai pra fila
      await marcar(linha.id, { status: soCortesia || mudouDeEstado ? "fixa_in" : "revisar", comprador: !!comprador });
      continue;
    }

    // 04/12 (caso Cláudio): reação ou figurinha sozinha não pede resposta. Antes a IA voltava vazia e caía na "Recebi! Já estou
    // verificando", prometendo um retorno que ninguém ia dar, e ainda mandava e-mail de revisar pro Marcos.
    if (/^\[mandou (reaction|sticker)\]$/i.test(texto.trim())) { await marcar(linha.id, { status: "fixa_in", comprador: !!comprador }); continue; }

    const hist = await sql<{ direcao: string; texto: string }>(
      `select direcao, texto from wa_mensagens where tel='${tel}' and id < ${Number(linha.id)} order by id desc limit 40`, // 09/12: 12 cortava a conversa do rapaz dos EUA (12 áudios)
    );
    const historico = hist.reverse().map((h) => ({ role: (h.direcao === "in" ? "user" : "assistant") as "user" | "assistant", content: h.texto }));
    const veioAnuncio = !comprador && (texto.includes("[veio do anúncio de WhatsApp]") || !!(await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='in' and texto like '[veio do anúncio de WhatsApp]%' and criado_em > now() - interval '14 days'`))[0]?.n);
    // 07/12: o anúncio de WhatsApp pegou gente da África e do Paquistão (público mundial), e a 1ª mensagem é o texto
    // PRONTO do WhatsApp no idioma do celular. A IA conversava em inglês e chegou a oferecer "ensinar português".
    // Regra fixa, sem IA: texto pronto em inglês = pergunta o idioma; quem responde em inglês = recusa gentil 1 vez.
    if (veioAnuncio) {
      const proprio = texto.replace("[veio do anúncio de WhatsApp]", "").trim();
      const prontoEN = /^hello!? can i get more info on this\??$/i.test(proprio);
      const ptEs = /[ãõçáéíóúâêôñ¿¡]|\b(sim|n[aã]o|quero|falo|eu|voc[eê]|oi|ol[aá]|tudo|s[ií]|hablo|quiero|espa[nñ]ol|portugu[eê]s|hola|gracias|bom|buen[oa]s?|por favor|obrigad[oa])\b/i.test(proprio);
      const ingles = !ptEs && /\b(the|and|you|yes|no|can|want|learn|speak|speaking|english|please|what|how|i|my|me|is|are|do|don't|understand)\b/i.test(proprio);
      // 09/12 (casos "No pix" e "no Zoom"): o "no" do português batia como inglês NO MEIO da conversa e a recusa saía pra
      // quem estava fechando a compra. A recusa só vale antes da conversa começar (nenhuma resposta nossa além da pergunta do idioma).
      const jaConversou = hist.some((h) => h.direcao === "out" && !h.texto.startsWith("Oi! Você fala português?") && !h.texto.startsWith("This program is for Portuguese and Spanish speakers"));
      let fixo = "";
      // 09/12 (Marcos): pediu informação = responde o que ela pediu, sem entrevistar. Texto fixo dele.
      const prontoPT = /^ol[aá]!? posso ter mais informa[cç][oõ]es sobre isso??$/i.test(proprio);
      const prontoES = /^¡?hola!? ¿?puedo obtener m[aá]s informaci[oó]n sobre esto??$/i.test(proprio);
      if (prontoPT && !jaConversou) fixo = "Claro, pode sim! Você já chegou a ver o vídeo de demonstração do aplicativo? Ficou alguma dúvida?";
      else if (prontoES && !jaConversou) fixo = "¡Claro que sí! ¿Ya viste el video de demostración de la app? ¿Te quedó alguna duda?";
      else if (prontoEN && !jaConversou) fixo = "Oi! Você fala português? / ¡Hola! ¿Hablas español? / Hi! Do you speak Portuguese or Spanish?";
      else if (!prontoEN && !jaConversou && ingles) {
        if (hist.some((h) => h.direcao === "out" && /This program is for Portuguese and Spanish speakers/.test(h.texto))) { await marcar(linha.id, { status: "ignorado_idioma" }); continue; }
        fixo = "This program is for Portuguese and Spanish speakers who want to learn English, so it wouldn't be a fit for you. Thanks for reaching out!";
      }
      if (fixo) {
        const okI = await enviar(m.from, fixo);
        await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: sb(), body: JSON.stringify({ tel, direcao: "out", texto: fixo, status: okI ? "enviado" : "falhou" }) });
        await marcar(linha.id, { status: "fixa_in", comprador: false });
        continue;
      }
    }
    // 09/12: recebeu o Ebook da Fluência pelo WhatsApp (cadastro ou compra) e não é aluno → modo ebook (diagnóstico humano → app → aula)
    const ebook = comprador ? "" : await ebookDe(tel);
    if (ebook && !historico.some((h) => h.role === "assistant" && h.content.startsWith("[ebook enviado"))) historico.unshift({ role: "assistant", content: await ebookMsg(tel) });
    // 11/12 (Marcos: "o que a gente tem que ligar é um atendente vendedor"): quem respondeu a mensagem de recuperação
    // (carrinho abandonado, cartão recusado, pix não pago) nos últimos 7 dias e não comprou vai pro VENDEDOR, não pro atendente.
    // Antes 21 de 122 carrinhos responderam e caíram no atendimento genérico (1 venda recuperada em 15 dias).
    const rec = comprador ? null : await recuperacaoDe(tel);
    if (rec && !historico.some((h) => h.role === "assistant" && h.content.startsWith("[recuperação"))) historico.unshift({ role: "assistant", content: rec.msg });
    // 22/12: bug já registrado e ninguém respondeu à mão depois → o robô não fica repetindo "vou ver"
    const bugAberto = !!comprador && !!(await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='in' and status='revisar' and texto ~* '\\[REVISAR: *bug' and criado_em > now() - interval '48 hours'
      and id > coalesce((select max(id) from wa_mensagens where tel='${tel}' and status='enviado_manual'), 0)`))[0]?.n;
    let { resposta, revisar, motivo, ignorar, vitalicio, bug, aguardar } = await redigir(texto, comprador, historico, veioAnuncio, ebook, rec, bugAberto);
    if (aguardar) { await marcar(linha.id, { status: "revisar", comprador: true, texto: (ehAudio ? "[áudio] " : "") + texto + `\n[REVISAR: ${motivo}]` }); continue; }
    if (ignorar) { await marcar(linha.id, { status: "ignorado_robo" }); continue; } // robô de outra empresa
    // 27/11: reembolso/cancelamento SEMPRE vai pra revisão também aqui (o bot acolhe e resolve o motivo, o Marcos fica sabendo na hora)
    if (/reembols|cancel|devolu|estorno|chargeback/i.test(texto) && !negaReembolso(texto) && !/reembolso\.kiwify|consumer\.hotmart\.com/.test(resposta || "")) { revisar = true; motivo = motivo || "pedido de reembolso"; }
    // 07/12 (Marcos: "manda o link de reembolso, você mesmo pode fazer"): link de autoatendimento mandado = resolvido, não vai pra revisão
    if (/reembolso\.kiwify|consumer\.hotmart\.com/.test(resposta || "")) revisar = false;
    if (!resposta) {
      // 28/11: nunca deixar a pessoa no vácuo — se a IA falhar, avisa que recebeu e vai pra revisão (e-mail na hora)
      const espera = /[¿¡]|\b(hola|gracias|correo|compr[eé]|tengo|puedo|quiero)\b/i.test(texto) ? "¡Recibido! Ya lo estoy revisando y te respondo en un momento." : "Recebi! Já estou verificando aqui e te respondo em instantes.";
      const okE = await enviar(m.from, espera);
      await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: sb(), body: JSON.stringify({ tel, direcao: "out", texto: espera, status: okE ? "enviado" : "falhou" }) });
      await marcar(linha.id, { status: "revisar", comprador: !!comprador });
      continue;
    }

    // dados de acesso: só na 1ª vez da conversa, e só pra comprador que não entrou ou que fala de acesso
    let extra = "";
    const jaMandou = hist.some((h) => h.direcao === "out" && /Senha nova:/.test(h.texto));
    // 26/11 Marcos: atendimento normal. Dados de acesso só quando a pessoa FALA de acesso, nunca no "oi".
    const falaDeAcesso = /acess|entrar|login|senha|app\b|aplicativo|aula|kiwify|link|n[aã]o consigo|n[aã]o recebi|n[aã]o abre|abrir|carreg|trav|\[print\]/i.test(texto.replace("[veio do anúncio de WhatsApp]", "")) || !!em; // 03/12: mandou só o e-mail da compra = quer o acesso
    // 27/11: 2 compradores travaram numa tela de login pedindo SENHA (o link abre a conta só no navegador do WhatsApp;
    // no Safari/Chrome o app pede e-mail+senha). O bot mandava a senha escondida no fim e ainda dizia "não precisa de senha".
    // Agora: falou de senha/login → senha nova, e a resposta inteira vira e-mail + senha em destaque (sem texto do modelo contradizendo).
    // 22/12: print de quem já está DENTRO do app virava senha nova (e derrubava a sessão). Bug não é pedido de acesso.
    const pedeSenha = !bug && /senha|login|pede.*(e-?mail|cadastr)/i.test(texto) && !/j[aá] (entrei|consegui|acessei|loguei)|consegui entrar|entrei no (app|aplicativo)|cadastrei|troquei a senha|criei (uma )?senha/i.test(texto);
    let final = resposta;
    // senha mandada há menos de 30 min: NÃO troca (a pessoa pode estar digitando a anterior); só aponta pra ela
    let senhaRecente = comprador && pedeSenha
      ? (await sql<{ n: number }>(`select count(*)::int n from wa_mensagens where tel='${tel}' and direcao='out' and texto like '%Senha nova:%' and criado_em > now() - interval '30 minutes'`))[0]?.n
      : 0;
    // 29/11 (Sanny/João): mensagens em rajada rodavam 2 respostas no MESMO segundo, cada uma criava uma senha
    // e a 2ª apagava a 1ª → "senha errada". Trava atômica: wa_id é único, só quem gravar a trava gera senha.
    if (comprador && pedeSenha && !senhaRecente) {
      const trava = await fetch(`${SUPA}/rest/v1/wa_mensagens`, {
        method: "POST", headers: sb(),
        body: JSON.stringify({ wa_id: `trava-senha-${tel}-${Math.floor(Date.now() / 1800000)}`, tel, direcao: "out", texto: "[trava: senha nova gerada nesta janela de 30 min]", status: "trava" }),
      });
      if (!trava.ok) senhaRecente = 1;
    }
    if (comprador && pedeSenha && senhaRecente) {
      final = `Use a senha que eu te mandei logo acima, junto com o e-mail ${comprador.email} (copia e cola, ela tem 8 letras e números). Se aparecer alguma mensagem de erro depois de tocar em Entrar, me manda o print que eu resolvo.`;
    } else if (comprador && pedeSenha) {
      const pass = await senhaNova(comprador.id);
      if (pass) {
        const nm = (comprador.nome || "").trim().split(/\s+/)[0];
        final =
          `${nm ? nm + ", " : ""}na tela que pede e-mail e senha, digita exatamente isto:\n\nE-mail: ${comprador.email}\nSenha: ${pass}\n\nE toca em *Entrar*. Vale pro app de séries (Listening e Shadowing) e pro bônus Inglês Cantado.` +
          `\n\nDepois de entrar, adiciona na tela de início (Android: 3 pontinhos > "Adicionar à tela inicial"; iPhone: compartilhar > "Adicionar à Tela de Início"). Aí você entra direto sempre.\n\nMe fala se entrou?\n\nSenha nova: (enviada)`;
      }
    } else if (comprador && !jaMandou && falaDeAcesso && !bug) {
      const pass = await senhaNova(comprador.id);
      extra =
        // 27/11: compradores diziam "não abre" depois de digitar o e-mail. Link de 1 toque (o mesmo do e-mail de backup) entra direto.
        `\n\n*App Friends (celular), é só tocar:* https://fluencyroute.com.br/acesso?email=${encodeURIComponent(comprador.email)}&auto=1\nSe abrir estranho dentro do WhatsApp: 3 pontinhos > Abrir no Chrome/Safari.` +
        (pass ? `\n\n*Se alguma tela pedir e-mail e senha:*\nE-mail: ${comprador.email}\nSenha: ${pass}\nSenha nova: (enviada)` : "") +
        `\n\n*Essential Musics (bônus, mesmo login):* https://app.fluencyroute.com.br/?cantado=1` +
        `\n\n*Aulas completas (versão anterior):* ${KIWIFY}`;
      final = resposta + extra;
    }
    // 11/12 (Marcos: "mensagens espaçadas, velocidadezinha de leitura, nada de textão"): o vendedor manda em bolhas.
    // Cada bloco separado por linha em branco vira uma mensagem, com "digitando..." e tempo de digitação entre elas.
    const bolhas = !comprador && !extra ? final.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean) : [final];
    const partes = bolhas.length > 4 ? [...bolhas.slice(0, 3), bolhas.slice(3).join("\n\n")] : bolhas;
    await pausaHumana(lido, partes[0]);
    if (await chegouOutra(tel, Number(linha.id))) { await marcar(linha.id, { status: "agrupado", comprador: !!comprador }); continue; }
    let ok = await enviar(m.from, partes[0]);
    for (const p of partes.slice(1)) {
      if (!ok) break;
      await dorme(900 + Math.random() * 700);
      await lidaEDigitando(m.id);
      await dorme(entre(p.length * 45, 2200, 9000));
      ok = await enviar(m.from, p);
    }
    await fetch(`${SUPA}/rest/v1/wa_mensagens`, {
      method: "POST",
      headers: sb(),
      body: JSON.stringify({ tel, direcao: "out", texto: final, status: ok ? "enviado" : "falhou" }),
    });
    // 09/12: o vendedor prometeu vitalício pelo preço do anual. Esta marca faz o kiwify-webhook criar a assinatura
    // lifetime quando este número comprar (casa pelos 8 últimos dígitos, vale 30 dias).
    if (ok && vitalicio) await fetch(`${SUPA}/rest/v1/wa_mensagens`, { method: "POST", headers: sb(), body: JSON.stringify({ tel, direcao: "out", texto: "[vitalício prometido pelo vendedor: comprando o anual, a conta entra vitalícia]", status: "nota" }) });
    await marcar(linha.id, {
      status: revisar ? "revisar" : ok ? (comprador ? "respondido" : "respondido_lead") : "revisar",
      comprador: !!comprador,
      ...(revisar ? { texto: (ehAudio ? "[áudio] " : "") + texto + `\n[REVISAR: ${motivo}]` } : {}),
    });
  }
  if (semBanco) return NextResponse.json({ error: "banco" }, { status: 503 });
  return NextResponse.json({ ok: true });
}
