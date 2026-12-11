// Gera public/vsl-trick.html = /trick nova: a /friends BR (public/vsl-friends.html, a que vende) versão TRICK (10/12/2026, pedido do
// Marcos: "modela o site do Brasil, que é o que tá vendendo bem... logicamente mantendo o Netflix Trick", teste de preço US$297).
// Mesmo layout, player, presell, post do Instagram e seções da /friends; troca:
//  - VSL = Netflix Trick da SOPHIA a US$297 (HLS vsl-netflix-sophia-297), botão aos 643 s ("click the button below")
//  - oferta = Hotmart do espanhol (produto M94188676L), US$297 pago único, âncora "Regular $497"; sem Black Friday
//  - pixel do espanhol 690970750622464 + CAPI /api/track-es, funnel_events 'spanish' (o webhook da Hotmart já grava a venda nesse funil)
//  - textos em inglês; cenas de La Casa de Papel (os mesmos clipes da VSL) com a fala em espanhol e a tradução em inglês
//  - FORA o que é prova do curso de INGLÊS e não vale pro espanhol: áudio do aluno, nota 4,8 da Kiwify, comentários do YouTube em
//    português e os números de Friends (79,5 %, I 132x, 500 palavras)
//  - comentários do post = /es-comentarios.json (os comentários reais do vídeo "This Is Boring, But It Made Me Fluent", que a
//    própria VSL cita, traduzidos fiel pro inglês; os mesmos que a /trick em React já mostrava)
//  - app mostrado = gravação real do app de espanhol (public/netflix/step1..7 emendados em public/trick/demo-app.mp4)
//  - cores = roxo da VSL (igual à LATAM)
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
let s = fs.readFileSync(path.join(PUB, "vsl-friends.html"), "utf8");
const falha = (m) => { console.error("NÃO ACHEI:", m.slice(0, 140)); process.exit(1); };
const troca = (a, b) => { if (!s.includes(a)) falha(a); s = s.replace(a, b); };
const todas = (a, b) => { if (!s.includes(a)) falha(a); s = s.split(a).join(b); };
const corta = (ini, fim, novo = "") => { const i = s.indexOf(ini); if (i < 0) falha(ini); const j = s.indexOf(fim, i); if (j < 0) falha(fim); s = s.slice(0, i) + novo + s.slice(j + fim.length); };

// ── OFERTA (trocar aqui quando a oferta de 297 existir na Hotmart) ──
const OFERTA = process.env.TRICK_OFERTA || "m3q2gmes"; // m3q2gmes = "spanish 297" (US$297 à vista, criada 10/12); qp698at2 = a de 147
const HOTMART_JS = "https://pay.hotmart.com/M94188676L?off=" + OFERTA;
const HOTMART = HOTMART_JS;
const PRECO = 297, DE = 497;
const VSL = { dir: "vsl-netflix-sophia-297", delay: 643, scroll: 853 };

