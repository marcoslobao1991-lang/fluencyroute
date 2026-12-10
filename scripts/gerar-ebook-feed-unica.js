// Gera a PÁGINA ÚNICA ebook → anúncio → VSL Friends (10/12/2026, Marcos):
// "tudo tem que acontecer em uma página só... o toque de enviar lead já tem que servir como o play pro anúncio...
//  e quando a pessoa clica em saiba mais, já é o toque para VSL".
//
//  public/ebook-unica.html ← public/vsl-friends.html (a /friends validada) + captura (public/ebook/index.html) + feed
//  rota: /ebook/unica (a captura /ebook?fluxo=vsl manda o braço "feed" do A/B pra cá antes de qualquer toque)
//
// 3 camadas no MESMO documento (o navegador só libera som com toque na própria página):
//  1) cadastro (Shadow DOM, igual ebook-aula). O toque que envia o WhatsApp = play COM SOM no anúncio.
//  2) feed (Shadow DOM): título "Pronto, Nome!", o anúncio app-g2-hook como post, "Saiba mais", comentários do YouTube.
//     O toque no "Saiba mais" = play COM SOM na VSL de Friends, do zero.
//  3) a /friends inteira por trás (sem a presell, que é redundante pra quem já viu o anúncio).
// Quem já se cadastrou neste aparelho (eb_cad) começa no feed (sem toque → anúncio mudo com "Toque para ouvir").
// Vendas: utm_term=ebook_feed entra no endereço quando o feed aparece (vai junto pro checkout).
//
// Rodar depois de mexer na /friends, na captura ou no feed:  node scripts/gerar-ebook-feed-unica.js
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");

let V = fs.readFileSync(path.join(PUB, "vsl-friends.html"), "utf8");
const C = fs.readFileSync(path.join(PUB, "ebook", "index.html"), "utf8");
const F = fs.readFileSync(path.join(PUB, "ebook-feed.html"), "utf8");

function troca(txt, de, para, n = 1) {
  const k = txt.split(de).length - 1;
  if (k !== n) throw new Error(`esperava ${n}x, achei ${k}x: ${de.slice(0, 70)}`);
  return txt.split(de).join(para);
}

// ── 1) captura ──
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
js = troca(js, "Promise.race([p,new Promise(function(r){setTimeout(r,1200)})]).then(abrir);", "irProFeed();");
js = troca(
  js,
  "  var tf=R.getElementById('tf')",
  `  function irProFeed(){
    try{localStorage.setItem('eb_cad','1')}catch(e){}
    try{var q=new URLSearchParams(location.search);q.set('l',id);if(dados.nome)q.set('n',dados.nome);history.replaceState(null,'',location.pathname+'?'+q.toString())}catch(e){}
    var h=document.getElementById('eb-cap');if(h)h.remove();document.documentElement.classList.remove('eb-cap');
    try{window.__ebFeed(true,dados.nome||'')}catch(e){}
  }
  var tf=R.getElementById('tf')`
);
js = troca(js, "if(!mudo&&!abre.feito){abre.feito=1;", "if(!abre.cad){abre.cad=1;try{frTrack('cad_form_aberto')}catch(e){}}if(!mudo&&!abre.feito){abre.feito=1;");
js = troca(js, "err.hidden=true;dados[tipo]=v;", "err.hidden=true;dados[tipo]=v;try{frTrack('cad_'+tipo)}catch(e){}");
js = "try{frTrack('cad_visita')}catch(e){}\n" + js;
const fontes = (C.match(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/) || [""])[0];

