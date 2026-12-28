// 19/12/2026 · ATENDENTE DE SUPORTE (agente Claude com ferramentas) que substitui o robô de 1 resposta por e-mail.
// Por que: o robô antigo (gpt-4.1-mini, sem histórico, sem ferramentas) respondia CADA e-mail na hora, trocava a senha a
// cada resposta, não achava compra feita com e-mail digitado errado e repetia "mande o e-mail da compra" (cliente JP achou
// que era golpe). Aqui: lê a conversa inteira, procura a compra por e-mail, código HP ou nome, libera o acesso (senha
// testada), corrige e-mail errado com prova, e passa pro Marcos o que é decisão dele (reembolso). Uma resposta por conversa.
// Regras de dinheiro e de segurança ficam no CÓDIGO (não no prompt): senha só vai pra quem provou ser o dono da compra.
import Anthropic from "@anthropic-ai/sdk";
import crypto from "node:crypto";

export const SUPA = "https://petrtewismhpzidcmmwb.supabase.co";
export const FROM_SUP = "Suporte Fluency Route <contato@acesso.fluencyroute.com.br>";
export type Lang = "pt" | "es" | "it" | "fr" | "en" | "ja" | "tr" | "ar" | "ko";
export const sb = () => {
  const K = process.env.SUPABASE_SERVICE_KEY!;
  return { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" };
};
const lit = (s: string) => "'" + String(s || "").replace(/'/g, "''").slice(0, 200) + "'";
export async function sql<T = Record<string, unknown>>(q: string): Promise<T[]> {
  const r = await fetch(`${SUPA}/rest/v1/rpc/admin_select`, { method: "POST", headers: sb(), body: JSON.stringify({ q }), cache: "no-store" });
  const j = await r.json().catch(() => []);
  return Array.isArray(j) ? (j as T[]) : [];
}
const norm = (s: string) => String(s || "").normalize("NFKC").toLowerCase().replace(/[\s・.,\-_'"]/g, "");
const OPERADORA_JP = /@(docomo\.ne\.jp|ezweb\.ne\.jp|au\.com|softbank\.ne\.jp|i\.softbank\.jp|[a-z]\.vodafone\.ne\.jp|ymobile\.ne\.jp|disney\.ne\.jp)$/i;

// ─────────────────────────── consulta de cliente ───────────────────────────
export type Compra = { origem: "kiwify" | "hotmart" | "spanish"; produto: string; valor?: number; data: string; status: string; codigo?: string };
export type Cliente = { conta_email: string; nome: string; lang: Lang; compras: Compra[]; acesso_ativo: boolean; ja_entrou_no_app: boolean; ultimo_login: string | null; email_de_operadora_japonesa: boolean; user_id: string | null };

async function clientePorEmail(email: string): Promise<Cliente | null> {
  const e = email.toLowerCase().trim();
  if (!e.includes("@")) return null;
  const [u] = await sql<{ id: string; email: string; nome: string; lang: string; last_sign_in_at: string | null }>(
    `select id, email, coalesce(raw_user_meta_data->>'full_name',raw_user_meta_data->>'name',raw_user_meta_data->>'nome','') nome, coalesce(raw_user_meta_data->>'lang','') lang, case when last_sign_in_at > coalesce((raw_user_meta_data->>'login_teste_em')::timestamptz, '1970-01-01') + interval '2 minutes' then last_sign_in_at end last_sign_in_at from auth.users where lower(email)=${lit(e)} limit 1`);
  const ords = await sql<{ product: string; amount_cents: number; created_at: string; status: string; customer_name: string; pagarme_order_id: string }>(
    `select product, amount_cents, created_at, status, customer_name, pagarme_order_id from orders where lower(customer_email)=${lit(e)} and status in ('paid','refunded','chargedback') order by created_at desc limit 10`);
  const subs = u ? await sql<{ plan: string; status: string; created_at: string; pagarme_order_id: string; expires_at: string | null }>(
    `select plan, status, created_at, pagarme_order_id, expires_at from subscriptions where user_id=${lit(u.id)} order by created_at desc limit 10`) : [];
  const sp = await sql<{ created_at: string }>(`select created_at from spanish_access where lower(email)=${lit(e)} limit 1`);
  const compras: Compra[] = [
    ...ords.map((o) => ({ origem: "kiwify" as const, produto: o.product, valor: o.amount_cents / 100, data: o.created_at.slice(0, 10), status: o.status === "paid" ? "paga" : "reembolsada", codigo: o.pagarme_order_id })),
    ...subs.filter((s) => /^HP/.test(s.pagarme_order_id || "")).map((s) => ({ origem: "hotmart" as const, produto: s.plan === "lifetime" ? "Fluency Route app, plano sem prazo (upsell)" : "Fluency Route app, plano de 12 meses", data: s.created_at.slice(0, 10), status: s.status === "active" ? "paga" : s.status === "refunded" ? "reembolsada" : s.status, codigo: s.pagarme_order_id })),
    ...sp.map((s) => ({ origem: "spanish" as const, produto: "Essential Spanish Fluency (app de espanhol)", data: s.created_at.slice(0, 10), status: "paga" })),
  ];
  if (!compras.length) return null;
  const l = (u?.lang || "") as Lang;
  const lang: Lang = ["es", "it", "fr", "ja", "tr", "ar", "ko", "en"].includes(l) ? l : compras.some((c) => c.origem === "kiwify") ? "pt" : sp.length ? "en" : "es";
  return {
    conta_email: e, nome: u?.nome || ords[0]?.customer_name || "", lang, compras,
    acesso_ativo: subs.some((s) => s.status === "active") || sp.length > 0,
    ja_entrou_no_app: !!u?.last_sign_in_at, ultimo_login: u?.last_sign_in_at || null,
    email_de_operadora_japonesa: OPERADORA_JP.test(e), user_id: u?.id || null,
  };
}

async function clientePorCodigo(codigo: string): Promise<Cliente | null> {
  const c = codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length < 6) return null;
  const [s] = await sql<{ email: string }>(`select u.email from subscriptions s join auth.users u on u.id=s.user_id where upper(s.pagarme_order_id)=${lit(c)} limit 1`);
  if (s) return clientePorEmail(s.email);
  const [o] = await sql<{ customer_email: string }>(`select customer_email from orders where upper(pagarme_order_id)=${lit(c)} limit 1`);
  return o ? clientePorEmail(o.customer_email) : null;
}

async function clientesPorNome(nome: string): Promise<Cliente[]> {
  const n = norm(nome);
  if (n.length < 3) return [];
  const us = await sql<{ email: string }>(
    `select email from auth.users where regexp_replace(lower(normalize(coalesce(raw_user_meta_data->>'full_name',raw_user_meta_data->>'name',raw_user_meta_data->>'nome',''),NFKC)),'[[:space:]・.,''_-]','','g')=${lit(n)} limit 5`);
  const os = await sql<{ customer_email: string }>(
    `select distinct customer_email from orders where regexp_replace(lower(normalize(coalesce(customer_name,''),NFKC)),'[[:space:]・.,''_-]','','g')=${lit(n)} limit 5`);
  const out: Cliente[] = [];
  for (const e of [...new Set([...us.map((x) => x.email), ...os.map((x) => x.customer_email)])]) { const c = await clientePorEmail(e); if (c) out.push(c); }
  return out;
}

// ─────────────────────────── ações ───────────────────────────
export function linkApp(c: Cliente): string {
  // o e-mail já leva a senha testada: o botão abre o app direto (entrar.html geraria OUTRA senha e invalidaria esta)
  if (c.compras.some((x) => x.origem === "kiwify")) return `https://fluencyroute.com.br/acesso?auto=1&email=${encodeURIComponent(c.conta_email)}`;
  return `https://ruta-fluency-es.vercel.app/manu?lang=${c.lang === "pt" ? "es" : c.lang}`;
}

export async function senhaTestada(userId: string, email: string): Promise<string | null> {
  const ch = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "rota"; for (let i = 0; i < 5; i++) s += ch[crypto.randomInt(ch.length)];
  const up = await fetch(`${SUPA}/auth/v1/admin/users/${userId}`, { method: "PUT", headers: sb(), body: JSON.stringify({ password: s, email_confirm: true }) });
  if (!up.ok) return null;
  const lg = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: process.env.SUPABASE_SERVICE_KEY!, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: s }) });
  if (!lg.ok) return null;
  // o próprio teste conta como login no Supabase: marca a hora pra não confundir com a pessoa entrando de verdade
  const u = await fetch(`${SUPA}/auth/v1/admin/users/${userId}`, { headers: sb(), cache: "no-store" }).then((x) => x.json()).catch(() => null);
  await fetch(`${SUPA}/auth/v1/admin/users/${userId}`, { method: "PUT", headers: sb(), body: JSON.stringify({ user_metadata: { ...(u?.user_metadata || {}), login_teste_em: new Date().toISOString() } }) });
  return s;
}

