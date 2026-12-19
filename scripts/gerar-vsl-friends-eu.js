// Gera public/it-friends.html (/it/friends) e public/fr-friends.html (/fr/friends) = a /es/friends (public/es-friends.html) da Manuela
// em italiano e francês (11/12/2026, pedido do Marcos: "imita a LATAM só que francês e italiano, deixa a Meta dizer qual é melhor").
// Mesmo layout, presell, player e seções da /es/friends; troca:
//  - VSL = Friends IT/FR da Manuela (HLS em media.srv1198551.hstgr.cloud/vsl-it | vsl-fr, VPS primeiro); botão no instante em que ela diz
//    "clica no botão aqui embaixo" (calculado do words.ts + cortes.ts da composição em ~/my-video/src/friends-<lg>, igual aos 759 s da LATAM)
//  - oferta €67 (era €97 até 11/12) pagamento único na Hotmart (produto/oferta de cada língua), garantia 30 dias + 90
//  - pixel FLUENCY EUROPA 1575894534373314 + CAPI /api/track-eu, funnel_events 'ingles-it' / 'ingles-fr', país pelo fuso
//  - comentários reais neutros (os mesmos da LATAM), traduzidos fiéis: public/<lg>-yt-comentarios.json
// Uso: node scripts/gerar-vsl-friends-eu.js   (gera as duas)
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
const BASE = fs.readFileSync(path.join(PUB, "es-friends.html"), "utf8");
const PIXEL = "1575894534373314";
// Hotmart (11/12): produto + oferta €67 (era €97 até 11/12) de cada língua. Preencher quando criar na Hotmart.
const CHECK = {
  it: process.env.HOTMART_IT || "https://pay.hotmart.com/D108906993Y?off=qrafnhsf", // produto 9223387
  fr: process.env.HOTMART_FR || "https://pay.hotmart.com/M108907015G?off=9zc64hqs", // produto 9223400
};
const PRECO = { it: 49, fr: 67 }; // 13/12: IT 67 → 49 (teste de ticket)
const SELO_IT = '<div style="display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px;padding:13px 16px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.045)"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span style="text-align:left;font-size:13px;line-height:1.35;color:rgba(255,255,255,.8)"><b style="color:#fff">Checkout sicuro</b><br>Pagamento protetto da</span><img src="/hotmart-logo.svg" alt="Hotmart" width="85" height="24" style="flex:none;display:block"></div><p style="font-size:12px;line-height:1.4;color:rgba(255,255,255,.6);text-align:center;margin-top:12px">IVA inclusa. Paghi 49 €, senza costi aggiuntivi.</p>';
const FRASE_BOTAO = { it: "E adesso puoi già cliccare", fr: "Et maintenant, tu peux déjà cliquer" };
let tempoFrase = null;
try { tempoFrase = require("C:/Users/Asus/vsl-europa/tempo-frase.cjs"); } catch (e) { /* fora da máquina do Marcos: usa o valor salvo abaixo */ }
const DELAY_SALVO = { it: 789, fr: 703 };

