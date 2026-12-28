// Gera public/ko-friends.html (/ko/friends) = a /es/friends em coreano (Haeun). 28/12/2026, pedido do Marcos.
// Mesmo modelo do gerar-vsl-friends-tr.js; textos em textos-friends-ko.cjs. US$49 pagamento único (a Hotmart cobra em dólar na Coreia),
// won aproximado ao lado (49 x 1.334 = 65 mil), pixel FLUENCY COREIA em USD, funil ingles-ko.
// Uso: node scripts/gerar-vsl-friends-ko.js
const fs = require("fs"), path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "es-friends.html"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "gerar-vsl-friends-eu.js"), "utf8");
const T = eval(src.slice(src.indexOf("const T = [") + 10, src.indexOf("\n];", src.indexOf("const T = [")) + 2));
const JA = require("./textos-friends-ko.cjs");
const PIXEL = "1033275749330409", CHECK = process.env.HOTMART_KO || "https://pay.hotmart.com/PENDENTE?off=pendente";
const falha = (m) => { console.error("NÃO ACHEI:", m.slice(0, 110)); process.exit(1); };
const troca = (a, b) => { if (!s.includes(a)) falha(a); s = s.replace(a, () => b); };
const todas = (a, b) => { if (!s.includes(a)) falha(a); s = s.split(a).join(b); };
if (T.length !== JA.length) { console.error("lista de textos fora de sincronia:", T.length, JA.length); process.exit(1); }
troca("var PIXEL='604755389004843'; /* pixel LATAM */", `var PIXEL='${PIXEL}'; /* pixel FLUENCY COREIA */`);
todas("facebook.com/tr?id=604755389004843", "facebook.com/tr?id=" + PIXEL);
todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&amp;checkoutMode=10", CHECK.replace(/&/g, "&amp;") + "&amp;checkoutMode=10");
todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10", CHECK + "&checkoutMode=10");
troca("var VALUE=47.00;", "var VALUE=49.00;");
todas("content_name:'Ruta de la Fluidez Esencial'", "content_name:'Fluency Route KO'");
todas("content_ids:['fluency-latam-annual']", "content_ids:['fluency-ko']");
todas("beacon('/api/track-latam',", "beacon('/api/track-ko',");
todas("funnel:'ingles-latam'", "funnel:'ingles-ko'");
todas("_fluency_latam_uid", "_fluency_ko_uid");
todas("friends_latam_revealed", "friends_ko_revealed");
todas("track('video_reveal','friends_latam')", "track('video_reveal','friends_ko')");
todas("fetch('/es-yt-comentarios.json')", "fetch('/ko-yt-comentarios.json')");
troca("'Europe/Madrid':'ES'", "'Asia/Seoul':'KR','Europe/Madrid':'ES'");
// botão no instante em que ela diz o convite do botão (cena "clique") (medido na composição, scripts abaixo)
const DELAY = +process.env.DELAY_KO || require("./delay-friends-ko.json").botao;
troca("var VSLS={latam:{dir:'vsl-friends-latam',delay:759,scroll:969,rate:1},latamsm:{dir:'vsl-friends-latam-sm',delay:759,scroll:969,rate:1},", `var VSLS={ko:{dir:'vsl-ko',delay:${DELAY},scroll:${DELAY + 210},rate:1},`);
troca("return 'latam'})();", "return 'ko'})();");
todas("https://video.fluencyroute.com.br/vsl-friends-latam/thumbnail.jpg", "https://video.fluencyroute.com.br/vsl-ko-cf/thumbnail.jpg");
todas("fbq('init',PIXEL);", "fbq('init',PIXEL,{external_id:getExtId()});");
const o1 = "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir,'https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]";
if (s.includes(o1)) s = s.replace(o1, "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf','https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]"); else falha("ORIGINS"); // 14/12: Cloudflare primeiro, VPS reserva
todas("video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'/thumbnail.jpg'", "video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf/thumbnail.jpg'");
// preço riscado sai inteiro
s = s.replace(/<p style="font-size: 16px; color: rgba\(255, 255, 255, 0\.45\);"><span class="fr-de">[\s\S]*?<\/span><\/span><\/p>/g, "");
if (s.includes('class="fr-de"')) falha("preço riscado ainda na página");
T.forEach((row, i) => { if (JA[i] === null) return; todas(row[0], JA[i]); });
todas("/app/es/app-demo.jpg", "/app/ko/app-demo.jpg");
if (fs.existsSync(path.join(PUB, "app/ko/app-demo.mp4"))) todas("/app/es/app-demo.mp4", "/app/ko/app-demo.mp4");
if (!/FASE /.test(s)) falha("FASE"); s = s.replace(/FASE (\d)/g, "$1단계");
// fonte coreana do aparelho e quebra de linha por palavra
troca("</head>", '<style>body,button,input,textarea,h1,h2,h3,p,span,div,small,summary{word-break:keep-all;overflow-wrap:anywhere}h1,h2,h3,.fx-h{text-wrap:balance}body,body *:not(svg):not(svg *):not(code){font-family:"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",Inter,sans-serif!important}</style></head>');
if (/name="robots"/.test(s)) s = s.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow">'); else troca("<head>", '<head><meta name="robots" content="noindex,nofollow">');
// 28/12: número no jeito coreano (ponto decimal, 천) e a partícula grudada no nome
todas('stroke="url(#fxl)"', 'stroke="#a78bfa"'); // o degradê fxl não existe na página: o anel saía sem cor
troca("'7,1 mil'", "'7.1천'");
todas(".toFixed(dec).replace('.',',')", ".toFixed(dec)");
troca('<div class="fx-num">4,8</div>', '<div class="fx-num">4.8</div>');
troca("<b>AI 코치</b>가 내 수준을 알아요", "<b>AI 코치</b>내 수준에 맞춰 줘요");
const vis = s.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
const sobra = vis.match(/[A-Za-zÀ-ÿ]*[áéíóúñ¿¡][A-Za-zÀ-ÿ]*|\b(para|con|los|las|tu|más|el|una)\b/gi);
if (sobra) console.warn("AVISO espanhol sobrando:", [...new Set(sobra)].join(", "));
fs.writeFileSync(path.join(PUB, "ko-friends.html"), s);
console.log("ok public/ko-friends.html", s.length, "botão aos", DELAY, "s", CHECK.includes("PENDENTE") ? "· CHECKOUT PENDENTE" : "");