// ── 1) tracking, oferta, player ──
todas('lang="pt-BR"', 'lang="en"');
troca("var PIXEL='938768337634102';", "var PIXEL='690970750622464'; /* pixel do espanhol (Trick) */");
troca("var CHECKOUT='https://pay.kiwify.com.br/ZovrcCY';", "var CHECKOUT='" + HOTMART_JS + "';");
troca("var VALUE=289.00;", "var VALUE=" + PRECO + ".00;");
troca("content_name:'Rota da Fluência Essencial',currency:'BRL',value:VALUE,content_ids:['fluency-annual']", "content_name:'Fluency Route Spanish',currency:'USD',value:VALUE,content_ids:['spanish-netflix']");
todas("currency:'BRL'", "currency:'USD'");
todas("beacon('/api/track',", "beacon('/api/track-es',");
troca("funnel:'ingles',page:'vsl'", "funnel:'spanish',page:'vsl'");
todas("https://pay.kiwify.com.br/ZovrcCY", HOTMART);
troca("var VSLS={friends:{dir:'vsl-ingles-friends',delay:745,scroll:955,rate:1},", "var VSLS={trick:{dir:'" + VSL.dir + "',delay:" + VSL.delay + ",scroll:" + VSL.scroll + ",rate:1},trick147:{dir:'vsl-netflix-sophia-147',delay:642,scroll:852,rate:1},friends:{dir:'vsl-ingles-friends',delay:745,scroll:955,rate:1},");
troca("return 'friends'})();", "return 'trick'})(); /* 10/12: /trick = Sophia US$297 pra todos */");
// o 50/50 da Manuela é só da /friends: aqui fica desligado
troca("try{if((qp().get('af')||qp().get('vsl'))==='manuela')VSLV='manuela'}catch(e){}", "");
todas("vsl-ingles-friends/thumbnail.jpg", VSL.dir + "/poster.jpg");
troca("var key='friends_revealed';", "var key='trick_revealed';");
troca("track('video_reveal','friends')", "track('video_reveal','trick')");
{ const i = s.indexOf("setTimeout(function(){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js");
  if (i < 0) falha("gtag"); const j = s.indexOf("},3000);", i) + 8; s = s.slice(0, i) + "/* sem gtag do BR na Trick */" + s.slice(j); }
troca("fetch('/yt-comentarios.json')", "fetch('/trick/comentarios.json')"); /* 10/12: sem os que falam de inglês/português ou do apresentador homem */
todas("facebook.com/tr?id=938768337634102", "facebook.com/tr?id=690970750622464");

// a VSL da Trick só existe no servidor próprio (VPS), não no R2: VPS primeiro, poster de lá
troca("ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir,'https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]", "ORIGINS=['https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir,'https://video.fluencyroute.com.br/'+VSLS[VSLV].dir]");
troca("video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'/thumbnail.jpg'", "video.poster='https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir+'/poster.jpg'");
todas("https://video.fluencyroute.com.br/" + VSL.dir + "/poster.jpg", "https://media.srv1198551.hstgr.cloud/" + VSL.dir + "/poster.jpg");

// ── 2) Black Friday fora (era do BR) ──
corta("<!--bf-banner-->", "<!--/bf-banner-->");
todas('<span class="bf-tag">BLACK FRIDAY</span><br>', "");

// ── 3) preço (topo e final) ──
todas('<span class="fr-de">De <span style="text-decoration: line-through; color: rgb(255, 107, 107);">R$497</span></span>', '<span class="fr-de">Regular price <span style="text-decoration: line-through; color: rgb(255, 107, 107);">$' + DE + '</span></span>');
todas('<span class="fr-v">R$29</span><span style="font-size: 0.45em; font-weight: 700;">/mês</span>', '<span class="fr-v">$' + PRECO + '</span>');
todas('<span class="fr-parc">12x no cartão ou R$289 no Pix</span>', '<span class="fr-parc">single payment · no subscription</span>');
todas("Hoje por apenas:", "Today for just:");

