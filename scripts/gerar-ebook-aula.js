// Gera a PÁGINA ÚNICA do ebook (09/12/2026, Marcos): "o cara tocou ali no botão de pegar o e-book e daí já entra torando no
// vídeo", "fazer tudo ficar em uma só, igual a pré-sell do Friends".
//
//  public/ebook-aula.html ← public/vsl-semlead-pronto.html (VSL longa do ebook) + public/ebook/index.html (captura)
//  rota: /ebook?fluxo=vsl (os anúncios não mudam de link; regra com "has" no next.config)
//
// Por que numa página só: o navegador só deixa o vídeo tocar COM SOM depois de um toque NA PRÓPRIA página. Antes a
// captura mandava pra /ebook/pronto-sl e o vídeo abria mudo com "clique para ouvir": 7 de 13 leads nunca ativaram o som.
// Agora o toque que envia o WhatsApp (último passo do formulário) é o mesmo que dá o play com som.
//
// Como: a captura entra inteira como uma camada (Shadow DOM, CSS isolado) por cima da VSL; a VSL fica escondida atrás
// (classe eb-cap no <html>). No envio do WhatsApp: Lead no pixel (igual antes), some a camada, aparece a VSL e o play com
// som sai no mesmo toque. Quem já se cadastrou neste aparelho (localStorage eb_cad) cai direto na VSL.
// O mapa de calor da captura (slug ebook-captura) não vem junto: ele lê o documento e a captura agora fica no Shadow DOM.
//
// Rodar depois de mexer na captura ou na VSL longa:  node scripts/gerar-vsl-friends-pronto.js && node scripts/gerar-ebook-aula.js
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");

let V = fs.readFileSync(path.join(PUB, "vsl-semlead-pronto.html"), "utf8");
const C = fs.readFileSync(path.join(PUB, "ebook", "index.html"), "utf8");

function troca(txt, de, para, n = 1) {
  const k = txt.split(de).length - 1;
  if (k !== n) throw new Error(`esperava ${n}x, achei ${k}x: ${de.slice(0, 70)}`);
  return txt.split(de).join(para);
}