// [es (texto da /es/friends), it, fr] — HTML e JS
const T = [
  ['<html lang="es"', '<html lang="it"', '<html lang="fr"'],
  ["<title>Fluency Route: inglés con Friends</title>", "<title>Fluency Route: l'inglese con Friends</title>", "<title>Fluency Route : l'anglais avec Friends</title>"],
  ['letter-spacing:.03em">TRUCO SIMPLE</strong>', 'letter-spacing:.03em">TRUCCO SEMPLICE</strong>', 'letter-spacing:.03em">ASTUCE SIMPLE</strong>'],
  ["para aprender inglés con <span", "per imparare l'inglese con <span", "pour apprendre l'anglais avec <span"],
  ["Truco simple para aprender inglés con Friends", "Il trucco semplice per imparare l'inglese con Friends", "L'astuce simple pour apprendre l'anglais avec Friends"],
  ["Tu video ya empezó", "Il tuo video è già iniziato", "Ta vidéo a déjà commencé"],
  ["Haz clic para escuchar", "Clicca per ascoltare", "Clique pour écouter"],
  ["toca en cualquier parte del video", "tocca in qualsiasi punto del video", "touche n'importe où sur la vidéo"],
  ["Ya empezaste a ver este video", "Hai già iniziato a guardare questo video", "Tu as déjà commencé à regarder cette vidéo"],
  ["¿Seguir viendo?", "Continuare a guardare?", "Continuer à regarder ?"],
  ["¿Ver desde el inicio?", "Guardare dall'inizio?", "Regarder depuis le début ?"],
  ["Mira con el sonido activado", "Guarda con l'audio attivo", "Regarde avec le son activé"],
  ["ÚNETE AL NUEVO GRUPO", "ENTRA NEL NUOVO GRUPPO", "REJOINS LE NOUVEAU GROUPE"],
  ["Ruta de la Fluidez Esencial", "Il Percorso della Fluenza Essenziale", "La Route de la Fluidité Essentielle"],
  ["La app que entrena tu oído con Friends", "L'app che allena il tuo orecchio con Friends", "L'appli qui entraîne ton oreille avec Friends"],
  ["<b>Tu tutora</b> conoce tu nivel", "<b>La tua tutor</b> conosce il tuo livello", "<b>Ta tutrice</b> connaît ton niveau"],
  ['<span class="fr-de">De <span', '<span class="fr-de">Invece di <span', '<span class="fr-de">Au lieu de <span'],
  ['line-through; color: rgb(255, 107, 107);">USD 197</span>', 'line-through; color: rgb(255, 107, 107);">67 €</span>', 'line-through; color: rgb(255, 107, 107);">297 €</span>'], // 13/12: IT "de 67 por 49" (a VSL fala 67)
  ['<span class="fr-v">USD 47</span>', '<span class="fr-v">49 €</span>', '<span class="fr-v">67 €</span>'], // 11/12 noite: imposto EMBUTIDO na oferta Hotmart (IT e FR), checkout cobra 67 redondo
  ['<span class="fr-parc">Plan Anual · pago único</span>', '<span class="fr-parc">Piano annuale · pagamento unico</span>', '<span class="fr-parc">Plan annuel · paiement unique</span>'],
  ["Hoy por solo:", "Oggi a soli:", "Aujourd'hui pour seulement :"],
  ["QUIERO SER PARTE", "VOGLIO ENTRARE", "JE VEUX EN FAIRE PARTIE"],
  ["QUIERO EMPEZAR AHORA", "VOGLIO INIZIARE ADESSO", "JE VEUX COMMENCER MAINTENANT"],
  [">EL RESULTADO<", ">IL RISULTATO<", ">LE RÉSULTAT<"],
  ["En días, entiendes tu primer episodio de Friends", "In pochi giorni capisci il tuo primo episodio di Friends", "En quelques jours, tu comprends ton premier épisode de Friends"],
  ["100% en inglés, sin subtítulos", "100% in inglese, senza sottotitoli", "100 % en anglais, sans sous-titres"],
  ["Es esta escena. Hoy suena enredada. Después del entrenamiento, entiendes cada palabra.", "È questa scena. Oggi suona impastata. Dopo l'allenamento, capisci ogni parola.", "C'est cette scène. Aujourd'hui, elle sonne embrouillée. Après l'entraînement, tu comprends chaque mot."],
  ["FRIENDS · ESCENA ", "FRIENDS · SCENA ", "FRIENDS · SCÈNE "],
  ["Activar el sonido de la escena", "Attiva l'audio della scena", "Activer le son de la scène"],
  ["<span>escuchar</span>", "<span>ascolta</span>", "<span>écouter</span>"],
  ["de lo que se dice en el episodio 2 ya apareció en el episodio 1. Llegas al segundo episodio sabiendo la mayor parte.", "di quello che si dice nell'episodio 2 è già apparso nell'episodio 1. Arrivi al secondo episodio sapendone già la maggior parte.", "de ce qui se dit dans l'épisode 2 est déjà apparu dans l'épisode 1. Tu arrives au deuxième épisode en connaissant déjà l'essentiel."],
  ["Solo en el primer episodio", "Solo nel primo episodio", "Rien que dans le premier épisode"],
  ["Y las <b", "E le <b", "Et les <b"],
  ["500 palabras</b> más usadas cubren", "500 parole</b> più usate coprono", "500 mots</b> les plus utilisés couvrent"],
  ["de todos los diálogos de Friends.", "di tutti i dialoghi di Friends.", "de tous les dialogues de Friends."],
  [">TU RUTA<", ">IL TUO PERCORSO<", ">TA ROUTE<"],
  ["Lo que cambia en tu inglés", "Cosa cambia nel tuo inglese", "Ce qui change dans ton anglais"],
  ["<small>Primera escena</small><h3>Lo enredado empieza a sonar nítido</h3><p>Te das cuenta de que hablan a una velocidad normal.</p>", "<small>Prima scena</small><h3>L'impastato comincia a diventare nitido</h3><p>Ti accorgi che parlano a una velocità normale.</p>", "<small>Première scène</small><h3>L'embrouillé commence à devenir net</h3><p>Tu te rends compte qu'ils parlent à une vitesse normale.</p>"],
  ["<small>En cuestión de días</small><h3>Tu primer episodio completo</h3><p>20 minutos de conversación, de principio a fin, 100% en inglés y sin subtítulos.</p>", "<small>Nel giro di pochi giorni</small><h3>Il tuo primo episodio intero</h3><p>20 minuti di conversazione, dall'inizio alla fine, 100% in inglese e senza sottotitoli.</p>", "<small>En quelques jours</small><h3>Ton premier épisode en entier</h3><p>20 minutes de conversation, du début à la fin, 100 % en anglais et sans sous-titres.</p>"],
  ["<small>5 episodios</small><h3>Tu inglés sube de nivel</h3><p>Entiendes tus primeros discursos completos y el habla empieza a salir en automático.</p>", "<small>5 episodi</small><h3>Il tuo inglese sale di livello</h3><p>Capisci i tuoi primi discorsi completi e il parlato comincia a uscire in automatico.</p>", "<small>5 épisodes</small><h3>Ton anglais change de niveau</h3><p>Tu comprends tes premiers discours complets et l'anglais parlé commence à sortir tout seul.</p>"],
  ["<small>De ahí en adelante</small><h3>Inglés operativo</h3><p>Películas sin subtítulos, conversación en inglés, libros en el original. La propia inmersión te vuelve más fluido cada día.</p>", "<small>Da lì in poi</small><h3>Inglese operativo</h3><p>Film senza sottotitoli, conversazioni in inglese, libri in lingua originale. L'immersione stessa ti rende più fluente ogni giorno.</p>", "<small>À partir de là</small><h3>Anglais opérationnel</h3><p>Des films sans sous-titres, des conversations en anglais, des livres en VO. L'immersion elle-même te rend plus fluide chaque jour.</p>"],
  [">LA PRUEBA<", ">LA PROVA<", ">LA PREUVE<"],
  ["Lo que dicen <em>los alumnos</em>", "Cosa dicono <em>gli studenti</em>", "Ce que disent <em>les élèves</em>"],
  ['<b style="color:#fff">4.099 valoraciones</b> de alumnos', '<b style="color:#fff">4.099 recensioni</b> di studenti', '<b style="color:#fff">4 099 avis</b> d\'élèves'],
  ["Comentarios reales en YouTube", "Commenti reali su YouTube", "Vrais commentaires sur YouTube"],
  ["No entrenes hasta acertar, entrena hasta que sea imposible equivocarte...", "Non allenarti finché non ti riesce, allenati finché sbagliare diventa impossibile...", "Ne t'entraîne pas jusqu'à réussir, entraîne-toi jusqu'à ce qu'il soit impossible de te tromper..."],
  ["Doy clases particulares de inglés, viví y me gradué en USA. Hoy mismo le dije a una alumna que la única diferencia entre mi inglés y el de ella está en cuántas veces, de forma repetitiva, escuché y apliqué. No hay secreto.", "Do lezioni private di inglese, ho vissuto e mi sono laureata negli USA. Proprio oggi ho detto a una studentessa che l'unica differenza tra il mio inglese e il suo sta in quante volte, in modo ripetitivo, ho ascoltato e applicato. Non c'è nessun segreto.", "Je donne des cours particuliers d'anglais, j'ai vécu et j'ai fait mes études aux USA. Aujourd'hui même, j'ai dit à une élève que la seule différence entre mon anglais et le sien, c'est le nombre de fois où j'ai écouté et appliqué, de façon répétitive. Il n'y a pas de secret."],
  ["Estudio hace unos 10 años por mi cuenta, estancado en el nivel B2. Logro ver tranquilamente en inglés, pero el hablar nunca evolucionó. Ahora descubrí por qué.", "Studio da circa 10 anni da solo, fermo al livello B2. Riesco a guardare tranquillamente cose in inglese, ma il parlato non è mai migliorato. Adesso ho scoperto perché.", "J'étudie seul depuis une dizaine d'années, bloqué au niveau B2. J'arrive à regarder des choses en anglais tranquillement, mais l'oral n'a jamais progressé. Maintenant, j'ai compris pourquoi."],
  [">EL MÉTODO<", ">IL METODO<", ">LA MÉTHODE<"],
  ["Mira la app funcionando", "Guarda l'app in azione", "Regarde l'appli en action"],
  ["Así entrenas con Friends todos los días.", "Ecco come ti alleni con Friends ogni giorno.", "Voilà comment tu t'entraînes avec Friends tous les jours."],
  ["la app de Fluency Route", "l'app di Fluency Route", "l'appli Fluency Route"],
  ['aria-label="La app de Fluency Route"', 'aria-label="L\'app di Fluency Route"', 'aria-label="L\'appli Fluency Route"'],
  [">LAS FASES<", ">LE FASI<", ">LES PHASES<"],
  ["Del oído a la inmersión", "Dall'orecchio all'immersione", "De l'oreille à l'immersion"],
  ["<span>Entrenamiento de oído</span><small>Escena por escena, sin subtítulos, hasta que lo enredado se vuelve palabra.</small>", "<span>Allenamento dell'orecchio</span><small>Scena dopo scena, senza sottotitoli, finché l'impastato non diventa parole.</small>", "<span>Entraînement de l'oreille</span><small>Scène par scène, sans sous-titres, jusqu'à ce que l'embrouillé devienne des mots.</small>"],
  ["<span>Entrenamiento de habla</span><small>Miras, imitas la manera del personaje y el habla empieza a salir.</small>", "<span>Allenamento del parlato</span><small>Guardi, imiti il modo di parlare del personaggio e il parlato comincia a uscire.</small>", "<span>Entraînement de l'oral</span><small>Tu regardes, tu imites la façon de parler du personnage et l'anglais commence à sortir.</small>"],
  ["<span>Ruta hacia la inmersión</span><small>Episodio completo, después otras series. El inglés se vuelve hábito.</small>", "<span>Verso l'immersione</span><small>Episodio intero, poi altre serie. L'inglese diventa un'abitudine.</small>", "<span>Vers l'immersion</span><small>Épisode entier, puis d'autres séries. L'anglais devient une habitude.</small>"],
  ['alt="Garantía"', 'alt="Garanzia"', 'alt="Garantie"'],
  ["Riesgo cero para ti", "Rischio zero per te", "Zéro risque pour toi"],
  ["Si no es para ti, te devolvemos el 100% de tu dinero.", "Se non fa per te, ti restituiamo il 100% dei tuoi soldi.", "Si ce n'est pas pour toi, on te rembourse 100 % de ton argent."],
  ["<b>7 días</b><span>garantía incondicional, sin preguntas</span>", "<b>30 giorni</b><span>garanzia incondizionata, senza domande</span>", "<b>30 jours</b><span>garantie inconditionnelle, sans questions</span>"],
  ["<b>90 días</b><span>garantía extendida para aplicar el método</span>", "<b>90 giorni</b><span>garanzia estesa per applicare il metodo</span>", "<b>90 jours</b><span>garantie étendue pour appliquer la méthode</span>"],
  [">PREGUNTAS<", ">DOMANDE<", ">QUESTIONS<"],
  ["<summary>¿Necesito saber inglés antes?</summary><p>No. Funciona para quien está empezando y para quien ya estudió pero se traba a la hora de entender y hablar.</p>", "<summary>Devo già sapere l'inglese?</summary><p>No. Funziona per chi sta iniziando e per chi ha già studiato ma si blocca quando deve capire e parlare.</p>", "<summary>Je dois déjà parler anglais ?</summary><p>Non. Ça marche pour ceux qui débutent et pour ceux qui ont déjà étudié mais qui bloquent au moment de comprendre et de parler.</p>"],
  ["<summary>¿Cuánto tiempo al día?</summary><p>30 minutos ya hacen la diferencia, y buena parte del entrenamiento de oído se puede hacer mientras haces otras cosas.</p>", "<summary>Quanto tempo al giorno?</summary><p>30 minuti fanno già la differenza, e buona parte dell'allenamento dell'orecchio si può fare mentre fai altre cose.</p>", "<summary>Combien de temps par jour ?</summary><p>30 minutes font déjà la différence, et une bonne partie de l'entraînement de l'oreille peut se faire pendant que tu fais autre chose.</p>"],
  ["<summary>¿Funciona en el celular?</summary><p>Sí. La aplicación funciona en el celular, en la tablet y en la computadora.</p>", "<summary>Funziona sul telefono?</summary><p>Sì. L'app funziona sul telefono, sul tablet e sul computer.</p>", "<summary>Ça marche sur le téléphone ?</summary><p>Oui. L'appli fonctionne sur téléphone, tablette et ordinateur.</p>"],
  ["<summary>¿Tiene soporte?</summary><p>Sí, por WhatsApp, para resolver dudas y ajustar tu entrenamiento.</p>", "<summary>C'è assistenza?</summary><p>Sì, via e-mail, per chiarire i dubbi e adattare il tuo allenamento.</p>", "<summary>Il y a un support ?</summary><p>Oui, par e-mail, pour répondre à tes questions et ajuster ton entraînement.</p>"],
  ["Empieza hoy tu camino hacia la <span", "Inizia oggi il tuo percorso verso la <span", "Commence aujourd'hui ta route vers la <span"],
  ["fluidez esencial</span>", "fluenza essenziale</span>", "fluidité essentielle</span>"],
  ["Todos los derechos reservados", "Tutti i diritti riservati", "Tous droits réservés"],
  ["Un truco simple para aprender inglés con Friends. Entrena tu oído escena por escena, hasta entender tu primer episodio sin subtítulos.", "Un trucco semplice per imparare l'inglese con Friends. Allena l'orecchio scena dopo scena, fino a capire il tuo primo episodio senza sottotitoli.", "Une astuce simple pour apprendre l'anglais avec Friends. Entraîne ton oreille scène par scène, jusqu'à comprendre ton premier épisode sans sous-titres."],
  ["'escuchar'", "'ascolta'", "'écouter'"],
  // JS: player, IG, comentários
  ["Toca para desbloquear", "Tocca per sbloccare", "Touche pour débloquer"],
  ["Toca para continuar", "Tocca per continuare", "Touche pour continuer"],
  ["TOCA PARA CONTINUAR", "TOCCA PER CONTINUARE", "TOUCHE POUR CONTINUER"],
  ["Toca para escuchar", "Tocca per ascoltare", "Touche pour écouter"],
  ["Continuar el video", "Continua il video", "Continuer la vidéo"],
  ["Activar el sonido del video", "Attiva l'audio del video", "Activer le son de la vidéo"],
  ["'más'", "'altro'", "'plus'"],
  ["ahora · solo tú lo ves hasta que sea aprobado", "adesso · lo vedi solo tu finché non viene approvato", "maintenant · toi seul le vois jusqu'à son approbation"],
  ["' me gusta':' me gusta'", "' mi piace':' mi piace'", "' j\\'aime':' j\\'aime'"],
  ["'Te gusta':'Me gusta'", "'Ti piace':'Mi piace'", "'Tu aimes':'J\\'aime'"],
  ["'Ya no me gusta':'Me gusta'", "'Non mi piace più':'Mi piace'", "'Je n\\'aime plus':'J\\'aime'"],
  ["'Comentar'", "'Commenta'", "'Commenter'"],
  ["'Agrega un comentario...'", "'Aggiungi un commento...'", "'Ajoute un commentaire...'"],
  ["'@ de Instagram'", "'@ di Instagram'", "'@ Instagram'"],
  ["'Publicar'", "'Pubblica'", "'Publier'"],
  ["'Comentarios de YouTube'", "'Commenti di YouTube'", "'Commentaires YouTube'"],
  ["'Comentarios de YouTube · '", "'Commenti di YouTube · '", "'Commentaires YouTube · '"],
  ["'Ver más comentarios ('", "'Altri commenti ('", "'Voir plus de commentaires ('"],
  ["'420.612 reproducciones'", "'420.612 visualizzazioni'", "'420 612 vues'"],
  // presell e modos do player
  ["¿Entiendes lo que<br>ella dijo?", "Capisci quello che<br>ha detto?", "Tu comprends ce<br>qu'elle a dit ?"],
  [">No entendí<", ">Non ho capito<", ">Je n'ai pas compris<"],
  [">Entendí<", ">Ho capito<", ">J'ai compris<"],
  ["Responde para continuar", "Rispondi per continuare", "Réponds pour continuer"],
  ["PRUEBA DE 3 SEGUNDOS", "TEST DI 3 SECONDI", "TEST DE 3 SECONDES"],
  ["FRIENDS · SIN SUBTÍTULOS", "FRIENDS · SENZA SOTTOTITOLI", "FRIENDS · SANS SOUS-TITRES"],
  ["mientras haces otras cosas, solo con 1&nbsp;audífono", "mentre fai altre cose, solo con 1&nbsp;auricolare", "pendant que tu fais autre chose, avec 1&nbsp;seul écouteur"],
  ["mientras haces otras cosas en tu día", "mentre fai altre cose durante la giornata", "pendant que tu fais autre chose dans ta journée"],
  [">TRUCO SIMPLE<", ">TRUCCO SEMPLICE<", ">ASTUCE SIMPLE<"],
  ["<span>Truco</span>", "<span>Trucco</span>", "<span>Astuce</span>"],
  [">Simple</span>", ">Semplice</span>", ">Simple</span>"],
  ["PASO 1 DE 2", "PASSO 1 DI 2", "ÉTAPE 1 SUR 2"],
  ["repite la escena</div>", "ripeti la scena</div>", "répète la scène</div>"],
  ["entrenamiento de habla</div>", "allenamento del parlato</div>", "entraînement de l'oral</div>"],
  ["sonido activado", "audio attivo", "son activé"],
  // cenas de Friends (legenda traduzida)
  ["No hay nada que contar. Es solo un chico con el que trabajo.", "Non c'è niente da raccontare. È solo un tizio con cui lavoro.", "Il n'y a rien à raconter. C'est juste un gars avec qui je travaille."],
  ["Ok, todos relájense. Esto ni siquiera es una cita.", "Ok, calmatevi tutti. Non è nemmeno un appuntamento.", "Ok, tout le monde se calme. Ce n'est même pas un rendez-vous."],
  ["A mí me suena a una cita.", "A me sembra proprio un appuntamento.", "Moi, ça me paraît être un rendez-vous."],
];