// ── 4) miolo: da faixa de cenas até as perguntas, reescrito pro espanhol (mesmas classes e o mesmo JS da /friends) ──
const CENAS = [
  ["/trick/c1.mp4", "/trick/c1.jpg", "Berlín no está en condiciones, así que a partir de ahora estoy al mando yo.", "Berlin is in no condition, so from now on, I'm in charge.", 1],
  ["/trick/c2.mp4", "/trick/c2.jpg", "A ver, quiero las máquinas funcionando las 24 horas.", "Listen up: I want the machines running 24 hours a day.", 2],
  ["/trick/c3.mp4", "/trick/c3.jpg", "Tú eres una mujer libre. Eres libre de irte de fiesta.", "You are a free woman. You're free to go out and party.", 3],
];
const esc = (t) => t.replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/"/g, "&quot;");
const fx = (n) => `<img src="/trick/f${n}.jpg" alt="" loading="lazy">`;
const trilho = (l) => l.map(fx).join("") + l.map(fx).join("");
const SVG_SOM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>';
const CTA = (t) => `<div class="fx-cta"><a href="${HOTMART}" target="_blank" rel="noopener noreferrer" class="cta-btn"><span>${t}</span></a></div>`;
// o celular da demo (status bar, tela bloqueada) vem da /friends, só troca o conteúdo
const iDr = s.indexOf('<div class="dr fx-in">'); if (iDr < 0) falha("dr");
const jDr = s.indexOf('<span class="dr-real">', iDr); const kDr = s.indexOf("</div>", jDr) + 6;
let dr = s.slice(iDr, kDr);
const tDr = (a, b) => { if (!dr.includes(a)) falha("dr: " + a); dr = dr.split(a).join(b); };
tDr("Fone conectado", "Earbuds connected");
tDr("terça-feira, 17 de novembro", "Thursday, December 11");
tDr('<img src="/app/c1.jpg" alt="">', '<img src="/trick/c1.jpg" alt="">');
tDr("<b>Friends · Piloto</b>", "<b>Money Heist · Episode 1</b>");
tDr("cenas 1 a 8 em repetição · volta 1", "scenes 1 to 8 on repeat · round 1");
tDr("There's nothing to tell.", "Berlín no está en condiciones.");
tDr("cenas no ouvido hoje", "scenes in your ear today");
tDr('<video muted playsinline preload="none" poster="/app/demo-real.jpg?v=2" aria-label="Gravação de tela do app da Fluency Route"><source src="/app/demo-real.mp4?v=2" type="video/mp4"></video>',
  '<video muted playsinline preload="none" poster="/trick/demo-app.jpg" aria-label="Screen recording of the Fluency Route Spanish app"><source src="/trick/demo-app.mp4" type="video/mp4"></video>');
{ const a = dr.indexOf('<div class="dr-caps">'), b = dr.indexOf("</div>", a) + 6;
  const CAPS = [[0, "Series"], [7.6, "Scene"], [12.8, "Repeat"], [16.8, "Script"], [25.2, "Rate"], [30.6, "Speak"], [46.6, "Audio mode"], [999, "Earbuds"]];
  dr = dr.slice(0, a) + '<div class="dr-caps">' + CAPS.map(([t, n], i) => `<button type="button" data-t="${t}"${i ? "" : ' class="on"'}>${n}</button>`).join("") + "</div>" + dr.slice(b); }
tDr('<p class="dr-leg">Você escolhe a série.</p>', '<p class="dr-leg">You pick a real series.</p>');
tDr("gravação de tela do app real", "screen recording of the real app");