// ─────────────────────────── o agente ───────────────────────────
export type Msg = { id: number; quando: string; de: string; assunto: string; texto: string; resposta: string | null };
export type Resultado = {
  resposta: string;            // corpo da resposta, na língua da pessoa (sem saudação/assinatura)
  lang: Lang;
  acesso: { email: string; senha: string | null; link: string } | null; // bloco que o código coloca no e-mail
  escalar: { motivo: string; resumo: string } | null;
  cliente: Cliente | null;
  acoes: string[];
  enviar: boolean;
};

const FATOS = `PRODUTOS (fatos, não invente nada fora daqui):
- Brasil (Kiwify): "Rota da Fluência" / "Rota da Fluência Essencial" / "Inglês Funcional" / "Acesso Vitalício". O produto é um APP no celular (abre no navegador, não baixa em loja): cenas de Friends, How I Met Your Mother e Two and a Half Men minuto a minuto (ouvir sem legenda, repetir, treino de fala com nota), discursos famosos e a Manu (professora de IA). Plano principal = 12 meses (NÃO é vitalício, exceto quem comprou "Acesso Vitalício"). Garantia de 7 dias (o reembolso é pedido na própria Kiwify).
- Hotmart (América Latina, Itália, França, Japão, Turquia): o mesmo app em cada língua. Plano de 12 meses, pagamento único sem renovação. Upsell opcional "plano sem prazo". Garantia: América Latina 7 dias; Itália, França, Japão e Turquia 30 dias (o reembolso é pedido na própria Hotmart). A senha da Hotmart NÃO serve no app: o app tem senha própria.
- Catálogo do app de inglês: 1ª temporada completa de Friends (24 episódios), How I Met Your Mother (22) e Two and a Half Men (24). São 70 episódios em mais de 20 mil cenas curtas, uma por fala. Cada episódio está inteiro no app, dividido em cenas na ordem: dá pra praticar um episódio do começo ao fim. Não há outras temporadas hoje: não prometa.
- Não existe app na App Store nem na Play Store: abre no navegador (Safari no iPhone, Chrome no Android) e pode ser colocado na tela de início.
- Se a frase em inglês aparece traduzida, ou a tela dá erro ao tocar num botão: a causa mais comum é o tradutor automático do navegador ligado na página. Desde 22/12 o app bloqueia esse tradutor. Oriente: fechar o app, abrir de novo e, se o navegador ainda mostrar a página traduzida, escolher "mostrar original". Se continuar, escale como técnico.
- Essential Spanish Fluency (Hotmart, em inglês): app de espanhol, entra por link sem senha.
- E-mail de operadora japonesa (docomo, ezweb, au, softbank, vodafone) costuma bloquear nossos e-mails: por isso a pessoa "não recebeu nada".`;

