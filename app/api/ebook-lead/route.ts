// ═══════════════════════════════════════════════════════════════════
//  /api/ebook-lead — captura do EBOOK DA FLUÊNCIA (public/ebook/index.html).
//  Grava em quiz_leads (source "ebook_fluencia"), upsert por id. Formulário estilo
//  typeform, 1 pergunta por tela, cada etapa grava na hora (quem desiste no meio fica salvo):
//    1º tiro = e-mail · 2º = nome · 3º = WhatsApp (fim = manda o e-mail com o link do ebook).
//  O leitor (/ebook/ler?l=<id>) manda { id, cap } quando a pessoa chega num capítulo novo:
//  é o gatilho da recuperação pelo WhatsApp (quem leu até o cap. 4 recebe a VSL).
//  Chave vazia nunca é enviada ao Supabase (merge-duplicates não zera o que já foi gravado).
// ═══════════════════════════════════════════════════════════════════
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const SITE = "https://fluencyroute.com.br";

// 13/12/2026 (Marcos): o mesmo funil em espanhol (LATAM) e francês (França). A página manda lg:"es"|"fr"; sem lg = Brasil, nada muda.
// Telefone es/fr já chega com o código do país. source próprio pra não misturar com o Brasil.
type Lg = "es" | "fr" | "it"; // it = 14/12
const EU: Record<Lg, { source: string; capa: string; area: string; oi: (n: string) => string; p: string; bt: string; fim: string; rod: string; alt: string; de: string; assunto: (n: string) => string; tpl: string; tplLang: string; wa: string; semNome: string }> = {
  es: {
    source: "ebook_fluencia_es", capa: "/es-ebook/img/capa-1.jpg", area: "/es/ebook/area",
    oi: (n) => (n ? `${n}, llegó tu ebook.` : "Llegó tu ebook."),
    p: "¿Por qué todavía no hablas con fluidez? La ruta para desbloquear tu inglés intermedio y no volver a traducir en tu cabeza. Se abre en el celular y lo lees pasando la página, como en un Kindle. El libro guarda dónde te quedaste.",
    bt: "LEER EL EBOOK", fim: "Buena lectura,", rod: "Recibiste este correo porque pediste el Ebook de la Fluidez.", alt: "Ebook de la Fluidez",
    de: "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>",
    assunto: (n) => (n ? `${n}, llegó tu Ebook de la Fluidez` : "Llegó tu Ebook de la Fluidez"),
    tpl: "ebook_fluidez_entrega", tplLang: "es", semNome: "¿qué tal?",
    wa: "¡Hola, {{1}}! Soy Marcos, de Fluency Route. Llegó tu Ebook de la Fluidez: solo toca el botón de abajo para leerlo en el celular.\n\nY cuéntame algo, para ayudarte mejor: hoy, ¿qué es lo que más te traba en inglés?",
  },
  fr: {
    source: "ebook_fluencia_fr", capa: "/fr-ebook/img/capa-1.jpg", area: "/fr/ebook/area",
    oi: (n) => (n ? `${n}, ton ebook est arrivé.` : "Ton ebook est arrivé."),
    p: "Pourquoi tu ne parles pas encore couramment ? La route pour débloquer ton anglais intermédiaire et ne plus jamais traduire dans ta tête. Il s’ouvre sur ton téléphone et se lit page par page, comme sur une liseuse. Le livre garde ta page.",
    bt: "LIRE L’EBOOK", fim: "Bonne lecture,", rod: "Tu reçois cet e-mail parce que tu as demandé l’Ebook de la fluidité.", alt: "Ebook de la fluidité",
    de: "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>",
    assunto: (n) => (n ? `${n}, ton Ebook de la fluidité est arrivé` : "Ton Ebook de la fluidité est arrivé"),
    tpl: "ebook_fluidite_entrega", tplLang: "fr", semNome: "ça va ?",
    wa: "Salut {{1}} ! C’est Marcos, de Fluency Route. Ton Ebook de la fluidité est arrivé : touche le bouton ci-dessous pour le lire sur ton téléphone.\n\nEt dis-moi une chose, pour mieux t’aider : aujourd’hui, qu’est-ce qui te bloque le plus en anglais ?",
  },
  it: {
    source: "ebook_fluencia_it", capa: "/it-ebook/img/capa-1.jpg", area: "/it/ebook/area",
    oi: (n) => (n ? `${n}, il tuo ebook è arrivato.` : "Il tuo ebook è arrivato."),
    p: "Perché non parli ancora un inglese fluente? La rotta per sbloccare il tuo inglese intermedio e non tradurre mai più nella testa. Si apre sul telefono e lo leggi una pagina alla volta, come su un Kindle. Il libro ricorda dove sei arrivato.",
    bt: "LEGGI L’EBOOK", fim: "Buona lettura,", rod: "Ricevi questa e-mail perché hai richiesto l’Ebook della fluidità.", alt: "Ebook della fluidità",
    de: "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>",
    assunto: (n) => (n ? `${n}, il tuo Ebook della fluidità è arrivato` : "Il tuo Ebook della fluidità è arrivato"),
    tpl: "ebook_fluidita_consegna", tplLang: "it", semNome: "a te",
    wa: "Ciao {{1}}! Sono Marcos, di Fluency Route. L’Ebook della fluidità che hai richiesto è pronto: tocca il pulsante qui sotto per leggerlo sul telefono.\n\nPer aiutarti meglio, rispondi qui: oggi cosa ti blocca di più in inglese?",
  },
};
function emailEu(lg: Lg, id: string, nome: string) {
  const t = EU[lg], link = `${SITE}${t.area}?utm_source=email&utm_medium=ebook_d0&l=${encodeURIComponent(id)}`;
  return `<!doctype html><html lang="${lg}"><body style="margin:0;background:#fcfbf8;font-family:-apple-system,'Segoe UI',sans-serif;color:#1d1b18">
  <div style="max-width:480px;margin:0 auto;padding:32px 24px">
    <p style="font-weight:900;letter-spacing:3px;font-size:12px">FLUENCY <span style="color:#12B5AC">ROUTE</span></p>
    <img src="${SITE}${t.capa}" alt="${t.alt}" width="160" style="display:block;border-radius:6px;margin:18px 0">
    <h1 style="font-size:24px;font-weight:900;line-height:1.25;margin:0 0 10px">${t.oi(nome)}</h1>
    <p style="font-size:16px;color:#5b5750;line-height:1.6">${t.p}</p>
    <a href="${link}" style="display:inline-block;margin:18px 0;background:#0B6E68;color:#fff;font-weight:900;font-size:16px;padding:16px 28px;border-radius:12px;text-decoration:none">${t.bt}</a>
    <p style="font-size:14px;color:#5b5750;line-height:1.6">${t.fim}<br>Marcos Lobão · Fluency Route</p>
    <p style="font-size:11px;color:#9a948a;margin-top:30px">${t.rod}</p>
  </div></body></html>`;
}