const MIOLO =
  `<section class="vsl-section fx-sec "><div class="fx-faixa" aria-hidden="true"><div class="fx-trilho ">${trilho([1, 2, 3, 4, 5])}</div><div class="fx-trilho r">${trilho([6, 7, 8, 9, 10])}</div></div>`
  + `<p class="fx-tag fx-in">THE RESULT</p><h2 class="fx-h fx-in">In days, you understand your first episode of Money Heist <em>100% in Spanish, no subtitles</em></h2>`
  + `<p class="fx-p fx-in">It's this scene right here. Today it sounds like one big blur. After the training, you catch every word.</p>`
  + `<div class="fx-cena fx-in" data-cenas='${esc(JSON.stringify(CENAS)).replace(/&quot;/g, '"')}'><div class="fx-cena-v"><video muted playsinline preload="none" poster="/trick/c1.jpg"></video><span class="fx-cena-n">MONEY HEIST · SCENE 1</span><button class="fx-cena-som" type="button" aria-label="Turn on the scene sound">${SVG_SOM}<span>listen</span></button></div><div class="fx-cena-l"><p class="fx-cena-en"></p><p class="fx-cena-pt"></p></div><div class="fx-cena-bar"><i><b></b></i><i><b></b></i><i><b></b></i></div></div>`
  + `</section>`
  + `<section class="vsl-section fx-sec "><p class="fx-tag fx-in">YOUR ROUTE</p><h2 class="fx-h fx-in">What changes in your Spanish</h2><div class="fx-tl"><span class="enche"></span>`
  + `<div class="fx-et"><small>First scene</small><h3>The blur starts to sound clear</h3><p>You notice they're speaking at a normal speed.</p></div>`
  + `<div class="fx-et"><small>In a matter of days</small><h3>Your first full episode</h3><p>From start to finish, 100% in Spanish, no subtitles.</p></div>`
  + `<div class="fx-et"><small>5 episodes</small><h3>Your Spanish levels up</h3><p>You understand your first complete speeches, and speaking starts to come out on autopilot.</p></div>`
  + `<div class="fx-et"><small>From there on</small><h3>Essential fluency</h3><p>Series without subtitles, real conversations, travel. Immersion itself makes you more fluent every day.</p></div>`
  + `</div>${CTA("I WANT TO START NOW")}</section>`
  + `<section class="vsl-section fx-sec "><p class="fx-tag fx-in">THE METHOD</p><h2 class="fx-h fx-in">See the app in action</h2><p class="fx-p fx-in">This is how you train with real series every day.</p>${dr}</section>`
  + `<section class="vsl-section fx-sec "><p class="fx-tag fx-in">THE PHASES</p><h2 class="fx-h fx-in">From your ear to immersion</h2><div class="fx-fases">`
  + `<div class="fx-fase fx-in"><b>PHASE 1</b><div><span>Ear training</span><small>Scene by scene, no subtitles, until the blur turns into words.</small></div></div>`
  + `<div class="fx-fase fx-in"><b>PHASE 2</b><div><span>Speaking training</span><small>You watch, mimic the character, and the words start coming out.</small></div></div>`
  + `<div class="fx-fase fx-in"><b>PHASE 3</b><div><span>Route to immersion</span><small>Full episodes, then other series. Spanish becomes a habit.</small></div></div>`
  + `</div></section>`
  + `<section class="vsl-section fx-sec "><div class="fx-gar fx-in"><img class="fx-selo" src="/shield-guarantee.png" alt="Guarantee" loading="lazy"><h2 class="fx-h" style="margin-bottom:8px">Zero risk for you</h2><p class="fx-p" style="margin-bottom:0">If it's not for you, you get 100% of your money back.</p><div class="fx-gar-n"><div><b>7 days</b><span>unconditional guarantee, no questions asked</span></div><div><b>90 days</b><span>extended guarantee to apply the method</span></div></div></div></section>`
  + `<section class="vsl-section fx-sec "><p class="fx-tag">QUESTIONS</p><div class="fx-faq">`
  + `<details><summary>Do I need to know any Spanish?</summary><p>No. It works if you're starting from zero and if you've studied before but freeze when it's time to understand and speak.</p></details>`
  + `<details><summary>How much time per day?</summary><p>30 minutes already makes a difference, and a lot of the ear training can be done while you do other things.</p></details>`
  + `<details><summary>Does it work on my phone?</summary><p>Yes. The app runs on your phone, tablet and computer.</p></details>`
  + `<details><summary>How do I get a refund?</summary><p>Inside Hotmart, with a single click, within 7 days. No questions and no forms.</p></details>`
  + `<details><summary>Is there support?</summary><p>Yes, on WhatsApp, to answer questions and fine-tune your training.</p></details>`
  + `</div></section>`;
{ const ini = '<section class="vsl-section fx-sec "><div class="fx-faixa"'; const i = s.indexOf(ini); if (i < 0) falha(ini);
  const q = s.indexOf('<p class="fx-tag">PERGUNTAS</p>', i); if (q < 0) falha("PERGUNTAS"); const j = s.indexOf("</section>", q) + 10;
  s = s.slice(0, i) + MIOLO + s.slice(j); }

