// Gera public/ja-friends.html (/ja/friends) = a /es/friends da Manuela em japonês (Yui). 14/12/2026, pedido do Marcos.
// Mesmo modelo do gerar-vsl-friends-eu.js (a lista de textos em espanhol vem de lá; o japonês está em textos-friends-ja.cjs).
// Diferenças do Japão: 9,800円 pagamento único, SEM preço riscado (lei japonesa de preço comparado), aviso legal
// 特定商取引法 em /ja/tokushoho, suporte por e-mail, pixel FLUENCY EUROPA (o mesmo de IT/FR) com valor em JPY.
// Uso: HOTMART_JA="https://pay.hotmart.com/XXXX?off=yyyy" node scripts/gerar-vsl-friends-ja.js
const fs = require("fs"), path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "es-friends.html"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "gerar-vsl-friends-eu.js"), "utf8");
const T = eval(src.slice(src.indexOf("const T = [") + 10, src.indexOf("\n];", src.indexOf("const T = [")) + 2));
const JA = require("./textos-friends-ja.cjs");
const PIXEL = "1575894534373314", CHECK = process.env.HOTMART_JA || "https://pay.hotmart.com/P108961608E?off=lvovzc9c";
const falha = (m) => { console.error("NÃO ACHEI:", m.slice(0, 110)); process.exit(1); };
const troca = (a, b) => { if (!s.includes(a)) falha(a); s = s.replace(a, () => b); };
const todas = (a, b) => { if (!s.includes(a)) falha(a); s = s.split(a).join(b); };
if (T.length !== JA.length) { console.error("lista de textos fora de sincronia:", T.length, JA.length); process.exit(1); }
troca("var PIXEL='604755389004843'; /* pixel LATAM */", `var PIXEL='${PIXEL}'; /* pixel FLUENCY EUROPA (IT+FR+JA) */`);
todas("facebook.com/tr?id=604755389004843", "facebook.com/tr?id=" + PIXEL);
todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&amp;checkoutMode=10", CHECK.replace(/&/g, "&amp;") + "&amp;checkoutMode=10");
todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10", CHECK + "&checkoutMode=10");
troca("var VALUE=47.00;", "var VALUE=9800;");
todas("currency:'USD'", "currency:'JPY'");
todas("content_name:'Ruta de la Fluidez Esencial'", "content_name:'Fluency Route JA'");
todas("content_ids:['fluency-latam-annual']", "content_ids:['fluency-ja']");
todas("beacon('/api/track-latam',", "beacon('/api/track-eu',");
todas("funnel:'ingles-latam'", "funnel:'ingles-ja'");
todas("_fluency_latam_uid", "_fluency_ja_uid");
todas("friends_latam_revealed", "friends_ja_revealed");
todas("track('video_reveal','friends_latam')", "track('video_reveal','friends_ja')");
todas("fetch('/es-yt-comentarios.json')", "fetch('/ja-yt-comentarios.json')");
troca("'Europe/Madrid':'ES'", "'Asia/Tokyo':'JP','Europe/Madrid':'ES'");
// botão no instante em que ela diz "もう、下のボタンを押して申し込むことができます" (medido na composição, scripts abaixo)
const DELAY = +process.env.DELAY_JA || require("./delay-friends-ja.json").botao;
troca("var VSLS={latam:{dir:'vsl-friends-latam',delay:759,scroll:969,rate:1},latamsm:{dir:'vsl-friends-latam-sm',delay:759,scroll:969,rate:1},", `var VSLS={ja:{dir:'vsl-ja',delay:${DELAY},scroll:${DELAY + 210},rate:1},`);
troca("return 'latam'})();", "return 'ja'})();");
todas("https://video.fluencyroute.com.br/vsl-friends-latam/thumbnail.jpg", "https://video.fluencyroute.com.br/vsl-ja-cf/thumbnail.jpg");
const o1 = "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir,'https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]";
if (s.includes(o1)) s = s.replace(o1, "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf','https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]"); else falha("ORIGINS"); // 14/12: Cloudflare primeiro, VPS reserva
todas("video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'/thumbnail.jpg'", "video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf/thumbnail.jpg'");
// preço riscado sai inteiro
s = s.replace(/<p style="font-size: 16px; color: rgba\(255, 255, 255, 0\.45\);"><span class="fr-de">[\s\S]*?<\/span><\/span><\/p>/g, "");
if (s.includes('class="fr-de"')) falha("preço riscado ainda na página");
T.forEach((row, i) => { if (JA[i] === null) return; todas(row[0], JA[i]); });
todas("/app/es/app-demo.jpg", "/app/ja/app-demo.jpg");
if (fs.existsSync(path.join(PUB, "app/ja/app-demo.mp4"))) todas("/app/es/app-demo.mp4", "/app/ja/app-demo.mp4");
todas(">4,8<", ">4.8<"); todas("'7,1 mil'", "'7,100'");
todas("toFixed(dec).replace('.',',')", "toFixed(dec)");
if (!/FASE /.test(s)) falha("FASE"); s = s.replace(/FASE /g, "フェーズ ");
// rodapé: aviso legal do Japão + imposto
troca("Fluency Route · All rights reserved</p>", 'Fluency Route · All rights reserved</p><p style="margin-top:14px;font-size:13px"><a href="/ja/tokushoho" style="color:rgba(255,255,255,.6);text-decoration:underline">特定商取引法に基づく表記</a></p>');
todas('<span class="fr-v">9,800円</span>', '<span class="fr-v" style="font-family:inherit">9,800円<small style="font-size:.36em;letter-spacing:0;font-weight:700"> 税込</small></span>');
// fonte japonesa do aparelho (iOS/Android/Windows) e quebra de linha por frase
troca("</head>", '<style>body,button,input,textarea,h1,h2,h3,p,span,div,small,summary{word-break:normal;line-break:strict;overflow-wrap:anywhere}h1,h2,h3,.fx-h{word-break:auto-phrase;text-wrap:balance}body,body *:not(svg):not(svg *):not(code){font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",Meiryo,Inter,sans-serif!important}</style></head>');
if (/name="robots"/.test(s)) s = s.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow">'); else troca("<head>", '<head><meta name="robots" content="noindex,nofollow">');
const vis = s.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
const sobra = vis.match(/[A-Za-zÀ-ÿ]*[áéíóúñ¿¡][A-Za-zÀ-ÿ]*|\b(para|con|los|las|tu|más|el|una)\b/gi);
if (sobra) console.warn("AVISO espanhol sobrando:", [...new Set(sobra)].join(", "));
fs.writeFileSync(path.join(PUB, "ja-friends.html"), s);
console.log("ok public/ja-friends.html", s.length, "botão aos", DELAY, "s", CHECK.includes("PENDENTE") ? "· CHECKOUT PENDENTE" : "");
