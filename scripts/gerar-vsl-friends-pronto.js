// Gera as VSLs de DESTINO do ebook e do teste grátis (08/12/2026, Marcos):
//  "a página de obrigado vai ser a VSL... headline tipo 'em 5 minutos vai chegar no seu e-mail'... já cai no play da VSL"
//  + o TESTE GRÁTIS guiado do app (app/manu/teste no rota-br) termina com a nota e manda pra cá
//  + "do e-book nós vamos fazer um AB: VSL sem lead × VSL Friends" (o sorteio fica na captura do ebook, ?fluxo=vsl)
//
//  public/vsl-friends-pronto.html ← public/vsl-friends.html  → rotas /teste/pronto e /ebook/pronto
//  public/vsl-semlead-pronto.html ← public/vsl.html (sem lead, fk1) → rota /ebook/pronto-sl
//
// Muda só: (1) a linha de cima vira faixa conforme a origem (/ebook: "PRONTO, NOME!..." · /teste: "SUA NOTA: N");
// (2) na Friends, sem presell, vídeo já rodando (modo auto) e a faixa fica visível na pele ig;
// (3) versão própria no painel (VTAG ..._ebook / ..._teste). Oferta, checkout e revelação = as da página de origem.
// Rodar depois de mexer na /friends ou na /vsl:  node scripts/gerar-vsl-friends-pronto.js
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");

const faixa =
  '<p id="fr-hl" style="max-width:420px;margin:0 auto 12px;text-align:center;font-family:Inter,-apple-system,sans-serif;font-size:15px;line-height:1.4;font-weight:500;color:#555">' +
  '<strong id="fr-hl-a" style="display:block;font-weight:900;color:#111;letter-spacing:.02em;font-size:clamp(17px,5vw,21px)"></strong>' +
  '<span id="fr-hl-b" style="display:block;margin-top:4px;font-size:clamp(13px,3.8vw,16px)"></span></p>' +
  "<script>(function(){try{var q=new URLSearchParams(location.search),a=document.getElementById('fr-hl-a'),b=document.getElementById('fr-hl-b');" +
  "var hi=function(t){var m=document.createElement('span');m.style.cssText='color:#111;font-weight:800;background:linear-gradient(transparent 62%,#bff9ff 62%)';m.textContent=t;return m};" +
  "if(/^\\/ebook\\/pronto/.test(location.pathname)){var n=(q.get('n')||'').trim().split(/\\s+/)[0].slice(0,20);a.textContent=n?'PRONTO, '+n.toUpperCase()+'!':'PRONTO!';" +
  // WhatsApp ainda não entrega (08/12): a faixa promete só o e-mail. Quando o WhatsApp do ebook entrar, trocar por "no seu e-mail e no seu WhatsApp".
  "b.append('Em 5 minutos o seu ebook chega no seu e-mail. Enquanto isso, ',hi('assista essa aula'),':')}" +
  // 10/12 (Marcos): a nota do Shadowing já aparece no app; repetir na VSL é desnecessário (a faixa toda sai no /teste)
  "else{document.getElementById('fr-hl').style.display='none';" +
  "b.append('Agora veja como treinar ',hi('o episódio inteiro'),', cena por cena:')}}catch(e){}})();</script>";

const ORIGEM_TAG = "(/^\\/ebook/.test(location.pathname)?'_ebook':'_teste')";

for (const cfg of [
  { de: "vsl-friends.html", para: "vsl-friends-pronto.html", titulo: "<title>Fluency Route: inglês com Friends</title>", friends: true },
  { de: "vsl.html", para: "vsl-semlead-pronto.html", titulo: "<title>Fluency Route</title>", friends: false },
]) {
  let s = fs.readFileSync(path.join(PUB, cfg.de), "utf8");
  const troca = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) { console.error(cfg.de + ": esperava " + n + "x, achei " + k + "x:", String(a).slice(0, 90)); process.exit(1); } s = s.split(a).join(b); };

  troca(cfg.titulo, cfg.titulo + '<meta name="robots" content="noindex">');
  troca("var VTAG=(qp().get('af')?'af_':'')+'vsl_'+VSLV+", "var VTAG=(qp().get('af')?'af_':'')+'vsl_'+VSLV+" + ORIGEM_TAG + "+");
  // a pele "ig" esconde a linha de cima; aqui ela fica visível, como faixa branca colada no vídeo
  troca("if(hl)hl.style.display='none';", "if(hl){hl.style.margin='0';hl.style.maxWidth='none';hl.style.padding='14px 18px 12px';hl.style.background='#fff'}");
  // sem lead: sem a pele ig (que troca o "Seu vídeo já começou" pelo cadeado "Conteúdo bloqueado", confuso logo depois do cadastro)
  if (!cfg.friends) troca("return (q==='0'||q==='off')?'':'ig'", "return q==='ig'?'ig':''");
  // 08/12 (Marcos): "trocar o link do checkout dela para esse link novo da Rota... o produto é o mesmo, vamos seguir com um checkout só".
  // Mesmo preço (12x R$29 / R$289). Só nesta página do ebook; a /vsl no ar (e afiliados) segue no DlmRal3.
  if (!cfg.friends) troca("pay.kiwify.com.br/DlmRal3", "pay.kiwify.com.br/ZovrcCY", 7);
  if (cfg.friends) troca("(new URLSearchParams(location.search).get('modo')||'quiz')", "(new URLSearchParams(location.search).get('modo')||'auto')", 2);

  const ini = s.indexOf('<p id="fr-hl"');
  const fim = s.indexOf("</p>", ini) + 4;
  if (ini < 0 || fim < 4) { console.error(cfg.de + ": não achei o fr-hl"); process.exit(1); }
  s = s.slice(0, ini) + faixa + s.slice(fim);

  fs.writeFileSync(path.join(PUB, cfg.para), s);
  try { require("child_process").execFileSync(process.execPath, [path.join(__dirname, "gclid-nas-paginas.cjs"), cfg.para], { stdio: "inherit" }); } catch (e) {}
  console.log("ok ·", cfg.para, (s.length / 1024).toFixed(0), "KB");
}
