// Gera public/es-friends-quiz-bio.html = a /es/friends (LATAM) com o TYPEBOT em espanhol por cima, pro LINK DA BIO do
// Instagram da LATAM (rota /es/aberta). 02/12/2026. Mesmo desenho da /aberta do Brasil (gerar-friends-quiz.js + gerar-friends-quiz-bio.js).
// A /es/friends NÃO é tocada. Rodar depois de: node scripts/gerar-vsl-friends-latam.js && node scripts/gerar-quiz-es.cjs
const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'public');
let s = fs.readFileSync(path.join(P, 'es-friends.html'), 'utf8');
const troca = (a, b, nome) => { const k = s.split(a).length - 1; if (k !== 1) throw new Error('esperava 1x, achei ' + k + 'x: ' + nome); s = s.replace(a, () => b); };
troca("var MODO=(new URLSearchParams(location.search).get('modo')||'quiz')", "var MODO='auto'", 'MODO');
troca("if((new URLSearchParams(location.search).get('modo')||'quiz')==='quiz')document.documentElement.className+=' ps-on'", "if(0)document.documentElement.className+=' ps-on'", 'ps-on');
troca("'vsl_'+VSLV", "'vsl_quiz_'+VSLV+'_bio'", 'VTAG');
troca('function frTrack(event,detail){if(noTrack())return;', "function frTrack(event,detail){if(noTrack())return;if(window.__qzAberto&&event!=='entrada'){(window.__qzFila=window.__qzFila||[]).length<80&&window.__qzFila.push([event,detail]);return}", 'frTrack');
const ponte = `<script>
(function(){var q=location.search;window.__qzAberto=!/[?&](oferta|reveal)=1/.test(q);
if(!window.__qzAberto)return;
document.documentElement.style.overflow='hidden';
var f=document.createElement('iframe');f.id='qz';f.title='Demostración';f.src='/quiz-es.html'+(q||'');f.setAttribute('style','position:fixed;left:0;top:0;width:100%;height:100vh;height:100dvh;border:0;z-index:2147483647;background:#F5F6F8');
var poe=function(){if(window.__qzAberto&&!f.isConnected)document.documentElement.appendChild(f)};poe();var vigia=setInterval(function(){poe();if(!window.__qzAberto)clearInterval(vigia)},400);
var pausa=setInterval(function(){var v=document.getElementById('fr-video');if(v&&!v.paused&&window.__qzAberto)v.pause();if(!window.__qzAberto)clearInterval(pausa)},300);
window.frComecar=function(){var f=document.getElementById('qz');if(f)f.remove();document.documentElement.style.overflow='';window.__qzAberto=false;window.scrollTo(0,0);
  var fila=window.__qzFila||[];window.__qzFila=[];try{fila.forEach(function(x){window.frTrack(x[0],x[1])})}catch(e){}
  try{window.frTrack('quiz_para_video','1')}catch(e){}
  var u=document.getElementById('fr-unmute');if(u)u.click();else{var v=document.getElementById('fr-video');if(v){v.muted=false;v.currentTime=0;v.play()}}};
})();
</script>`;
const corpo = s.match(/<body[^>]*>/);
if (!corpo) throw new Error('sem body');
s = s.replace(corpo[0], () => corpo[0] + ponte);
troca('<head>', "<head><script>/* BIO LATAM: rastreio da bio antes de tudo */try{var u=new URL(location.href);if(!u.searchParams.get('utm_source')){u.searchParams.set('utm_source','instagram');u.searchParams.set('utm_medium','bio');u.searchParams.set('utm_campaign','bio-latam');history.replaceState(null,'',u.toString())}}catch(e){}</script><meta name=\"robots\" content=\"noindex\">", 'head');
fs.writeFileSync(path.join(P, 'es-friends-quiz-bio.html'), s);
console.log('ok · es-friends-quiz-bio.html', (s.length / 1024).toFixed(0), 'KB');
