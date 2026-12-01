// 30/11/2026, Marcos: "a nossa VSL tá sem o continuar de onde você parou ou começar do começo. Por causa da presell, tá toda hora
// voltando pra presell quando recarrega... quando a pessoa volta tem que ter a opção de continuar de onde parou."
// Causa: o toque na presell chama o #fr-unmute, que faz playFrom(0) e passa por cima da tela "Continuar assistindo? / Assistir do
// início?" (que já existia e já aparecia quando o ponto salvo era >= 30 s). Conserto: a página expõe a chave do ponto salvo
// (window.__frPosKey = 'vsl_pos_<versão>') e a presell NÃO aparece pra quem já assistiu 30 s ou mais dessa VSL: a pessoa cai direto
// na tela de continuar. Idempotente. Aplica nas páginas que têm a presell e no gerador da /friends.
// Uso: node scripts/corrige-retomada-presell.js
const fs = require("fs");
const path = require("path");
const R = path.join(__dirname, "..");
const ARQS = ["public/vsl-friends.html", "public/vsl-friends-bio.html", "public/vsl-friends-quiz.html", "public/vsl-friends-quiz-bio.html", "public/es-friends.html", "public/vsl-friends-manuela.html"];
const A1 = "K_POS='vsl_pos_'+VSLV;", B1 = "K_POS='vsl_pos_'+VSLV;try{window.__frPosKey=K_POS}catch(e){}";
const A2 = "if(MODO==='quiz'){", B2 = "if(MODO==='quiz'){/* 30/11: quem já assistiu >= 30 s desta VSL pula a presell e vê 'Continuar assistindo?' */try{var kp=parseFloat(localStorage.getItem(window.__frPosKey||'-')||'0')||0;if(kp>=30){document.documentElement.classList.remove('ps-on');return}}catch(x){}";
for (const a of ARQS) {
  const p = path.join(R, a);
  let s = fs.readFileSync(p, "utf8");
  if (s.includes("window.__frPosKey=K_POS")) { console.log("já corrigido", a); continue; }
  for (const [x, y] of [[A1, B1], [A2, B2]]) {
    const n = s.split(x).length - 1;
    if (n !== 1) { console.error("ERRO", a, "esperava 1x, achei", n, x); process.exit(1); }
    s = s.replace(x, y);
  }
  fs.writeFileSync(p, s);
  console.log("ok", a);
}
// gerador da /friends: se ele tiver os mesmos trechos literais, corrige também (senão avisa)
const g = path.join(R, "scripts/gerar-vsl-friends.js");
let gs = fs.readFileSync(g, "utf8");
if (gs.includes("window.__frPosKey")) console.log("gerador já corrigido");
else if (gs.split(A2).length === 2 && gs.split(A1).length === 2) { gs = gs.replace(A1, B1).replace(A2, B2); fs.writeFileSync(g, gs); console.log("ok gerador"); }
else console.log("AVISO: gerador não tem os trechos literais; ao regerar a /friends, rodar este script de novo");
