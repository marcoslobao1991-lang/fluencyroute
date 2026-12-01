// Gera public/vsl-friends-manuela.html (rota /friends-m): a /friends que está no ar tocando a VSL NOVA de Friends BR
// apresentada pela Manuela Iriany (avatar de IA, voz a 1,07×, 15:31). 30/11/2026, Marcos: "se a vsl nova estiver pronta,
// já cria um site para ela... gera 5 ads com a menina da vsl e vamos subir um teste na vsl".
// Muda só 2 coisas na /friends (preço, checkout, presell, rastreio e pixel iguais):
//  1) VSL padrão = 'manuela' (HLS em video.fluencyroute.com.br/vsl-friends-manuela, reserva media.srv1198551.hstgr.cloud).
//     Botão aos 702 s ("E agora você já pode clicar no botão aqui embaixo", medido no mapa de tempo da composição).
//  2) A versão vira 'manuela' no painel (variant/sck vsl_manuela), pra comparar com a VSL atual da /friends.
// Rodar de novo depois de mexer na /friends: node scripts/gerar-vsl-friends-manuela.js
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "vsl-friends.html"), "utf8");
const troca = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) { console.error("esperava " + n + "x, achei " + k + "x:", a.slice(0, 90)); process.exit(1); } s = s.split(a).join(b); };

troca("var VSLS={friends:{dir:'vsl-ingles-friends',delay:745,scroll:955,rate:1},", "var VSLS={manuela:{dir:'vsl-friends-manuela',delay:702,scroll:912,rate:1},friends:{dir:'vsl-ingles-friends',delay:745,scroll:955,rate:1},");
troca("if(q&&VSLS[q])return q}catch(e){}return 'friends'})();", "if(q&&VSLS[q])return q}catch(e){}return 'manuela'})(); /* /friends-m: VSL nova da Manuela */");
troca("<title>Fluency Route: inglês com Friends</title>", "<title>Fluency Route: inglês com Friends</title><meta name=\"robots\" content=\"noindex\">");
fs.writeFileSync(path.join(PUB, "vsl-friends-manuela.html"), s);
require("child_process").execFileSync(process.execPath, [require("path").join(__dirname, "gclid-nas-paginas.cjs"), "vsl-friends-manuela.html"], { stdio: "inherit" }); // 01/12/2026: clique do Google (gclid) + tag AW na LATAM, ver gclid-nas-paginas.cjs
console.log("ok · vsl-friends-manuela.html", (s.length / 1024).toFixed(0), "KB");