// ── 5) JS das seções que ficaram ──
troca("n.textContent='FRIENDS · CENA '+x[4];", "n.textContent='MONEY HEIST · SCENE '+x[4];");
todas("v.muted?'ouvir':'som ligado'", "v.muted?'listen':'sound on'");
{ const a = s.indexOf('var C=[[0,"Séries"'); if (a < 0) falha("C da demo"); const b = s.indexOf("]],", a) + 2;
  const C = [[0, "Series", "You pick a real series: Money Heist, Elite or Narcos."], [7.6, "Scene", "One scene, no subtitles. It sounds like one big blur."], [12.8, "Repeat", "Tap repeat. Same scene, until your ear separates the words."], [16.8, "Script", "ES shows exactly what they said. EN only if you need it."], [25.2, "Rate", "Rate the scene. The app decides when it comes back, so it sticks."], [30.6, "Speak", "Say the line. A.I. scores your pronunciation on the spot."], [46.6, "Audio mode", "Audio mode plays each scene 3 times, screen off."], [999, "Earbuds", "Then the scenes keep playing in your earbuds while you do other things."]];
  s = s.slice(0, a) + "var C=" + JSON.stringify(C) + s.slice(b); }
{ const a = s.indexOf('F=["There'); if (a < 0) falha("F da demo"); const b = s.indexOf("]", a) + 1;
  s = s.slice(0, a) + 'F=["Berlín no está en condiciones.","A ver, quiero las máquinas funcionando.","Tú eres una mujer libre.","¿Tenéis miedo?","Yo también tengo miedo.","Aquí dentro yo soy tu jefa."]' + s.slice(b); }
troca("if(t>=35){entra()}", "if(t>=900){entra()}");
troca("vt.textContent='cenas 1 a 8 em repetição · volta '", "vt.textContent='scenes 1 to 8 on repeat · round '");
troca("url(/app/c6.jpg) center/cover;filter:blur(18px)", "url(/trick/c2.jpg) center/cover;filter:blur(18px)");

// presell (capa) e modos do player
troca("+'<div style=\"display:flex;align-items:center;justify-content:center;gap:10px;font-size:clamp(34px,10.2vw,42px);font-weight:900;letter-spacing:-.04em;line-height:1\"><span>Truque</span>",
  "+'<div style=\"display:flex;align-items:center;justify-content:center;gap:10px;font-size:clamp(34px,10.2vw,42px);font-weight:900;letter-spacing:-.04em;line-height:1\"><span>Simple</span>");
troca("animation:psCarimbo .5s .25s cubic-bezier(.2,1.6,.4,1) both\">Simples</span></div>'", "animation:psCarimbo .5s .25s cubic-bezier(.2,1.6,.4,1) both\">Trick</span></div>'");
troca("letter-spacing:-.01em\">pra aprender inglês com <span style=\"display:inline-block;background:#111;color:#fff;border-radius:9px;padding:6px 11px 5px;font-weight:900;letter-spacing:.14em;font-size:.86em\">FRIENDS</span></div>'",
  "letter-spacing:-.01em\">to learn Spanish with <span style=\"display:inline-block;background:#000;color:#E50914;border-radius:9px;padding:6px 11px 5px;font-weight:900;letter-spacing:.14em;font-size:.86em\">NETFLIX</span></div>'");
troca('<video src="/app/demo-real.mp4?v=2" poster="/app/demo-real-cena.jpg" muted autoplay playsinline preload="auto" style="width:100%;height:100%;object-fit:cover;display:block;background:#fff url(/app/demo-real-cena.jpg) center/cover"></video>',
  '<video src="/netflix/presell-app.mp4" poster="/netflix/presell-app.jpg" muted autoplay playsinline preload="auto" style="width:100%;height:100%;object-fit:cover;object-position:top;display:block;background:#0b0b12 url(/netflix/presell-app.jpg) center/cover"></video>');
