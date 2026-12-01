// 01/12/2026 (teste de YouTube Ads): liga o clique do Google nas páginas ESTÁTICAS de Friends.
// Idempotente: rodar de novo não duplica. Chamado também no fim dos geradores (gerar-vsl-friends.js e gerar-vsl-friends-latam.js),
// então regenerar a página não perde isto. uso: node scripts/gclid-nas-paginas.cjs [arquivos...]
// Faz em cada HTML:
//  1) <script src="/gclid.js"></script> no <head> (guarda gclid/gbraid/wbraid 90 d e expõe window.__frGoogleIds)
//  2) dentro de function beacon(url,payload){...}: acrescenta os ids em todo POST pra /api/checkout-session
//  3) só na LATAM (es-friends.html): tag do Google Ads AW-16694165189 (sem o GA4 do Brasil, que o gerador tira de propósito)
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
const PADRAO = ["vsl-friends.html", "es-friends.html", "vsl-friends-manuela.html", "vsl-friends-bio.html", "vsl-friends-quiz.html", "vsl-friends-quiz-bio.html"];
const TAG = '<script src="/gclid.js"></script>';
const BEACON = "function beacon(url,payload){";
const INJ = "try{if(window.__frGoogleIds&&String(url).indexOf('checkout-session')>=0){var _g=window.__frGoogleIds();for(var _k in _g)if(!payload[_k])payload[_k]=_g[_k]}}catch(_e){}";
const AW_MARCA = "/* sem gtag do BR na LATAM */";
const AW = "/* 01/12: só a tag do Google Ads (teste YouTube Ads LATAM), sem o GA4 BR */setTimeout(function(){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=AW-16694165189';document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','AW-16694165189')},3000);";

function aplica(nome) {
  const f = path.isAbsolute(nome) ? nome : path.join(PUB, nome);
  if (!fs.existsSync(f)) return console.log("pula (não existe):", nome);
  let s = fs.readFileSync(f, "utf8");
  const antes = s;
  if (!s.includes(TAG)) {
    if (!s.includes("</head>")) throw new Error("sem </head>: " + nome);
    s = s.replace("</head>", TAG + "\n</head>");
  }
  if (s.includes(BEACON) && !s.includes(BEACON + INJ)) s = s.split(BEACON).join(BEACON + INJ);
  if (path.basename(f) === "es-friends.html" && s.includes(AW_MARCA)) s = s.replace(AW_MARCA, AW);
  if (s !== antes) { fs.writeFileSync(f, s); console.log("ok", nome); } else console.log("já estava", nome);
}
const alvo = process.argv.slice(2);
(alvo.length ? alvo : PADRAO).forEach(aplica);