function emailHtml(id: string, nome: string) {
  const link = `${SITE}/membros?utm_source=email&utm_medium=ebook_d0&l=${encodeURIComponent(id)}`; // 10/12: o ebook entra pela área de membros do funil
  const oi = nome ? `${nome}, seu ebook chegou.` : "Seu ebook chegou.";
  return `<!doctype html><html><body style="margin:0;background:#fcfbf8;font-family:-apple-system,'Segoe UI',sans-serif;color:#1d1b18">
  <div style="max-width:480px;margin:0 auto;padding:32px 24px">
    <p style="font-weight:900;letter-spacing:3px;font-size:12px">FLUENCY <span style="color:#12B5AC">ROUTE</span></p>
    <img src="${SITE}/ebook/img/capa-1.jpg" alt="Ebook da Fluência" width="160" style="display:block;border-radius:6px;margin:18px 0">
    <h1 style="font-size:24px;font-weight:900;line-height:1.25;margin:0 0 10px">${oi}</h1>
    <p style="font-size:16px;color:#5b5750;line-height:1.6">Por que você ainda não é fluente? A rota para destravar o inglês intermediário e nunca mais traduzir mentalmente. Ele abre no celular e você lê virando página, como num Kindle. O livro guarda onde você parou.</p>
    <a href="${link}" style="display:inline-block;margin:18px 0;background:#0B6E68;color:#fff;font-weight:900;font-size:16px;padding:16px 28px;border-radius:12px;text-decoration:none">LER O EBOOK</a>
    <p style="font-size:14px;color:#5b5750;line-height:1.6">Boa leitura,<br>Marcos Lobão · Fluency Route</p>
    <p style="font-size:11px;color:#9a948a;margin-top:30px">Você recebeu porque pediu o Ebook da Fluência.</p>
  </div></body></html>`;
}