function gera(lg) {
  let s = BASE;
  const k = lg === "it" ? 1 : 2;
  const falha = (m) => { console.error(`[${lg}] NÃO ACHEI:`, m.slice(0, 110)); process.exit(1); };
  const troca = (a, b) => { if (!s.includes(a)) falha(a); s = s.replace(a, b); };
  const todas = (a, b) => { if (!s.includes(a)) falha(a); s = s.split(a).join(b); };
  // ── tracking, oferta, player ──
  troca("var PIXEL='604755389004843'; /* pixel LATAM */", `var PIXEL='${PIXEL}'; /* pixel FLUENCY EUROPA (IT+FR) */`);
  todas("facebook.com/tr?id=604755389004843", "facebook.com/tr?id=" + PIXEL);
  const ck = CHECK[lg];
  todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&amp;checkoutMode=10", ck.replace(/&/g, "&amp;") + "&amp;checkoutMode=10");
  todas("https://pay.hotmart.com/P94218659Y?off=eun6d9uv&checkoutMode=10", ck + "&checkoutMode=10");
  troca("var VALUE=47.00;", "var VALUE=" + PRECO[lg] + ".00;");
  // 13/12 (Marcos): teste de preço na Itália, 49 € com o selo "últimas vagas com desconto" em cima do preço; a VSL continua falando 67
  if (lg === "it") todas('<span class="fr-de">', '<span style="display:inline-block;margin-bottom:12px;padding:7px 14px;border-radius:999px;background:rgba(255,107,107,.14);border:1px solid rgba(255,107,107,.5);color:#FF9B9B;font-size:14px;font-weight:800;line-height:1.2">*ultimi posti con lo sconto</span><br><span class="fr-de">');
  // 19/12 (Marcos): TESTE DE PREÇO NA FRANÇA, meio a meio. Metade vê 67 € (oferta 9zc64hqs), metade vê 49 € (oferta qy5phs1x,
  // funil Hotmart FRANCE A VIE 49 → /fr/a-vie-49 com vitalício 19 €) com a tarja de desconto igual à da Itália.
  // Sorteio fica no aparelho (localStorage fr_ab_prix); ?prix=49 ou ?prix=67 força. Medição: evento prix_ab (detail 49|67) por sessão
  // + a oferta/valor de cada venda (49 × 67). O variant da VSL NÃO muda (os relatórios por VSL continuam iguais).
  if (lg === "fr") troca("var CONTENT={", "var PRIX=(function(){try{var q=new URLSearchParams(location.search).get('prix');if(q==='49'||q==='67'){localStorage.setItem('fr_ab_prix',q);return q}var v=localStorage.getItem('fr_ab_prix');if(v!=='49'&&v!=='67'){v=Math.random()<0.5?'49':'67';localStorage.setItem('fr_ab_prix',v)}return v}catch(e){return '67'}})();\n"
    + "if(PRIX==='49'){CHECKOUT='https://pay.hotmart.com/M108907015G?off=qy5phs1x&checkoutMode=10';VALUE=49.00;}\n"
    + "function aplicaPrix(){if(PRIX!=='49')return;try{document.querySelectorAll('a.cta-btn').forEach(function(a){a.href=a.href.replace('off=9zc64hqs','off=qy5phs1x')});document.querySelectorAll('.fr-v').forEach(function(e){e.textContent='49 €'});document.querySelectorAll('.fr-de').forEach(function(e){if(e.getAttribute('data-p'))return;e.setAttribute('data-p','1');e.innerHTML='Au lieu de <span style=\"text-decoration: line-through; color: rgb(255, 107, 107);\">67 €</span>';var t=document.createElement('span');t.style.cssText='display:inline-block;margin-bottom:12px;padding:7px 14px;border-radius:999px;background:rgba(255,107,107,.14);border:1px solid rgba(255,107,107,.5);color:#FF9B9B;font-size:14px;font-weight:800;line-height:1.2';t.textContent='*dernières places à prix réduit';e.parentNode.insertBefore(document.createElement('br'),e);e.parentNode.insertBefore(t,e.previousSibling)})}catch(e){}}\n"
    + "aplicaPrix();document.addEventListener('DOMContentLoaded',aplicaPrix);setTimeout(function(){try{frTrack('prix_ab',PRIX)}catch(e){}},0);\n"
    + "var CONTENT={");
  todas("currency:'USD'", "currency:'EUR'");
  todas("content_name:'Ruta de la Fluidez Esencial'", "content_name:'Fluency Route " + lg.toUpperCase() + "'");
  todas("content_ids:['fluency-latam-annual']", "content_ids:['fluency-" + lg + "']");
  todas("beacon('/api/track-latam',", "beacon('/api/track-eu',");
  todas("funnel:'ingles-latam'", "funnel:'ingles-" + lg + "'");
  todas("_fluency_latam_uid", "_fluency_eu_uid");
  todas("friends_latam_revealed", "friends_" + lg + "_revealed");
  todas("track('video_reveal','friends_latam')", "track('video_reveal','friends_" + lg + "')");
  todas("fetch('/es-yt-comentarios.json')", "fetch('/" + lg + "-yt-comentarios.json')");
  // país pelo fuso: Europa
  troca("'Europe/Madrid':'ES','Atlantic/Canary':'ES'", "'Europe/Madrid':'ES','Atlantic/Canary':'ES','Europe/Rome':'IT','Europe/Paris':'FR','Europe/Brussels':'BE','Europe/Zurich':'CH','Europe/Luxembourg':'LU','Europe/Monaco':'MC','Europe/San_Marino':'SM','Europe/Vatican':'VA','America/Montreal':'CA','America/Toronto':'CA'");
  // VSL: só a da língua, VPS primeiro (a R2 não tem rclone configurado nesta máquina)
  let delay = DELAY_SALVO[lg];
  if (tempoFrase) { try { delay = Math.round(tempoFrase("C:/Users/Asus/my-video/src/friends-" + lg, FRASE_BOTAO[lg])); } catch (e) { console.warn(`[${lg}] tempo do botão: usando o salvo (${delay})`, e.message); } }
  troca("var VSLS={latam:{dir:'vsl-friends-latam',delay:759,scroll:969,rate:1},latamsm:{dir:'vsl-friends-latam-sm',delay:759,scroll:969,rate:1},", `var VSLS={${lg}:{dir:'vsl-${lg}',delay:${delay},scroll:${delay + 210},rate:1},`);
  troca("return 'latam'})();", `return '${lg}'})();`);
  todas("https://video.fluencyroute.com.br/vsl-friends-latam/thumbnail.jpg", `https://video.fluencyroute.com.br/vsl-${lg}-cf/thumbnail.jpg`);
  // ORIGINS: 14/12 Cloudflare primeiro (pasta vsl-<lg>-cf; a VPS caiu às 12h40 e derrubou IT/FR); VPS de reserva
  const o1 = "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir,'https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]";
  if (s.includes(o1)) s = s.replace(o1, "ORIGINS=['https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf','https://media.srv1198551.hstgr.cloud/'+VSLS[VSLV].dir]");
  todas("video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'/thumbnail.jpg'", "video.poster='https://video.fluencyroute.com.br/'+VSLS[VSLV].dir+'-cf/thumbnail.jpg'");
  // ── textos ──
  // apóstrofo tipográfico (’): o texto também entra em string JS de aspas simples
  for (const row of T) { const a = row[0], b = row[k].replace(/([A-Za-zÀ-ÿ])\\?'([A-Za-zÀ-ÿ])/g, "$1’$2"); if (a === b) continue; todas(a, b); }
  // 13/12 (Marcos): asterisco + minúscula na tarja vermelha; embaixo do botão, selo de checkout seguro da Hotmart e "IVA inclusa"
  if (lg === "it") {
    let n = 0;
    s = s.replace(/(<p class="fr-urg"><\/p><\/div><div style="margin-top: 24px;"><a [\s\S]*?<\/a>)/g, (m) => { n++; return m + SELO_IT; });
    if (n !== 2) falha("botões do bloco de preço: " + n);
  }
  // robots: não indexar
  if (/name="robots"/.test(s)) s = s.replace(/<meta name="robots"[^>]*>/, "<meta name=\"robots\" content=\"noindex,nofollow\">"); else troca("<head>", "<head><meta name=\"robots\" content=\"noindex,nofollow\">");
  return { s, delay };
}

for (const lg of ["it", "fr"]) {
  const { s, delay } = gera(lg);
  // sobra de espanhol? (palavras típicas que não existem em it/fr)
  const vis = s.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");
  const sobra = vis.match(/\b(inglés|tú|usted|también|después|entrenamiento|subtítulos|aquí|ahora|está|días)\b/gi);
  if (sobra) console.warn(`[${lg}] AVISO: possível espanhol sobrando:`, [...new Set(sobra)].join(", "));
  fs.writeFileSync(path.join(PUB, lg + "-friends.html"), s);
  console.log(`ok public/${lg}-friends.html`, s.length, "botão aos", delay, "s");
}