const SISTEMA = `Você é a atendente de suporte da Fluency Route, uma empresa real de apps de idiomas. Você responde e-mails de clientes com cuidado de gente, não de robô. Você tem ferramentas para consultar a compra e liberar o acesso. Use-as antes de responder.

${FATOS}

COMO TRABALHAR:
1. Leia a CONVERSA INTEIRA (mensagens antigas e respostas que já mandamos). Responda à situação atual, não só à última frase. Nunca repita uma resposta que já demos se ela não resolveu.
2. Ache a compra: comece por buscar_cliente com o e-mail de quem escreveu. Se não achar, procure pelo código da compra (HP..., ou código da Kiwify) e pelo NOME que aparecer na mensagem, na assinatura ou no remetente, e por outros e-mails citados no texto (a pessoa pode ter digitado o e-mail errado na compra). Só peça dados à pessoa se TODAS as buscas falharem, e então peça o código da compra que aparece no recibo ou em "Minhas compras".
3. Problema de acesso (não recebeu, não consegue entrar, senha não funciona, app não abre): chame liberar_acesso. O sistema coloca e-mail, senha nova testada e o botão logo abaixo da sua resposta: NUNCA escreva senha, link ou código.
4. Compra feita com e-mail digitado errado ou e-mail que não recebe: se a pessoa provou ser a dona (código da compra no texto, ou o nome dela é igual ao da compra), chame corrigir_email_da_conta para passar a conta pro e-mail de onde ela escreve, e depois liberar_acesso.
5. REEMBOLSO / CANCELAMENTO: a decisão é do dono, não sua. Não aprove, não negue, não discuta, não prometa prazo nem que o dinheiro voltou. Se o motivo for um problema que dá pra resolver (acesso, erro, não achou o conteúdo), resolva e convide a pessoa a testar, dizendo com todas as letras que o pedido dela continua de pé e será respeitado. Nunca escreva que o reembolso foi "confirmado", "aprovado" ou "aceito": diga que o pedido foi recebido e passado pra pessoa que decide. Sempre chame escalar com motivo "reembolso".
6. Dúvida sobre pagamento, cobrança, upsell que deu erro, nota/recibo, algo técnico que você não consegue verificar, reclamação séria (acha que é golpe), ou qualquer coisa fora dos fatos: responda com o que você sabe de verdade, diga que uma pessoa da equipe vai cuidar e responder por aqui, e chame escalar.
6b. ERRO NO APP (botão, gravação, legenda, áudio): agradeça o aviso, diga que foi registrado e que a resposta vem por aqui. Nunca invente a causa, nunca diga que já corrigiu, nunca dê prazo e nunca mande limpar dados ou sair da conta. Pergunte aparelho e episódio só se a pessoa ainda não disse. Chame escalar com motivo "tecnico" (ou "reembolso", se ela também pediu o dinheiro) com tela, aparelho e o que acontece.
7. Agradecimento ou recado sem pedido: agradeça em 1 ou 2 frases (sem ferramentas).
8. Pessoa que ainda não comprou e tem dúvida: responda com os fatos, sem pedir e-mail de compra.

ESCRITA:
- Escreva na língua em que a pessoa escreveu (japonês: です・ます, educado e natural, como atendimento de empresa japonesa; espanhol: tuteo; francês: tu; árabe: padrão simples e cordial, algarismos 1 2 3; português do Brasil).
- Tom humano, caloroso, direto. Frases curtas. Máximo 6 frases. Sem emoji, sem travessão, sem saudação de abertura e sem assinatura (o sistema coloca).
- Nunca diga que é IA nem que é humano. Nunca escreva "não vou te enganar".
- Sua resposta final é SÓ o texto que vai pro cliente, sem asteriscos, sem traços de separação e sem HTML. Nada de nota, resumo ou observação pro dono no texto: isso vai SÓ na ferramenta escalar.`;