// ── captura: CSS, corpo e o script do formulário ──
let css = C.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
css = troca(css, ":root{", ":host{display:block;");
css = troca(css, "html{scroll-behavior:smooth}", "");
css = troca(css, "\nbody{", "\n.eb-body{");
let corpo = C.match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, "");
const scripts = [...C.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let js = scripts.find((s) => s.includes("function envia(d)"));
if (!js) throw new Error("script do formulário não achado");
js = troca(js, "document.getElementById(", "R.getElementById(", js.split("document.getElementById(").length - 1);
js = troca(js, "document.querySelectorAll(", "R.querySelectorAll(", js.split("document.querySelectorAll(").length - 1);
// o fim do formulário: em vez de trocar de página, abre a VSL com som NO MESMO TOQUE
js = troca(
  js,
  "Promise.race([p,new Promise(function(r){setTimeout(r,1200)})]).then(abrir);",
  "irPraAula();"
);
js = troca(
  js,
  "  var tf=R.getElementById('tf')",
  `  function irPraAula(){
    try{localStorage.setItem('eb_cad','1')}catch(e){}
    try{var q=new URLSearchParams(location.search);q.set('l',id);if(dados.nome)q.set('n',dados.nome);history.replaceState(null,'',location.pathname+'?'+q.toString())}catch(e){}
    try{var a=document.getElementById('fr-hl-a');if(a){var n=(dados.nome||'').split(' ')[0].slice(0,20);a.textContent=n?'PRONTO, '+n.toUpperCase()+'!':'PRONTO!'}}catch(e){}
    document.documentElement.style.overflow='';document.documentElement.classList.remove('eb-cap');
    var h=document.getElementById('eb-cap');if(h)h.remove();try{window.scrollTo(0,0)}catch(e){}
    try{frTrack('pageview','pos_cadastro')}catch(e){}
    try{if(window.__frPlayFrom)window.__frPlayFrom(0)}catch(e){}
  }
  var tf=R.getElementById('tf')`
);
// medição de cada passo do cadastro no painel (funnel_events): visita, abriu o formulário, e-mail, nome, WhatsApp
js = troca(js, "if(!mudo&&!abre.feito){abre.feito=1;", "if(!abre.cad){abre.cad=1;try{frTrack('cad_form_aberto')}catch(e){}}if(!mudo&&!abre.feito){abre.feito=1;");
js = troca(js, "err.hidden=true;dados[tipo]=v;", "err.hidden=true;dados[tipo]=v;try{frTrack('cad_'+tipo)}catch(e){}");
js = "try{frTrack('cad_visita')}catch(e){}\n" + js;
const fontes =(C.match(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/) || [""])[0];

// ── VSL: expõe o play com som pra captura ──
// o rastreio da VSL fica dentro de uma função fechada: expõe pro cadastro conseguir registrar os passos
V = troca(V, "function frTrack(event,detail){", "window.frTrack=frTrack;function frTrack(event,detail){");
V = troca(V, "function playFrom(t){","window.__frPlayFrom=function(t){playFrom(t)};function playFrom(t){");
// se o celular recusar o play com som (raro, ex.: modo economia), mostra o "clique para ouvir" em vez de vídeo parado sem botão
V = troca(V, "var pr=video.play();if(pr&&pr.catch)pr.catch(function(){});if(!sawMeta)armGuard()}", "var pr=video.play();if(pr&&pr.catch)pr.catch(function(){try{track('play_som_recusado');video.muted=true;show(ovU,true);var p2=video.play();if(p2&&p2.catch)p2.catch(function(){})}catch(e){}});if(!sawMeta)armGuard()}");
// enquanto o cadastro está na tela: o vídeo carrega mas NÃO toca (senão chegava no tempo da oferta escondido)
V = troca(V, "function startPlayback(){if(dead)return;", "function startPlayback(){if(dead)return;if(document.documentElement.classList.contains('eb-cap'))return;");
// visita da VSL só conta quando a VSL aparece (o cadastro dispara a dele no envio)
V = troca(V, "else frTrack('pageview')}catch", "else if(!document.documentElement.classList.contains('eb-cap'))frTrack('pageview')}catch");
// a faixa de cima: o ebook agora chega também no WhatsApp
V = troca(V, "Em 5 minutos o seu ebook chega no seu e-mail. Enquanto isso, ", "O seu ebook está chegando no seu WhatsApp e no seu e-mail. Enquanto isso, ");

// ── monta ──
const cabeca =
  `<script>try{if(!localStorage.getItem('eb_cad')||/[?&]cap=1/.test(location.search))document.documentElement.className+=' eb-cap'}catch(e){document.documentElement.className+=' eb-cap'}</script>` +
  `<style>html.eb-cap,html.eb-cap body{background:#fcfbf8!important}html.eb-cap body>*:not(#eb-cap){display:none!important}#eb-cap{display:none}html.eb-cap #eb-cap{display:block}</style>` +
  fontes;
V = troca(V, "<head>", "<head>" + cabeca);
const camada =
  `<div id="eb-cap"></div><script>(function(){var host=document.getElementById('eb-cap');` +
  `if(!document.documentElement.classList.contains('eb-cap')){host.remove();return}` +
  `var R=host.attachShadow({mode:'open'});R.innerHTML=${JSON.stringify("<style>" + css + "</style><div class=\"eb-body\">" + corpo + "</div>")};` +
  js +
  `})();</script>`;
V = troca(V, "</body>", camada + "</body>");
fs.writeFileSync(path.join(PUB, "ebook-aula.html"), V);
console.log("ok: public/ebook-aula.html", (V.length / 1024).toFixed(0) + " KB");