export async function POST(req: Request) {
  const url = "https://petrtewismhpzidcmmwb.supabase.co";
  const key = process.env.SUPABASE_SERVICE_KEY;
  let body: { id?: string; email?: string; nome?: string; zap?: string; cap?: number; fim?: boolean; lg?: string; utm?: Record<string, string> };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const id = (body.id || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false }, { status: 400 });
  const lg: Lg | null = body.lg === "es" || body.lg === "fr" || body.lg === "it" ? body.lg : null;
  const email = (body.email || "").trim().toLowerCase().slice(0, 200);
  const nome = (body.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const zap = (body.zap || "").replace(/\D/g, "").slice(0, 20);
  const cap = Number.isInteger(body.cap) && (body.cap as number) >= 0 && (body.cap as number) <= 12 ? (body.cap as number) : null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ ok: false }, { status: 400 });

  if (key) {
    const row: Record<string, unknown> = { id, source: lg ? EU[lg].source : "ebook_fluencia" };
    if (email) row.email = email;
    if (nome) row.name = nome;
    if (zap) row.phone = lg ? zap : zap.length <= 11 ? "55" + zap : zap;
    // answers guarda o capítulo mais longe que a pessoa leu (o leitor só manda quando avança)
    row.answers = cap !== null ? { ebook: lg ? `fluencia_${lg}` : "fluencia", cap, cap_em: new Date().toISOString() } : undefined;
    if (row.answers === undefined) delete row.answers;
    if (body.utm && Object.keys(body.utm).length) row.utms = body.utm;
    try {
      await fetch(`${url}/rest/v1/quiz_leads?on_conflict=id`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(row),
      });
    } catch (e) { console.error("[EBOOK-LEAD] supabase:", e); }
  }

  // e-mail de entrega só no último passo (fim = WhatsApp preenchido); leads de teste (utm_source qa) não recebem
  const resendKey = process.env.RESEND_API_KEY;
  const qa = (body.utm?.utm_source || "").startsWith("qa");
  if (resendKey && body.fim && email && !qa) {
    try {
      // 22/12: o e-mail é o único envio agora: até 3 tentativas
      const manda = () => fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: lg ? EU[lg].de : "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>",
          to: [email],
          subject: lg ? EU[lg].assunto(nome.split(" ")[0]) : nome ? `${nome.split(" ")[0]}, seu Ebook da Fluência chegou` : "Seu Ebook da Fluência chegou",
          html: lg ? emailEu(lg, id, nome.split(" ")[0]) : emailHtml(id, nome.split(" ")[0]),
        }),
      });
      let r: Response | null = null;
      for (let i = 0; i < 3; i++) {
        r = await manda().catch(() => null);
        if (r?.ok || (r && r.status < 500 && r.status !== 429)) break;
        await new Promise((s) => setTimeout(s, 900 * (i + 1)));
      }
      if (!r?.ok) console.error("[EBOOK-LEAD] resend:", r?.status, r ? await r.text() : "sem rede");
    } catch (e) { console.error("[EBOOK-LEAD] resend err:", e); }
  }

  // 09/12 (Marcos: "no cadastro e na compra do ebook o envio precisa ser feito pelo WhatsApp também, e o atendente faz um
  // diagnóstico bem humano do inglês da pessoa, apresenta o app Friends e leva pra VSL"). Template ebook_fluencia_entrega
  // (nome + botão com o link do leitor), que termina perguntando o que mais trava o inglês: a resposta abre a conversa e o
  // /api/whatsapp-webhook entra no modo ebook (acha a marca "[ebook enviado" no histórico pelos 8 últimos dígitos).
  // 22/12/2026 (Marcos: "cancela o envio do ebook por wpp"): DESLIGADO. A qualidade do número na Meta caiu pra amarela e o canal fica pra quem comprou.
  // O ebook vai por e-mail e abre na tela. Religar: EBOOK_WPP=1 na Vercel e voltar os textos das 4 páginas de captura.
  if (process.env.EBOOK_WPP === "1" && body.fim && zap && !qa && process.env.WA_CLOUD_TOKEN && process.env.WA_CLOUD_PHONE_ID) {
    try {
      const to = lg ? zap : waNumero(zap);
      const primeiro = nome.split(" ")[0] || (lg ? EU[lg].semNome : "tudo certo");
      const comprou = (body.utm?.utm_source || "") === "compra_ebook";
      const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_CLOUD_PHONE_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WA_CLOUD_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", to, type: "template",
          template: {
            name: lg ? EU[lg].tpl : "ebook_fluencia_entrega", language: { code: lg ? EU[lg].tplLang : "pt_BR" },
            components: [
              { type: "body", parameters: [{ type: "text", text: primeiro }] },
              { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: id }] },
            ],
          },
        }),
      });
      const j = await r.json().catch(() => ({}));
      const ok = !!j?.messages?.[0]?.id;
      if (!ok) console.error("[EBOOK-LEAD] whatsapp:", r.status, JSON.stringify(j).slice(0, 300));
      if (key) {
        await fetch(`${url}/rest/v1/wa_mensagens`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({
            tel: to, direcao: "out", status: ok ? "ebook_entrega" : "ebook_entrega_falhou",
            texto: `[ebook ${ok ? "enviado" : "NÃO enviado"}: ${comprou ? "comprou por R$19" : "cadastro grátis"}${lg ? ` · ${lg}` : ""}] ${(lg ? EU[lg].wa : ENTREGA_WA).replace("{{1}}", primeiro)}`,
          }),
        }).catch(() => null);
      }
    } catch (e) { console.error("[EBOOK-LEAD] whatsapp err:", e); }
  }

  return NextResponse.json({ ok: true });
}

// texto do template ebook_fluencia_entrega (igual ao aprovado na Meta; fica no histórico pro atendente saber o que perguntou)
const ENTREGA_WA = "Oi, {{1}}! Aqui é o Marcos, da Fluency Route. O seu Ebook da Fluência chegou: é só tocar no botão abaixo pra ler direto no celular.\n\nE me conta uma coisa, pra eu te ajudar melhor: hoje, o que mais te trava no inglês?";

// mesmo ajuste do webhook da Kiwify: 55 + DDD + 9 dígitos
function waNumero(raw: string): string {
  const p = String(raw || "").replace(/\D/g, "").replace(/^0+/, "");
  if (p.startsWith("55") && (p.length === 12 || p.length === 13)) return p.length === 12 ? p.slice(0, 4) + "9" + p.slice(4) : p;
  if (p.length === 11 && p[2] === "9") return "55" + p;
  if (p.length === 10) return "55" + p.slice(0, 2) + "9" + p.slice(2);
  return p;
}
