// UPSELL DE 1 CLIQUE DO EBOOK R$19 (09/12/2026, Marcos: "o upsell vai no preço normal... de 497 por 289...
//  por enquanto a gente coloca a mesma VSL que já tem pra testar").
//  public/ebook-oferta.html ← public/vsl-friends-pronto.html (a VSL de Friends no modo auto) → rota /ebook/oferta
//  A Kiwify do ebook redireciona pra cá depois do pagamento (página de obrigado do produto), com os parâmetros da compra:
//  é com eles que o snippet da Kiwify cobra o app no MESMO cartão, sem a pessoa digitar nada (Pix: gera um Pix novo).
//  Muda só: (1) faixa "PAGAMENTO APROVADO"; (2) os botões de checkout da oferta viram o gatilho do upsell (produto
//  Rota da Fluência Essencial, oferta 289 = a mesma do ZovrcCY); (3) "Não, quero só o ebook" embaixo → /ebook/obrigado;
//  (4) versão própria no painel (VTAG ..._upsell). Oferta, preço e revelação = os da /friends.
// Rodar depois de mexer na /friends:  node scripts/gerar-vsl-friends-pronto.js && node scripts/gerar-ebook-upsell.js
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "vsl-friends-pronto.html"), "utf8");
const troca = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) { console.error("esperava " + n + "x, achei " + k + "x:", String(a).slice(0, 90)); process.exit(1); } s = s.split(a).join(b); };

troca("(/^\\/ebook/.test(location.pathname)?'_ebook':'_teste')", "'_upsell'");

// faixa de cima
const ini = s.indexOf('<p id="fr-hl"');
const fim = s.indexOf("</script>", ini) + 9;
if (ini < 0 || fim < 9) { console.error("não achei a faixa"); process.exit(1); }
s = s.slice(0, ini) +
  '<p id="fr-hl" style="max-width:420px;margin:0 auto 12px;text-align:center;font-family:Inter,-apple-system,sans-serif;font-size:15px;line-height:1.4;font-weight:500;color:#555">' +
  '<strong style="display:block;font-weight:900;color:#0B6E68;letter-spacing:.04em;font-size:clamp(15px,4.4vw,18px)">PAGAMENTO APROVADO</strong>' +
  '<span style="display:block;margin-top:4px;font-size:clamp(13px,3.8vw,16px)">Seu ebook já está a caminho do seu e-mail. Antes de fechar, ' +
  '<span style="color:#111;font-weight:800;background:linear-gradient(transparent 62%,#bff9ff 62%)">assista essa aula</span>: tem uma condição que só aparece nesta página.</span></p>' +
  s.slice(fim);

// o snippet da Kiwify (gerado no painel: Ebook da Fluência → Configurações → Gerador de upsell), escondido;
// os botões da oferta da VSL disparam ele. Aceitou → /ebook/obrigado?app=1 · recusou → /ebook/obrigado
const SNIPPET =
  '<div id="kiwify-upsell-ZovrcCY" data-upsell-url="https://fluencyroute.com.br/ebook/obrigado?app=1" data-downsell-url="https://fluencyroute.com.br/ebook/obrigado" style="position:absolute;left:-9999px;top:0;--kiwify-upsell-accept-bg:#12B5AC;--kiwify-upsell-accept-color:#FFFFFF">' +
  '<button id="kiwify-upsell-trigger-ZovrcCY">SIM, QUERO O APP DE FRIENDS</button>' +
  '<div id="kiwify-upsell-cancel-trigger-ZovrcCY">Não, quero só o ebook</div></div>' +
  '<script src="https://snippets.kiwify.com/upsell-v2/upsell.min.js"></script>' +
  "<script>(function(){" +
  // clique em qualquer botão de checkout da oferta = aceitar o upsell (antes de qualquer outro tratamento do link)
  "window.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href*=\"pay.kiwify.com.br/ZovrcCY\"]');if(!a)return;e.preventDefault();e.stopImmediatePropagation();" +
  "try{fetch('https://petrtewismhpzidcmmwb.supabase.co/rest/v1/funnel_events',{method:'POST',keepalive:true,headers:{apikey:'" + "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBldHJ0ZXdpc21ocHppZGNtbXdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MDg3NDYsImV4cCI6MjA4OTM4NDc0Nn0.CTGC11dPKawf3tFWrEu9jXgxn2oPmPMXQS9bFcN4o10" + "',Authorization:'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBldHJ0ZXdpc21ocHppZGNtbXdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MDg3NDYsImV4cCI6MjA4OTM4NDc0Nn0.CTGC11dPKawf3tFWrEu9jXgxn2oPmPMXQS9bFcN4o10','Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({funnel:'ebook',page:'ebook-oferta',event:'upsell_aceitou_clique',detail:{},path:location.pathname,user_agent:navigator.userAgent})}).catch(function(){})}catch(x){}" +
  "var b=document.getElementById('kiwify-upsell-trigger-ZovrcCY');if(b)b.click();else location.href='https://fluencyroute.com.br/ebook/obrigado'},true);" +
  // link de recusa visível, embaixo de cada botão da oferta
  "function poe(){document.querySelectorAll('a[href*=\"pay.kiwify.com.br/ZovrcCY\"]').forEach(function(a){if(a.dataset.up)return;a.dataset.up=1;var n=document.createElement('a');n.href='#';n.textContent='Não, obrigado. Quero só o ebook.';" +
  "n.style.cssText='display:block;margin:16px auto 0;text-align:center;color:#888;font:600 14px Inter,-apple-system,sans-serif;text-decoration:underline';" +
  "n.onclick=function(e){e.preventDefault();var c=document.getElementById('kiwify-upsell-cancel-trigger-ZovrcCY');if(c)c.click();else location.href='https://fluencyroute.com.br/ebook/obrigado'};a.parentNode.insertBefore(n,a.nextSibling)})}" +
  "if(document.readyState!=='loading')poe();else document.addEventListener('DOMContentLoaded',poe);setInterval(poe,1500)" +
  "})();</script>";
troca("</body>", SNIPPET + "</body>");

fs.writeFileSync(path.join(PUB, "ebook-oferta.html"), s);
console.log("ok · ebook-oferta.html", (s.length / 1024).toFixed(0), "KB");