// ── 2) feed: CSS e corpo do public/ebook-feed.html ──
let fcss = F.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
fcss = troca(fcss, "html,body{margin:0;", ":host{display:block}.eb-f{margin:0;min-height:100%;");
let fcorpo = F.match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, "");
const feedJs = `
var R=host.attachShadow({mode:'open'});R.innerHTML=${JSON.stringify("<style>" + fcss + "</style><div class=\"eb-f\">" + fcorpo + "</div>")};
var $=function(i){return R.getElementById(i)};
var V=$('v'),som=$('som'),bar=$('bar'),fim=$('fim'),comSom=false,marcos={},MAR=[3,10,20,30,40],foi=false;
function tk(ev,d){try{frTrack(ev,d)}catch(e){}}
// anúncio: com toque (vem do cadastro) toca COM SOM; sem toque (já cadastrado) toca mudo com "Toque para ouvir"
function ligaSom(){comSom=true;V.muted=false;V.loop=false;som.classList.add('off')}
window.__ebFeed=function(toque,nome){
  document.documentElement.classList.add('eb-feed');host.style.display='block';try{host.scrollTop=0;window.scrollTo(0,0)}catch(e){}
  var n=String(nome||new URLSearchParams(location.search).get('n')||'').trim().split(/\\s+/)[0].slice(0,20);
  if(n){var T=$('tit'),E=document.createElement('em');E.textContent=n.charAt(0).toUpperCase()+n.slice(1).toLowerCase();T.textContent='Pronto, ';T.appendChild(E);T.appendChild(document.createTextNode('!'))}
  setTimeout(function(){$('kickT').textContent='EBOOK ENVIADO'},3000);
  try{var q=new URLSearchParams(location.search);q.set('utm_term','ebook_feed');history.replaceState(null,'',location.pathname+'?'+q.toString())}catch(e){}
  tk('pageview','feed');
  if(toque){ligaSom();V.currentTime=0;var p=V.play();if(p&&p.catch)p.catch(function(){comSom=false;V.muted=true;V.loop=true;som.classList.remove('off');V.play().catch(function(){});tk('feed_som_recusado')});tk('feed_som','cadastro')}
  else{V.muted=true;V.loop=true;V.play().catch(function(){})}
};
// "Saiba mais": some o feed e a VSL começa do zero COM SOM, no mesmo toque
function vai(origem){if(foi)return;foi=true;tk('feed_saiba_mais',origem+'@'+Math.round(V.currentTime||0)+(comSom?'_som':'_mudo'));
  try{V.pause()}catch(e){}document.documentElement.classList.remove('eb-feed');host.remove();try{window.scrollTo(0,0)}catch(e){}
  tk('pageview','pos_feed');try{window.__frPlayFrom(0)}catch(e){}}
$('cta').addEventListener('click',function(e){e.preventDefault();vai('barra')});
$('fimSm').addEventListener('click',function(e){e.stopPropagation();vai('fim')});
$('fimRv').addEventListener('click',function(e){e.stopPropagation();fim.classList.remove('on');V.currentTime=0;V.play().catch(function(){});tk('feed_replay')});
$('vid').addEventListener('click',function(){if(fim.classList.contains('on'))return;
  if(!comSom){ligaSom();V.currentTime=0;V.play().catch(function(){});tk('feed_som','toque');return}
  if(V.paused)V.play().catch(function(){});else V.pause()});
V.addEventListener('timeupdate',function(){bar.style.width=(V.currentTime/(V.duration||42.8)*100)+'%';if(!comSom)return;MAR.forEach(function(m){if(V.currentTime>=m&&!marcos[m]){marcos[m]=1;tk('feed_seg',String(m))}})});
V.addEventListener('ended',function(){if(comSom){fim.classList.add('on');tk('feed_fim')}});
// comentários: os mesmos da /friends
var CORES=['#e85d75','#4f8cc9','#9b6bd6','#f08a3c','#2bb3a3','#d6a21e','#6c7a89','#c2569b'],lista=$('lista'),tit=$('cmTit'),cur;
try{cur=JSON.parse(localStorage.getItem('fr_com_likes')||'{}')||{}}catch(e){cur={}}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function linha(c){var h=0;for(var i=0;i<c[0].length;i++)h=(h*31+c[0].charCodeAt(i))|0;
  var r=el('div','lin'),a=el('span','av',c[0].charAt(0).toUpperCase());a.style.background=CORES[Math.abs(h)%CORES.length];r.appendChild(a);
  var col=el('div');col.style.cssText='min-width:0;flex:1';var p=el('p');p.appendChild(el('b',null,'@'+c[0]));
  var longo=c[1].length>170;p.appendChild(document.createTextNode(longo?c[1].slice(0,150).replace(/\\s+\\S*$/,'')+'... ':c[1]));
  if(longo){var m=el('span',null,'mais');m.style.cssText='color:#737373;cursor:pointer';m.onclick=function(){p.lastChild.remove();p.lastChild.textContent=c[1]};p.appendChild(m)}
  col.appendChild(p);var meta=el('div','meta'),k=c[0]+'|'+c[1].slice(0,40),nn=el('span'),b=el('button');b.type='button';
  function pinta(){var on=!!cur[k],t=c[2]+(on?1:0);nn.textContent=t>0?t+(t===1?' curtida':' curtidas'):'';b.textContent=on?'Curtido':'Curtir';b.style.color=on?'#ed4956':'#737373'}
  pinta();b.onclick=function(){if(cur[k])delete cur[k];else cur[k]=1;try{localStorage.setItem('fr_com_likes',JSON.stringify(cur))}catch(e){}pinta()};
  meta.appendChild(nn);meta.appendChild(b);col.appendChild(meta);r.appendChild(col);return r}
fetch('/yt-comentarios.json').then(function(r){return r.json()}).then(function(L){var pos=0,mais=null;tit.textContent='Comentários · '+L.length;
  function lote(q){var f=Math.min(L.length,pos+q);for(;pos<f;pos++)lista.appendChild(linha(L[pos]));if(pos>=L.length){if(mais)mais.remove();return}
    if(!mais){mais=el('button','mais');mais.type='button';mais.onclick=function(){tk('feed_com_mais',String(pos));lote(10)};lista.parentNode.appendChild(mais)}
    mais.textContent='Ver mais comentários ('+(L.length-pos)+')'}
  lote(5)}).catch(function(){});
`;

