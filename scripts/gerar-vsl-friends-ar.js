// Gera public/ar-friends.html (/ar/friends) = a /es/friends em árabe do Golfo (Noura). 23/12/2026, pedido do Marcos.
// Mesmo modelo do gerar-vsl-friends-tr.js; textos em textos-friends-ar.cjs. US$39 à vista, riyal aproximado (39 x 3,75 = 146) ao lado,
// pixel FLUENCY EUROPA em USD, funil ingles-ar, página inteira da direita para a esquerda (o player continua LTR).
// Uso: node scripts/gerar-vsl-friends-ar.js
const fs = require("fs"), path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "es-friends.html"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "gerar-vsl-friends-eu.js"), "utf8");
const T = eval(src.slice(src.indexOf("const T = [") + 10, src.indexOf("\n];", src.indexOf("const T = [")) + 2));
const JA = require("./textos-friends-ar.cjs");
const PIXEL = "1575894534373314", CHECK = process.env.HOTMART_AR || "https://pay.hotmart.com/G109146844B?off=gdt6wa3l";
const falha = (m) => { console.error("NÃO ACHEI:", m.slice(0, 110)); process.exit(1); };
const troca = (a, b) => { if (!s.includes(a)) falha(a); s = s.replace(a, () => b); };
const todas = (a, b) => { if (!s.includes(a)) falha(a); s = s.split(a).join(b); };
if (T.length !== JA.length) { console.error("lista de textos fora de sincronia:", T.length, JA.length); process.exit(1); }
troca("var PIXEL='604755389004843'; /* pixel LATAM */", `var PIXEL='${PIXEL}'; /* pixel FLUENCY EUROPA (IT+FR+JA+TR+AR) */`);
todas("facebook.com/tr?id=604755389004843", "facebook.com/tr?id=" + PIXEL);
todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&amp;checkoutMode=10", CHECK.replace(/&/g, "&amp;") + "&amp;checkoutMode=10");
todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10", CHECK + "&checkoutMode=10");
troca("var VALUE=47.00;", "var VALUE=39.00;");
todas("content_name:'Ruta de la Fluidez Esencial'", "content_name:'Fluency Route AR'");
todas("content_ids:['fluency-latam-annual']", "content_ids:['fluency-ar']");
todas("beacon('/api/track-latam',", "beacon('/api/track-eu',");
todas("funnel:'ingles-latam'", "funnel:'ingles-ar'");
todas("_fluency_latam_uid", "_fluency_ar_uid");
todas("friends_latam_revealed", "friends_ar_revealed");
todas("track('video_reveal','friends_latam')", "track('video_reveal','friends_ar')");
todas("fetch('/es-yt-comentarios.json')", "fetch('/ar-yt-comentarios.json')");
troca("'Europe/Madrid':'ES'", "'Asia/Riyadh':'SA','Asia/Dubai':'AE','Asia/Kuwait':'KW','Asia/Qatar':'QA','Asia/Bahrain':'BH','Asia/Muscat':'OM','Europe/Madrid':'ES'");
// botão no instante em que ela diz "اضغط الزر" (medido na composição, scripts abaixo)
const DELAY = +process.env.DELAY_AR || require("./delay-friends-ar.json").botao;
troca("var VSLS={latam:{dir:'vsl-friends-latam',delay:759,scroll:969,rate:1},latamsm:{dir:'vsl-friends-latam-sm',delay:759,scroll:969,rate:1},", `var VSLS={ar:{dir:'vsl-ar',delay:${DELAY},scroll:${DELAY + 210},rate:1},`);
troca("return 'latam'})();", "return 'ar'})();");
todas("https://video.fluencyroute.com.br/vsl-friends-latam/thumbnail.jpg", "https://video.fluencyroute.com.br/vsl-ar-cf/thumbnail.jpg");
const o1 = "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir,'https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]";
if (s.includes(o1)) s = s.replace(o1, "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf','https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]"); else falha("ORIGINS"); // 14/12: Cloudflare primeiro, VPS reserva
todas("video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'/thumbnail.jpg'", "video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf/thumbnail.jpg'");
// preço riscado sai inteiro
s = s.replace(/<p style="font-size: 16px; color: rgba\(255, 255, 255, 0\.45\);"><span class="fr-de">[\s\S]*?<\/span><\/span><\/p>/g, "");
if (s.includes('class="fr-de"')) falha("preço riscado ainda na página");
T.forEach((row, i) => { if (JA[i] === null) return; todas(row[0], JA[i]); });
todas("/app/es/app-demo.jpg", "/app/ar/app-demo.jpg");
if (fs.existsSync(path.join(PUB, "app/ar/app-demo.mp4"))) todas("/app/es/app-demo.mp4", "/app/ar/app-demo.mp4");
if (!/FASE /.test(s)) falha("FASE"); s = s.replace(/FASE /g, "المرحلة ");
if (/name="robots"/.test(s)) s = s.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow">'); else troca("<head>", '<head><meta name="robots" content="noindex,nofollow">');
// acabamento do árabe: alinhamento pela direita, linha do tempo espelhada, decimal com ponto, sobras em português
s = s.replace(/text-align:\s?left/g, "text-align:start");
troca(".fx-tl{position:relative;max-width:420px;margin:0 auto;text-align:start;padding-left:34px}", ".fx-tl{position:relative;max-width:420px;margin:0 auto;text-align:start;padding-right:34px}");
troca('.fx-tl:before{content:"";position:absolute;left:10px', '.fx-tl:before{content:"";position:absolute;right:10px');
troca(".fx-tl .enche{position:absolute;left:10px", ".fx-tl .enche{position:absolute;right:10px");
troca('.fx-et:before{content:"";position:absolute;left:-30px', '.fx-et:before{content:"";position:absolute;right:-30px');
troca("el.textContent=v.toFixed(dec).replace('.',',')", "el.textContent=v.toFixed(dec)");
troca('class="fx-num">4,8<', 'class="fx-num">4.8<');
troca("'7,1 mil'", "'7.1 ألف'");
troca(">Conteúdo bloqueado<", ">المحتوى مقفل<");
todas("margin-right:5px','@'", "margin-inline-end:5px;unicode-bidi:isolate','@'");
troca('fluencyroute</b> بسيطة تتعلم', 'fluencyroute</b> طريقة بسيطة تتعلم');
// direita para a esquerda, fonte árabe e sem espaçamento entre letras (quebra a ligação). Player, vídeo e números seguem LTR.
const CSS_AR = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet"><style>
html[dir=rtl] body,html[dir=rtl] body *:not(svg):not(svg *){font-family:Tajawal,"Geeza Pro","Segoe UI",sans-serif!important;letter-spacing:0!important}
html[dir=rtl] body p,html[dir=rtl] body h1,html[dir=rtl] body h2,html[dir=rtl] body h3{line-height:1.55}
html[dir=rtl] svg:has(path[d^="M5 12h14"]){scale:-1 1}
html[dir=rtl] .fx-cena-en{direction:ltr;text-align:center}html[dir=rtl] .fx-cena-pt{text-align:center}html[dir=rtl] .fx-num{direction:ltr;text-align:right}html[dir=rtl] .fx-nota .fx-num{text-align:center}html[dir=rtl] .fx-faixa,html[dir=rtl] .fx-trilho{direction:ltr}html[dir=rtl] .fx-yt b{unicode-bidi:plaintext;text-align:right;display:block}
</style>`;
troca("</head>", CSS_AR + "</head>");
const vis = s.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
const sobra = vis.match(/[A-Za-zÀ-ÿ]*[áéíóúñ¿¡][A-Za-zÀ-ÿ]*|\b(para|con|los|las|tu|más|el|una)\b/gi);
if (sobra) console.warn("AVISO espanhol sobrando:", [...new Set(sobra)].join(", "));
fs.writeFileSync(path.join(PUB, "ar-friends.html"), s);
console.log("ok public/ar-friends.html", s.length, "botão aos", DELAY, "s", CHECK.includes("PENDENTE") ? "· CHECKOUT PENDENTE" : "");