troca("var A=6.5,B=16.5;", "var A=0,B=11.2;");
troca('<video src="/app/c1.mp4" poster="/app/c1.jpg" muted autoplay loop playsinline preload="auto"', '<video src="/trick/c1.mp4" poster="/trick/c1.jpg" muted autoplay loop playsinline preload="auto"');
troca('<img src="/app/app-cena-pt.jpg" alt="" width="540" height="1170">', '<img src="/netflix/step2.jpg" alt="" width="390" height="790">');

// ── 6) textos (HTML e JS) ──
const T = [
  ["<meta name=\"robots\" content=\"index, follow\">", "<meta name=\"robots\" content=\"noindex, nofollow\">"],
  ["https://fluencyroute.com.br/og-image.png", "https://fluencyroute.com.br/netflix/og.jpg"],
  ["<title>Fluency Route: inglês com Friends</title>", "<title>The Simple Trick to Learn Spanish With Netflix · Fluency Route</title>"],
  ["Aprenda inglês de verdade ouvindo música. Método científico baseado em repetição musical que hackeia seu cérebro pra adquirir inglês naturalmente.", "A simple trick to learn Spanish with real series. Train your ear scene by scene until you understand your first episode with no subtitles."],
  ['content="pt_BR"', 'content="en_US"'],
  ['<strong style="font-weight:800;color:#111;letter-spacing:.03em">TRUQUE SIMPLES</strong>', '<strong style="font-weight:800;color:#111;letter-spacing:.03em">SIMPLE TRICK</strong>'],
  ['pra aprender inglês com <span style="color:#111;font-weight:800;background:linear-gradient(transparent 62%,#bff9ff 62%)">FRIENDS</span>', 'to learn Spanish with <span style="color:#E50914;font-weight:900;background:linear-gradient(transparent 62%,#ffd9db 62%)">NETFLIX</span>'],
  ["Truque simples pra aprender inglês com Friends", "The simple trick to learn Spanish with Netflix series"],
  ["Seu vídeo já começou", "Your video has started"],
  ["Clique para ouvir", "Tap to listen"],
  ["toque em qualquer lugar do vídeo", "tap anywhere on the video"],
  ["Você já começou a assistir esse vídeo", "You already started watching this video"],
  ["Continuar assistindo?", "Keep watching?"],
  ["Assistir do início?", "Start over?"],
  ["Assista com som ativado", "Watch with sound on"],
  ["JUNTE-SE À NOVA TURMA", "JOIN THE NEW CLASS"],
  ["Rota da Fluência Essencial", "Fluency Route · Spanish"],
  ["O app que treina o seu ouvido com Friends", "The app that trains your ear with real series"],
  ["<b>Sua tutora</b> sabe o seu nível", "<b>A.I.</b> scores your accent"],
  ["QUERO FAZER PARTE", "I WANT IN"],
  ["Comece sua jornada rumo à <span", "Start your journey to <span"],
  ["fluência essencial</span> hoje", "essential fluency</span> in Spanish today"],
  ["Todos os direitos reservados", "All rights reserved"],
  ["'ouvir'", "'listen'"],
  // JS: player, post do IG, comentários
  ["Conteúdo bloqueado", "Content locked"],
  ["Toque para desbloquear", "Tap to unlock"],
  ["Toque para continuar", "Tap to continue"],
  ["TOQUE PARA CONTINUAR", "TAP TO CONTINUE"],
  ["Toque para ouvir", "Tap to listen"],
  ["Continuar o vídeo", "Resume the video"],
  ["Ativar o som do vídeo", "Turn on the video sound"],
  ["'mais'", "'more'"],
  ["agora · só você vê até ser aprovado", "now · only you can see it until it’s approved"],
  ["' curtida':' curtidas'", "' like':' likes'"],
  ["'Curtido':'Curtir'", "'Liked':'Like'"],
  ["'Descurtir':'Curtir'", "'Unlike':'Like'"],
  ["'Comentar'", "'Comment'"],
  ["'Adicione um comentário...'", "'Add a comment...'"],
  ["'@ do Instagram'", "'Instagram @'"],
  ["'Publicar'", "'Post'"],
  ["'Comentários do YouTube · '", "'YouTube comments · '"],
  ["'Comentários do YouTube'", "'YouTube comments'"],
  ["'Ver mais comentários ('", "'View more comments ('"],
  ["'420.612 visualizações'", "'420,612 views'"],
  ["'7,1 mil'", "'7.1K'"],
  // presell e modos do player
  ["Você entende o que<br>ela falou?", "Do you understand<br>what she said?"],
  [">Não entendi<", ">I didn’t get it<"],
  [">Entendi<", ">I got it<"],
  ["Responde pra continuar", "Answer to continue"],
  ["TESTE DE 3 SEGUNDOS", "3-SECOND TEST"],
  ["FRIENDS · SEM LEGENDA", "MONEY HEIST · NO SUBTITLES"],
  ["enquanto faz outras coisas do seu dia", "while you go about your day"],
  ["PASSO 1 DE 2", "STEP 1 OF 2"],
  ["enquanto faz outras coisas, só com 1&nbsp;fone de ouvido", "while you do other things, with just 1&nbsp;earbud"],
  ["repete a cena</div>", "repeat the scene</div>"],
  ["treino de fala</div>", "speaking practice</div>"],
  [">TRUQUE SIMPLES</span>", ">SIMPLE TRICK</span>"],
  [">pra aprender inglês com <span style=\"color:#4ECDC4\">FRIENDS</span>", ">to learn Spanish with <span style=\"color:#E50914\">NETFLIX</span>"],
];
for (const [a, b] of T) { if (!s.includes(a)) { console.log("(não tem, ok)", a.slice(0, 70)); continue; } todas(a, b); }