// ── 3) a /friends por trás ──
V = troca(V, "function frTrack(event,detail){", "window.frTrack=frTrack;function frTrack(event,detail){");
V = troca(V, "function playFrom(t){", "window.__frPlayFrom=function(t){playFrom(t)};function playFrom(t){");
V = troca(V, "var pr=video.play();if(pr&&pr.catch)pr.catch(function(){});if(!sawMeta)armGuard()}", "var pr=video.play();if(pr&&pr.catch)pr.catch(function(){try{track('play_som_recusado');video.muted=true;show(ovU,true);var p2=video.play();if(p2&&p2.catch)p2.catch(function(){})}catch(e){}});if(!sawMeta)armGuard()}");
// enquanto cadastro ou feed estão na tela, a VSL carrega mas não toca
V = troca(V, "function startPlayback(){if(dead)return;", "function startPlayback(){if(dead)return;if(/eb-(cap|feed)/.test(document.documentElement.className))return;");
V = troca(V, "else frTrack('pageview')}catch", "else if(!/eb-(cap|feed)/.test(document.documentElement.className))frTrack('pageview')}catch");
// sem presell (quem chega aqui já viu o anúncio)
V = troca(V, "document.documentElement.className+=' ps-on'", "void 0");
V = troca(V, "if(MODO==='quiz'){", "if(MODO==='quiz'&&!window.__ebUnica){");

const cabeca =
  `<script>window.__ebUnica=1;try{document.documentElement.className+=(!localStorage.getItem('eb_cad')||/[?&]cap=1/.test(location.search))?' eb-cap':' eb-feed'}catch(e){document.documentElement.className+=' eb-cap'}</script>` +
  `<style>html.eb-cap,html.eb-cap body{background:#fcfbf8!important}html.eb-feed,html.eb-feed body{background:#fafafa!important;overflow:hidden}` +
  `html.eb-cap body>*:not(#eb-cap){display:none!important}html.eb-feed body>*:not(#eb-feed){display:none!important}` +
  `#eb-cap{display:none}html.eb-cap #eb-cap{display:block}#eb-feed{display:none;position:fixed;inset:0;z-index:2147483000;overflow:auto;-webkit-overflow-scrolling:touch;background:#fafafa}html.eb-feed #eb-feed{display:block}</style>` +
  fontes + `<link rel="preload" as="image" href="/ebook/feed-g2.jpg">`;
V = troca(V, "<head>", "<head>" + cabeca);
const camadas =
  `<div id="eb-cap"></div><div id="eb-feed"></div><script>(function(){` +
  `var host=document.getElementById('eb-feed');${feedJs}` +
  `if(document.documentElement.classList.contains('eb-feed'))window.__ebFeed(false);` +
  `})();(function(){var host=document.getElementById('eb-cap');` +
  `if(!document.documentElement.classList.contains('eb-cap')){host.remove();return}` +
  `var R=host.attachShadow({mode:'open'});R.innerHTML=${JSON.stringify("<style>" + css + "</style><div class=\"eb-body\">" + corpo + "</div>")};` +
  js +
  `})();</script>`;
const fimBody = V.lastIndexOf("</body>");
if (fimBody < 0) throw new Error("</body> não achado");
V = V.slice(0, fimBody) + camadas + V.slice(fimBody);
fs.writeFileSync(path.join(PUB, "ebook-unica.html"), V);
console.log("ok: public/ebook-unica.html", (V.length / 1024).toFixed(0) + " KB");
