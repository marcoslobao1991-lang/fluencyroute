// Gera public/vsl-friends-rmkt.html = rota /friends-aberta (01/12/2026, Marcos: campanha de pesquisa do Google "precisa levar pra
// uma página com a VSL friends porém ABERTA, sem delay, direto pra remarketing").
// Lê a /friends que está no ar (public/vsl-friends.html) e muda só:
//  1) OFERTA ABERTA desde o início (mesmo efeito do ?reveal=1, sem gravar no aparelho)
//  2) SEM PRESELL: abre direto no vídeo com "toque para continuar" (modo cadeado)
//  3) VERSÃO PRÓPRIA no painel: variant/sck viram vsl_friends_rmkt (não mistura com a /friends do tráfego frio nem com a bio)
// Diferente da /bio: NÃO inventa utm (o anúncio já traz a dele). Rodar depois de mexer na /friends: node scripts/gerar-vsl-friends-rmkt.js
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "vsl-friends.html"), "utf8");
const troca = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) { console.error("esperava " + n + "x, achei " + k + "x:", a.slice(0, 90)); process.exit(1); } s = s.split(a).join(b); };
troca("(new URLSearchParams(location.search).get('modo')||'quiz')", "(new URLSearchParams(location.search).get('modo')||'cadeado')", 2);
troca("var preview=qp().get('reveal')==='1';", "var preview=true; /* RMKT: oferta aberta desde o início */");
troca("<title>Fluency Route: inglês com Friends</title>", "<title>Fluency Route: inglês com Friends</title><meta name=\"robots\" content=\"noindex\">");
troca("var VTAG=(qp().get('af')?'af_':'')+'vsl_'+VSLV+", "var VTAG=(qp().get('af')?'af_':'')+'vsl_'+VSLV+'_rmkt'+");
fs.writeFileSync(path.join(PUB, "vsl-friends-rmkt.html"), s);
require("child_process").execFileSync(process.execPath, [path.join(__dirname, "gclid-nas-paginas.cjs"), "vsl-friends-rmkt.html"], { stdio: "inherit" });
console.log("ok · vsl-friends-rmkt.html", (s.length / 1024).toFixed(0), "KB");