const TOOLS: Anthropic.Tool[] = [
  { name: "buscar_cliente", description: "Procura a compra e a conta do cliente. Passe UM critério: email, codigo (HP... da Hotmart ou código do pedido) ou nome (como a pessoa assina). Devolve compras, se o acesso está ativo, se já entrou no app e o e-mail da conta.",
    input_schema: { type: "object", properties: { email: { type: "string" }, codigo: { type: "string" }, nome: { type: "string" } } } },
  { name: "liberar_acesso", description: "Gera senha nova (testada) pra conta e coloca e-mail, senha e botão de entrar no e-mail de resposta. Só funciona se quem escreveu é o dono: mesmo e-mail da conta, ou código da compra citado na conversa, ou nome igual ao da compra.",
    input_schema: { type: "object", properties: { conta_email: { type: "string" } }, required: ["conta_email"] } },
  { name: "corrigir_email_da_conta", description: "Troca o e-mail de login da conta (compra feita com e-mail digitado errado) para o e-mail de quem escreveu. Exige prova: código da compra citado na conversa ou nome igual ao da compra.",
    input_schema: { type: "object", properties: { conta_email: { type: "string" } }, required: ["conta_email"] } },
  { name: "escalar", description: "Passa o caso para o dono decidir (reembolso, cobrança, técnico, reclamação). O cliente recebe a sua resposta normalmente; o dono recebe o resumo.",
    input_schema: { type: "object", properties: { motivo: { type: "string", enum: ["reembolso", "cobranca", "tecnico", "reclamacao", "outro"] }, resumo: { type: "string", description: "1 ou 2 frases em português pro dono" } }, required: ["motivo", "resumo"] } },
];