// cores: roxo da VSL da Sophia (igual à LATAM) no lugar do verde-água da BR
s = s
  .replace(/#4ecdc4/gi, "#9D7BFF").replace(/78, ?205, ?196/g, "157,123,255")
  .replace(/#12b5ac/gi, "#6D3FF2").replace(/18, ?181, ?172/g, "109,63,242")
  .replace(/#0b6e68/gi, "#4A2BB0").replace(/#03201d/gi, "#14111F")
  .replace(/#a78bfa/gi, "#C9B8FF").replace(/167, ?139, ?250/g, "201,184,255")
  .replace(/#00dfff/gi, "#9D7BFF").replace(/#22d4a8/gi, "#6D3FF2").replace(/#3ba89e/gi, "#4A2BB0");
// o app de espanhol é escuro: celular da demo com tela e barra de status escuras
s = s.replace("</head>", "<style>/* Trick: app escuro */.dr-tela,.dr-tela video{background:#0b0b12!important}.dr-st{background:#0b0b12!important;color:#fff!important}.dr-st svg rect,.dr-st svg path{fill:#fff!important;stroke:#fff}.cta-btn{color:#fff!important;text-shadow:0 1px 2px #0006!important}</style></head>");

// sobrou português?
const resto = (s.replace(/<script[\s\S]*?<\/script>/g, (m) => m.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")).match(/>[^<>]*\b(você|não|seu|sua|pra|inglês|aula|cena|vídeo|curtir|comentário)\b[^<>]*</gi) || []);
if (resto.length) console.log("ATENÇÃO, português que sobrou:", resto.slice(0, 12));
fs.writeFileSync(path.join(PUB, "vsl-trick.html"), s);
console.log("ok public/vsl-trick.html", s.length, "oferta", OFERTA);
