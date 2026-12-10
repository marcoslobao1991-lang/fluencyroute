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
  let body: { id?: string; email?: string; nome?: string; zap?: string; cap?: number; fim?: boolean; utm?: Record<string, string> };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const id = (body.id || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false }, { status: 400 });
  const email = (body.email || "").trim().toLowerCase().slice(0, 200);
  const nome = (body.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const zap = (body.zap || "").replace(/\D/g, "").slice(0, 20);
  const cap = Number.isInteger(body.cap) && (body.cap as number) >= 0 && (body.cap as number) <= 12 ? (body.cap as number) : null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ ok: false }, { status: 400 });

  if (key) {
    const row: Record<string, unknown> = { id, source: "ebook_fluencia" };
    if (email) row.email = email;
    if (nome) row.name = nome;
    if (zap) row.phone = zap.length <= 11 ? "55" + zap : zap;
    // answers guarda o capítulo mais longe que a pessoa leu (o leitor só manda quando avança)
    row.answers = cap !== null ? { ebook: "fluencia", cap, cap_em: new Date().toISOString() } : undefined;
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
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "Marcos · Fluency Route <contato@acesso.fluencyroute.com.br>",
          to: [email],
          subject: nome ? `${nome.split(" ")[0]}, seu Ebook da Fluência chegou` : "Seu Ebook da Fluência chegou",
          html: emailHtml(id, nome.split(" ")[0]),
        }),
      });
      if (!r.ok) console.error("[EBOOK-LEAD] resend:", r.status, await r.text());
    } catch (e) { console.error("[EBOOK-LEAD] resend err:", e); }
  }

  // 09/12 (Marcos: "no cadastro e na compra do ebook o envio precisa ser feito pelo WhatsApp também, e o atendente faz um
  // diagnóstico bem humano do inglês da pessoa, apresenta o app Friends e leva pra VSL"). Template ebook_fluencia_entrega
  // (nome + botão com o link do leitor), que termina perguntando o que mais trava o inglês: a resposta abre a conversa e o
  // /api/whatsapp-webhook entra no modo ebook (acha a marca "[ebook enviado" no histórico pelos 8 últimos dígitos).
  if (body.fim && zap && !qa && process.env.WA_CLOUD_TOKEN && process.env.WA_CLOUD_PHONE_ID) {
    try {
      const to = waNumero(zap);
      const primeiro = nome.split(" ")[0] || "tudo certo";
      const comprou = (body.utm?.utm_source || "") === "compra_ebook";
      const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_CLOUD_PHONE_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WA_CLOUD_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", to, type: "template",
          template: {
            name: "ebook_fluencia_entrega", language: { code: "pt_BR" },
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
            texto: `[ebook ${ok ? "enviado" : "NÃO enviado"}: ${comprou ? "comprou por R$19" : "cadastro grátis"}] ${ENTREGA_WA.replace("{{1}}", primeiro)}`,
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