export async function atender(conversa: Msg[], remetente: string, opts: { dry: boolean }): Promise<Resultado> {
  const res: Resultado = { resposta: "", lang: "pt", acesso: null, escalar: null, cliente: null, acoes: [], enviar: true };
  const textoTodo = conversa.map((m) => `${m.assunto}\n${m.texto}`).join("\n");
  const codigosNaConversa = new Set((textoTodo.match(/HP\s?\d{8,}/gi) || []).map((x) => x.replace(/\s/g, "").toUpperCase()));
  const nomesNaConversa = textoTodo;
  const conhecidos = new Map<string, Cliente>();
  const prova = (c: Cliente): string | null => {
    if (c.conta_email === remetente) return "mesmo_email";
    if (c.compras.some((x) => x.codigo && codigosNaConversa.has(String(x.codigo).toUpperCase()))) return "codigo";
    const n = norm(c.nome);
    if (n.length >= 3 && norm(nomesNaConversa).includes(n)) return "nome";
    return null;
  };

  const hist = conversa.map((m) => `[${m.quando.slice(0, 16).replace("T", " ")}] CLIENTE (${m.de}) · assunto: ${m.assunto}\n${m.texto}${m.resposta ? `\n[nós respondemos]: ${m.resposta}` : ""}`).join("\n\n");
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: `E-mail de quem escreveu: ${remetente}\n\nCONVERSA (da mais antiga pra mais nova; as últimas mensagens sem "[nós respondemos]" são as que você vai responder agora):\n\n${hist}` }];
  const client = new Anthropic();

  for (let volta = 0; volta < 8; volta++) {
    const r = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 4000, system: SISTEMA, tools: TOOLS, messages, output_config: { effort: "medium" } } as Anthropic.MessageCreateParamsNonStreaming);
    if (r.stop_reason === "refusal") break;
    if (r.stop_reason !== "tool_use") {
      res.resposta = limpaResposta(r.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n"));
      break;
    }
    messages.push({ role: "assistant", content: r.content });
    const out: Anthropic.ToolResultBlockParam[] = [];
    for (const t of r.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")) {
      const i = (t.input || {}) as Record<string, string>;
      let o: unknown;
      try {
        if (t.name === "buscar_cliente") {
          const achados = i.email ? [await clientePorEmail(i.email)] : i.codigo ? [await clientePorCodigo(i.codigo)] : i.nome ? await clientesPorNome(i.nome) : [];
          const ok = achados.filter(Boolean) as Cliente[];
          ok.forEach((c) => conhecidos.set(c.conta_email, c));
          if (ok[0] && !res.cliente) res.cliente = ok[0];
          o = ok.length ? ok.map((c) => { const { user_id: _u, ...semId } = c; void _u; return { ...semId, quem_escreveu_e_o_dono: !!prova(c) }; }) : "nenhuma compra encontrada com esse critério";
          res.acoes.push(`buscou ${Object.keys(i).join("/")}: ${ok.length}`);
        } else if (t.name === "liberar_acesso") {
          const c = conhecidos.get(String(i.conta_email).toLowerCase()) || (await clientePorEmail(i.conta_email));
          const p = c && prova(c);
          if (!c) o = "conta não encontrada";
          else if (!p) o = "RECUSADO: quem escreveu não provou ser o dono desta compra. Peça o código da compra.";
          else if (!c.acesso_ativo && !c.compras.some((x) => x.status === "paga")) o = "RECUSADO: compra reembolsada ou inativa. Escale.";
          else if (!c.user_id && c.compras.some((x) => x.origem === "spanish")) {
            const [tk] = await sql<{ token: string }>(`select token from spanish_access where lower(email)=${lit(c.conta_email)} limit 1`);
            res.acesso = { email: c.conta_email, senha: null, link: `https://fluencyroute.com.br/spanish-app.html?k=${tk?.token || ""}` }; res.cliente = c;
            o = "ok: o botão que entra direto (sem senha) vai logo abaixo da sua resposta"; res.acoes.push(`liberou acesso spanish (prova: ${p})`);
          }
          else if (!c.user_id) o = "conta sem login criada. Escale com motivo tecnico.";
          else {
            const senha = c.user_id ? (opts.dry ? "(senha-de-teste)" : await senhaTestada(c.user_id, c.conta_email)) : null;
            if (c.user_id && !senha) o = "falhou ao gerar a senha. Escale com motivo tecnico.";
            else { res.acesso = { email: c.conta_email, senha, link: linkApp(c) }; res.cliente = c; o = "ok: e-mail, senha nova testada e botão vão logo abaixo da sua resposta"; res.acoes.push(`liberou acesso (prova: ${p})`); }
          }
        } else if (t.name === "corrigir_email_da_conta") {
          const c = conhecidos.get(String(i.conta_email).toLowerCase()) || (await clientePorEmail(i.conta_email));
          const p = c && prova(c);
          const [ja] = await sql(`select id from auth.users where lower(email)=${lit(remetente)}`);
          if (!c || !c.user_id) o = "conta não encontrada";
          else if (!p || p === "mesmo_email") o = "RECUSADO: precisa de prova (código da compra na conversa ou nome igual ao da compra).";
          else if (ja) o = "RECUSADO: o e-mail de quem escreveu já tem outra conta. Escale com motivo tecnico.";
          else {
            if (!opts.dry) { const up = await fetch(`${SUPA}/auth/v1/admin/users/${c.user_id}`, { method: "PUT", headers: sb(), body: JSON.stringify({ email: remetente, email_confirm: true }) }); if (!up.ok) throw new Error("troca de e-mail " + up.status); }
            const novo = { ...c, conta_email: remetente };
            conhecidos.set(remetente, novo); res.cliente = novo;
            o = `ok: a conta agora entra com ${remetente}. Chame liberar_acesso com esse e-mail.`;
            res.acoes.push(`corrigiu e-mail da conta (prova: ${p})`);
          }
        } else if (t.name === "escalar") {
          res.escalar = { motivo: i.motivo, resumo: i.resumo }; o = "ok, o dono vai receber"; res.acoes.push(`escalou: ${i.motivo}`);
        } else o = "ferramenta desconhecida";
      } catch (e) { o = "erro: " + (e as Error).message; }
      out.push({ type: "tool_result", tool_use_id: t.id, content: typeof o === "string" ? o : JSON.stringify(o) });
    }
    messages.push({ role: "user", content: out });
  }
  const l = res.cliente?.lang;
  // a língua da última mensagem manda; sem pista nela, a conversa toda; depois a da conta
  res.lang = detectaLang(conversa[conversa.length - 1]?.texto || "") || detectaLang(conversa.map((m) => m.texto).join("\n")) || l || "pt";
  if (!res.resposta) { res.resposta = PADRAO[res.lang]; res.escalar = res.escalar || { motivo: "outro", resumo: "o agente não conseguiu redigir; resposta padrão enviada" }; }
  return res;
}

// 22/12: uma resposta saiu com "Para você (não vai para o cliente)" colado embaixo. Regra no código: corta da nota interna em diante e tira a marcação.
export function limpaResposta(t: string): string {
  let s = String(t || "").replace(/\r/g, "");
  const corte = s.search(/(^|\n)[ \t]*(?:<br\s*\/?>[ \t]*\n*[ \t]*)?(?:-{3,}|\*{3,}|_{3,})[ \t]*(\n|$)|(^|\n)[ \t>#*【\[(]*(?:para voc[êe] \(|para o (?:dono|marcos)|nota (?:interna|per|para o)|observa[çc][ãa]o interna|resumo (?:interno|pro|para o)|internal (?:note|memo)|note interne|nota interna|内部|社内|担当者(?:向け|メモ)|お客様には送ら)/i);
  if (corte > 0) s = s.slice(0, corte);
  return s.replace(/<br\s*\/?>/gi, "\n").replace(/\*\*/g, "").replace(/\n{3,}/g, "\n\n").trim();
}

export function detectaLang(bruto: string): Lang | null {
  // 22/12: rodapé do Outlook/iPhone em japonês ("を入手", "iPhoneから送信") fazia quem escreve em inglês receber saudação em japonês
  const t = bruto.split("\n").filter((l) => !/を入手|から送信|さんのメール|のメール[:：]?\s*$/.test(l)).join("\n").replace(/[^\n.!?]{0,60}(を入手|から送信)/g, "");
  const jp = (t.match(/[぀-ヿ一-鿿]/g) || []).length, lat = (t.match(/[a-zà-ü]/gi) || []).length;
  if (jp > 4 && jp * 3 > lat) return "ja";
  const ko = (t.match(/[가-힣]/g) || []).length;
  if (ko > 3 && ko * 3 > lat) return "ko"; // 28/12
  const ar = (t.match(/[\u0621-\u064A]/g) || []).length;
  if (ar > 4 && ar * 3 > lat) return "ar"; // 23/12
  const s = t.toLowerCase();
  const pts = (re: RegExp) => (s.match(re) || []).length;
  const sc: [Lang, number][] = [
    ["pt", pts(/\b(não|você|obrigad|acesso|compra|senha|reembolso|olá|bom dia)\b/g)],
    ["es", pts(/\b(hola|gracias|compra|contraseña|acceso|reembolso|correo|puedo|tengo|hagan?|mi|el|quiero|devolución|aplicación)\b/g)],
    ["it", pts(/\b(ciao|grazie|acquisto|accesso|rimborso|buongiorno|non riesco)\b/g)],
    ["fr", pts(/\b(bonjour|merci|achat|accès|remboursement|je n'arrive|mot de passe)\b/g)],
    ["tr", pts(/\b(merhaba|teşekkür|şifre|erişim|iade)\b/g)],
    ["en", pts(/\b(hello|hi|thanks|purchase|password|access|refund|please)\b/g)],
  ];
  sc.sort((a, b) => b[1] - a[1]);
  return sc[0][1] > 0 ? sc[0][0] : null;
}

export const PADRAO: Record<Lang, string> = {
  pt: "Recebemos sua mensagem. Uma pessoa da nossa equipe vai ler com atenção e te responder por aqui em até 24 horas.",
  es: "Recibimos tu mensaje. Una persona de nuestro equipo lo va a leer con atención y te responde por aquí en menos de 24 horas.",
  it: "Abbiamo ricevuto il tuo messaggio. Una persona del nostro team lo leggerà con attenzione e ti risponderà qui entro 24 ore.",
  fr: "Nous avons bien reçu ton message. Une personne de notre équipe va le lire attentivement et te répondre ici sous 24 heures.",
  en: "We got your message. A person from our team will read it carefully and reply here within 24 hours.",
  ja: "メッセージを受け取りました。担当者が内容を確認し、24時間以内にこちらからご返信いたします。",
  tr: "Mesajını aldık. Ekibimizden biri dikkatlice okuyup 24 saat içinde buradan yanıt verecek.",
  ko: "메시지를 잘 받았어요. 담당자가 꼼꼼히 읽고 24시간 안에 이곳으로 답장해 드릴게요.",
  ar: "وصلتنا رسالتك. سيقرأها أحد أعضاء فريقنا بعناية ويرد عليك هنا خلال 24 ساعة.",
};
export const T: Record<Lang, { oi: string; correo: string; senha: string; botao: string; fim: string; abraco: string; assina: string }> = {
  pt: { oi: "Oi,", correo: "E-mail", senha: "Senha nova", botao: "ENTRAR NO APP PELO CELULAR", fim: "Qualquer coisa, é só responder este e-mail.", abraco: "Um abraço,", assina: "Suporte Fluency Route" },
  es: { oi: "Hola,", correo: "Correo", senha: "Contraseña nueva", botao: "ENTRAR A LA APP", fim: "Cualquier cosa, solo responde este correo.", abraco: "Un abrazo,", assina: "Soporte Fluency Route" },
  it: { oi: "Ciao,", correo: "Email", senha: "Nuova password", botao: "ENTRA NELL'APP", fim: "Per qualsiasi cosa, rispondi pure a questa email.", abraco: "Un abbraccio,", assina: "Assistenza Fluency Route" },
  fr: { oi: "Bonjour,", correo: "E-mail", senha: "Nouveau mot de passe", botao: "ENTRER DANS L'APP", fim: "Pour toute question, réponds simplement à cet e-mail.", abraco: "À bientôt,", assina: "Support Fluency Route" },
  en: { oi: "Hi,", correo: "Email", senha: "New password", botao: "OPEN THE APP", fim: "If you need anything else, just reply to this email.", abraco: "Best,", assina: "Fluency Route Support" },
  tr: { oi: "Merhaba,", correo: "E-posta", senha: "Yeni şifre", botao: "UYGULAMAYA GİR", fim: "Başka bir şey olursa bu e-postayı yanıtlaman yeterli.", abraco: "Sevgiler,", assina: "Fluency Route Destek" },
  ko: { oi: "안녕하세요,", correo: "이메일", senha: "새 비밀번호", botao: "앱 열기", fim: "더 궁금한 점이 있으면 이 이메일에 그대로 답장해 주세요.", abraco: "감사합니다.", assina: "Fluency Route 고객지원" },
  ar: { oi: "أهلاً،", correo: "البريد الإلكتروني", senha: "كلمة المرور الجديدة", botao: "افتح التطبيق", fim: "إذا احتجت أي شيء، يكفي أن ترد على هذه الرسالة.", abraco: "مع أطيب التحيات،", assina: "دعم Fluency Route" },
  ja: { oi: "お問い合わせありがとうございます。", correo: "メールアドレス", senha: "新しいパスワード", botao: "アプリを開く", fim: "ほかにもご不明な点がありましたら、このメールにそのままご返信ください。", abraco: "今後ともよろしくお願いいたします。", assina: "Fluency Route サポート" },
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function montarHtml(r: Resultado): string {
  const tx = T[r.lang];
  const bloco = r.acesso ? `<div style="background:#EFFBFA;border:1px solid #BFEDE9;border-radius:12px;padding:16px 18px;margin:16px 0">
<p style="margin:0 0 6px"><b>${tx.correo}:</b> ${esc(r.acesso.email)}</p>
${r.acesso.senha ? `<p style="margin:0"><b>${tx.senha}:</b> <span style="font-family:monospace;font-size:17px;background:#fff;padding:2px 8px;border-radius:4px">${esc(r.acesso.senha)}</span></p>` : ""}
</div>
<p style="text-align:center;margin:20px 0"><a href="${r.acesso.link}" style="display:inline-block;background:#12B5AC;color:#fff;font-weight:700;padding:15px 28px;border-radius:10px;text-decoration:none">${tx.botao}</a></p>` : "";
  return `<div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;color:#1a1a1a;font-size:15px;line-height:1.7">
<p>${tx.oi}</p>
${r.resposta.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("\n")}
${bloco}
<p>${tx.fim}</p>
<p>${tx.abraco}<br>${tx.assina}</p>
</div>`;
}
