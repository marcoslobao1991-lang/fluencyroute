// 14/12/2026 (Marcos): TYPEBOT em italiano e francês + typebot no obrigado do ebook (BR, LATAM, FR, IT).
// 1) public/quiz-it.html e quiz-fr.html = a quiz-es.html traduzida (telas do app em public/app/it|fr)
// 2) public/it-friends-quiz.html e fr-friends-quiz.html = VSL com o typebot por cima (rotas /it/friends-quiz e /fr/friends-quiz)
// 3) ebook: *-ebook/app-quiz.html e vsl-friends-pronto-quiz.html (rotas /xx/ebook/app); no painel: vsl_quiz_<v>_ebook
// Rodar depois de: gerar-quiz-es.cjs, gerar-vsl-friends-eu.js, gera-funil.cjs, gerar-vsl-friends-pronto.js
const fs = require('fs'), path = require('path');
const P = path.join(__dirname, '..', 'public'), ler = f => fs.readFileSync(path.join(P, f), 'utf8'), grava = (f, s) => { fs.writeFileSync(path.join(P, f), s); console.log('ok ·', f, (s.length / 1024).toFixed(0) + ' KB'); };
const um = (s, a, b, n) => { const k = s.split(a).length - 1; if (k !== 1) throw new Error('esperava 1x, achei ' + k + 'x: ' + (n || a.slice(0, 80))); return s.replace(a, () => b); };
const L = [ // [espanhol, italiano, francês]
['<html lang="es">', '<html lang="it">', '<html lang="fr">'],
['<link rel="prefetch" href="/es/friends">', '', ''],
['<title>El truco simple para entender Friends sin subtítulos</title>', '<title>Il trucco semplice per capire Friends senza sottotitoli</title>', '<title>L’astuce simple pour comprendre Friends sans sous-titres</title>'],
["funnel:'ingles-latam',page:'quiz-es',event:event,variant:'quiz_demo_es'", "funnel:'ingles-it',page:'quiz-it',event:event,variant:'quiz_demo_it'", "funnel:'ingles-fr',page:'quiz-fr',event:event,variant:'quiz_demo_fr'"],
['Demostración gratis, toma 2 minutos', 'Dimostrazione gratuita, bastano 2 minuti', 'Démonstration gratuite, 2 minutes suffisent'],
['El truco simple para entender <span', 'Il trucco semplice per capire <span', 'L’astuce simple pour comprendre <span'],
['</span> sin subtítulos</h1>', '</span> senza sottotitoli</h1>', '</span> sans sous-titres</h1>'],
['Escena 1 · Piloto', 'Scena 1 · Pilota', 'Scène 1 · Pilote'],
['¿Entiendes el inglés hablado sin subtítulos?', 'Capisci l’inglese parlato senza sottotitoli?', 'Tu comprends l’anglais parlé sans sous-titres ?'],
['<button data-v="Más o menos">Más o menos</button><button data-v="No">No</button><button data-v="Entiendo bien">Entiendo bien</button>', '<button data-v="Così così">Così così</button><button data-v="No">No</button><button data-v="Capisco bene">Capisco bene</button>', '<button data-v="Plus ou moins">Plus ou moins</button><button data-v="Non">Non</button><button data-v="Oui, bien">Oui, bien</button>'],
['<span id="st">en línea</span>', '<span id="st">online</span>', '<span id="st">en ligne</span>'],
['<span class="dia">Hoy</span>', '<span class="dia">Oggi</span>', '<span class="dia">Aujourd’hui</span>'],
["st.textContent='escribiendo…'", "st.textContent='sta scrivendo…'", "st.textContent='écrit…'"],
["st.textContent='en línea'", "st.textContent='online'", "st.textContent='en ligne'"],
['aria-label="Reproducir la escena"', 'aria-label="Riproduci la scena"', 'aria-label="Lire la scène"'],
['Hay un truco simple para aprender inglés con <b>Friends</b>, que haces mientras haces otras cosas en tu día, usando solo los audífonos.', 'C’è un trucco semplice per imparare l’inglese con <b>Friends</b>: lo fai mentre fai altre cose durante la giornata, usando solo gli auricolari.', 'Il y a une astuce simple pour apprendre l’anglais avec <b>Friends</b> : tu la fais pendant que tu fais autre chose dans ta journée, juste avec tes écouteurs.'],
['Y funciona justamente porque, cuando estás haciendo otras cosas, <b>apagas la traducción mental</b> y dejas que tu cerebro adquiera el idioma de verdad.', 'E funziona proprio perché, mentre fai altre cose, <b>spegni la traduzione mentale</b> e lasci che il cervello acquisisca la lingua davvero.', 'Et ça marche justement parce que, quand tu fais autre chose, <b>tu coupes la traduction mentale</b> et tu laisses ton cerveau acquérir la langue pour de vrai.'],
['¿Cómo así?', 'In che senso?', 'Comment ça ?'],
['Escucha esta escena. Sin subtítulos.', 'Ascolta questa scena. Senza sottotitoli.', 'Écoute cette scène. Sans sous-titres.'],
['¿Pudiste entender lo que dijo?', 'Hai capito cosa ha detto?', 'Tu as compris ce qu’il a dit ?'],
["[{t:'Casi nada'},{t:'Algunas palabras'},{t:'Entendí todo'}]", "[{t:'Quasi niente'},{t:'Qualche parola'},{t:'Ho capito tutto'}]", "[{t:'Presque rien'},{t:'Quelques mots'},{t:'J’ai tout compris'}]"],
["en.t==='Entendí todo'", "en.t==='Ho capito tutto'", "en.t==='J’ai tout compris'"],
['Bien. Ahora imagina un episodio entero así, 20 minutos sin pausa y sin subtítulos. Ahí es donde el inglés se enreda.', 'Bene. Ora immagina un episodio intero così, 20 minuti senza pause e senza sottotitoli. È lì che l’inglese si ingarbuglia.', 'Bien. Maintenant, imagine un épisode entier comme ça, 20 minutes sans pause et sans sous-titres. C’est là que l’anglais s’emmêle.'],
['Normal. Parece que hablan todo pegado y demasiado rápido.', 'Normale. Sembra che parlino tutto attaccato e troppo veloce.', 'C’est normal. On dirait qu’ils collent tous les mots et qu’ils parlent trop vite.'],
['No hay nada que contar. Es solo un chico del trabajo.', 'Non c’è niente da raccontare. È solo uno del lavoro.', 'Il n’y a rien à raconter. C’est juste un gars du boulot.'],
['Leyendo es fácil. Apuesto a que conoces casi todas esas palabras.', 'Leggendo è facile. Scommetto che conosci quasi tutte queste parole.', 'À l’écrit, c’est facile. Je parie que tu connais presque tous ces mots.'],
['Si ya estudiaste al menos un poco de inglés, <b>tu problema no es el vocabulario. Es falta de entrenamiento.</b>', 'Se hai già studiato almeno un po’ di inglese, <b>il tuo problema non è il vocabolario. È la mancanza di allenamento.</b>', 'Si tu as déjà étudié au moins un peu d’anglais, <b>ton problème n’est pas le vocabulaire. C’est le manque d’entraînement.</b>'],
['¿Y cómo es ese entrenamiento?', 'E com’è questo allenamento?', 'Et c’est quoi, cet entraînement ?'],
['Un lingüista muy famoso, <b>Paul Nation</b>, mostró que si eres fluido en <b>500 palabras</b>, ya es más que suficiente para conversar en inglés por el resto de tu vida.', 'Un linguista molto famoso, <b>Paul Nation</b>, ha mostrato che se sei fluente in <b>500 parole</b>, è già più che sufficiente per conversare in inglese per il resto della vita.', 'Un linguiste très célèbre, <b>Paul Nation</b>, a montré que si tu es fluide sur <b>500 mots</b>, c’est déjà largement suffisant pour discuter en anglais le reste de ta vie.'],
['Tomé el guion de una temporada entera de Friends y lo puse en una calculadora de palabras.', 'Ho preso il copione di un’intera stagione di Friends e l’ho messo in un calcolatore di parole.', 'J’ai pris le script d’une saison entière de Friends et je l’ai passé dans un compteur de mots.'],
['palabras diferentes en una temporada entera', 'parole diverse in un’intera stagione', 'mots différents dans une saison entière'],
['Estas aparecen más de 100 veces en un solo episodio.', 'Queste compaiono più di 100 volte in un solo episodio.', 'Ceux-là reviennent plus de 100 fois dans un seul épisode.'],
['¿En serio?', 'Davvero?', 'Sérieux ?'],
['Si ya estudiaste al menos un poco de inglés, probablemente ya conoces esas palabras.', 'Se hai già studiato almeno un po’ di inglese, probabilmente queste parole le conosci già.', 'Si tu as déjà étudié au moins un peu d’anglais, tu connais sûrement déjà ces mots.'],
['Solo que <b>no eres fluido en ellas</b>. Por eso no sirve de nada aprender una palabra nueva cada día.', 'Solo che <b>non sei fluente in quelle</b>. Per questo non serve a niente imparare una parola nuova ogni giorno.', 'Sauf que <b>tu n’es pas fluide dessus</b>. Voilà pourquoi apprendre un nouveau mot par jour ne sert à rien.'],
['A eso lo llamo <b>fluidez esencial</b>: ser fluido en el inglés que más se habla, el 90% del tiempo en las conversaciones.', 'Io la chiamo <b>fluenza essenziale</b>: essere fluente nell’inglese più parlato, quello del 90% del tempo nelle conversazioni.', 'J’appelle ça la <b>fluidité essentielle</b> : être fluide dans l’anglais le plus parlé, celui de 90 % du temps dans les conversations.'],
['¿Y cómo me vuelvo fluido en ellas?', 'E come divento fluente in quelle?', 'Et comment je deviens fluide dessus ?'],
['Con <b>entrenamiento concentrado</b>. El idioma entero es demasiado. Lo reducimos al inglés esencial, después a 1 episodio de Friends, después a <b>una sola escena</b>.', 'Con l’<b>allenamento concentrato</b>. Una lingua intera è troppo. La riduciamo all’inglese essenziale, poi a 1 episodio di Friends, poi a <b>una sola scena</b>.', 'Avec un <b>entraînement concentré</b>. Une langue entière, c’est trop. On la réduit à l’anglais essentiel, puis à 1 épisode de Friends, puis à <b>une seule scène</b>.'],
['Déjame mostrarte en la app.', 'Te lo mostro nell’app.', 'Je te montre dans l’app.'],
['La app funcionando: serie, episodio y una escena a la vez', 'L’app in azione: serie, episodio e una scena alla volta', 'L’app en action : série, épisode et une scène à la fois'],
['¿Y cómo es el entrenamiento de la escena?', 'E com’è l’allenamento della scena?', 'Et l’entraînement de la scène, ça se passe comment ?'],
['Escuchas la escena sin subtítulos. ¿No entendiste? <b>Repite.</b> ¿Todavía te trabaste? Abre el subtítulo en inglés. Si hace falta, la traducción.', 'Ascolti la scena senza sottotitoli. Non hai capito? <b>Ripeti.</b> Ti blocchi ancora? Apri il sottotitolo in inglese. Se serve, la traduzione.', 'Tu écoutes la scène sans sous-titres. Pas compris ? <b>Répète.</b> Ça bloque encore ? Ouvre le sous-titre en anglais. Au besoin, la traduction.'],
['Inglés y traducción, solo cuando lo necesitas', 'Inglese e traduzione, solo quando ti servono', 'Anglais et traduction, seulement quand tu en as besoin'],
['Al final marcas cómo te fue, y la app te trae la escena de vuelta en el momento justo para que no la olvides.', 'Alla fine segni com’è andata, e l’app ti riporta la scena al momento giusto per non fartela dimenticare.', 'À la fin, tu notes comment ça s’est passé, et l’app te ramène la scène au bon moment pour que tu ne l’oublies pas.'],
['alt="No entendí, difícil, entendí, fácil"', 'alt="Non ho capito, difficile, ho capito, facile"', 'alt="Pas compris, difficile, compris, facile"'],
['¿Y qué pasa después?', 'E dopo cosa succede?', 'Et après, il se passe quoi ?'],
['Ahí lo enredado empieza a sonar nítido. Te das cuenta de que hablan a una <b>velocidad normal</b>.', 'A quel punto il groviglio comincia a diventare nitido. Ti accorgi che parlano a una <b>velocità normale</b>.', 'Là, ce qui était emmêlé devient net. Tu te rends compte qu’ils parlent à une <b>vitesse normale</b>.'],
['Y la segunda escena se vuelve mucho más fácil, porque el inglés se repite todo el tiempo.', 'E la seconda scena diventa molto più facile, perché l’inglese si ripete di continuo.', 'Et la deuxième scène devient beaucoup plus facile, parce que l’anglais se répète tout le temps.'],
['Escena por escena, hasta tu primera meta: <b>entender el primer episodio 100% en inglés, sin subtítulos</b>. En cuestión de días, y no de años.', 'Scena dopo scena, fino al tuo primo traguardo: <b>capire il primo episodio al 100% in inglese, senza sottotitoli</b>. In pochi giorni, non in anni.', 'Scène après scène, jusqu’à ton premier objectif : <b>comprendre le premier épisode 100 % en anglais, sans sous-titres</b>. En quelques jours, pas en plusieurs années.'],
['¿Y la parte de hablar?', 'E per parlare?', 'Et pour parler ?'],
['Para soltar la lengua: mantienes presionado el micrófono e <b>imitas la frase de la escena</b>. Es el shadowing.', 'Per sciogliere la lingua: tieni premuto il microfono e <b>imiti la frase della scena</b>. È lo shadowing.', 'Pour te délier la langue : tu maintiens le micro et <b>tu imites la phrase de la scène</b>. C’est le shadowing.'],
['Grabas tu voz, la comparas con la original y recibes tu nota.', 'Registri la tua voce, la confronti con l’originale e ricevi il tuo voto.', 'Tu enregistres ta voix, tu la compares à l’originale et tu reçois ta note.'],
['Y la IA te da una <b>nota de pronunciación</b>, mostrando dónde vas bien y dónde necesitas mejorar.', 'E l’IA ti dà un <b>voto di pronuncia</b>, mostrandoti dove vai bene e dove devi migliorare.', 'Et l’IA te donne une <b>note de prononciation</b>, en te montrant ce qui va et ce qu’il faut améliorer.'],
['Quiero ver cómo empiezo', 'Voglio vedere come si comincia', 'Je veux voir comment commencer'],
['Grabamos una demostración para presentarte todo en detalle: las metas, las fases del entrenamiento y cómo empiezas hoy.', 'Abbiamo registrato una dimostrazione per spiegarti tutto nei dettagli: i traguardi, le fasi dell’allenamento e come cominci oggi.', 'On a enregistré une démonstration pour tout te présenter en détail : les objectifs, les phases de l’entraînement et comment tu commences aujourd’hui.'],
['Quiero verla', 'Voglio vederla', 'Je veux la voir'],
['Ver la demostración', 'Guarda la dimostrazione', 'Voir la démonstration'],
["eu(v==='No'?'No entiendo':v);if(v==='Entiendo bien')", "eu(v==='No'?'Non capisco':v);if(v==='Capisco bene')", "eu(v==='Non'?'Je ne comprends pas':v==='Oui, bien'?'Je comprends bien':v);if(v==='Oui, bien')"],
['Entonces ya vas por delante de la mayoría. El truco es lo que te lleva de entender bien a entender un episodio entero, sin subtítulos.', 'Allora sei già più avanti della maggior parte delle persone. Il trucco è ciò che ti porta dal capire bene al capire un episodio intero, senza sottotitoli.', 'Alors tu es déjà devant la plupart des gens. L’astuce, c’est ce qui te fait passer de bien comprendre à comprendre un épisode entier, sans sous-titres.'],
["location.href='/es/friends'", "location.href='/it/friends'", "location.href='/fr/friends'"],
['app/es/app-demo.mp4', 'app/it/app-demo.mp4', 'app/fr/app-demo.mp4'],
['app/es/app-cena-es.jpg', 'app/it/app-cena-it.jpg', 'app/fr/app-cena-fr.jpg'],
['app/es/botoes.jpg', 'app/it/botoes.jpg', 'app/fr/botoes.jpg'],
];
// sobra de um quiz antigo de outro produto, sem uso no código: não pode ir na página de destino de anúncio
const semSobra = s => s.replace(/  var NOME=\{mae:[\s\S]*?\};\n  var DESC=\{mae:[\s\S]*?\};\n/, '');
const es = semSobra(ler('quiz-es.html'));
for (const [i, lg] of [[1, 'it'], [2, 'fr']]) {
  let s = es; for (const r of [...L].sort((a, b) => b[0].length - a[0].length)) s = um(s, r[0], lg === 'fr' ? r[i].replace(/ ([:;!?%])(?!\/)/g, (m, c) => /<|st\.|data-v|===/.test(r[i]) ? m : ' ' + c) : r[i]);
  s = s.replace('aria-label="Ouvir o áudio"', 'aria-label="audio"');
  const corpo = s.slice(s.indexOf('<body>')).replace(/^\s*\/\/.*$/gm, '');
  const r = corpo.match(/[^<>'"]*(¿|¡|ñ|\b(el|los|las|inglés|para|escena|você|legenda|treino)\b)[^<>'"]*/gi) || [];
  if (r.length) throw new Error(lg + ' sobrou: ' + r.slice(0, 5).join(' | ').slice(0, 400));
  grava('quiz-' + lg + '.html', s);
}
const ponte = (lg, titulo) => `<script>
(function(){var q=location.search;window.__qzAberto=!/[?&](oferta|reveal)=1/.test(q);
if(!window.__qzAberto)return;
document.documentElement.style.overflow='hidden';
var f=document.createElement('iframe');f.id='qz';f.title='${titulo}';f.src='/quiz-${lg}.html'+(q||'');f.setAttribute('style','position:fixed;left:0;top:0;width:100%;height:100vh;height:100dvh;border:0;z-index:2147483647;background:#F5F6F8');
var poe=function(){if(window.__qzAberto&&!f.isConnected)document.documentElement.appendChild(f)};poe();var vigia=setInterval(function(){poe();if(!window.__qzAberto)clearInterval(vigia)},400);
var pausa=setInterval(function(){var v=document.getElementById('fr-video');if(v&&!v.paused&&window.__qzAberto)v.pause();if(!window.__qzAberto)clearInterval(pausa)},300);
window.frComecar=function(){var f=document.getElementById('qz');if(f)f.remove();document.documentElement.style.overflow='';window.__qzAberto=false;window.scrollTo(0,0);
  var fila=window.__qzFila||[];window.__qzFila=[];try{fila.forEach(function(x){window.frTrack(x[0],x[1])})}catch(e){}
  try{window.frTrack('quiz_para_video','1')}catch(e){}
  var u=document.getElementById('fr-unmute');if(u)u.click();else{var v=document.getElementById('fr-video');if(v){v.muted=false;v.currentTime=0;v.play()}}};
})();
</script>`;
function comTypebot(de, para, lg, titulo) {
  let s = ler(de);
  const re = /\(new URLSearchParams\(location\.search\)\.get\('modo'\)\|\|'(quiz|auto)'\)/g;
  s = um(s, (s.match(/var MODO=[^/;]*?\|\|'(?:quiz|auto)'\)/) || ['?'])[0], "var MODO='auto'", 'MODO ' + de);
  s = s.replace(/if\(\(new URLSearchParams\(location\.search\)\.get\('modo'\)\|\|'(?:quiz|auto)'\)==='quiz'\)document\.documentElement\.className\+=' ps-on'/, "if(0)document.documentElement.className+=' ps-on'");
  if (re.test(s)) throw new Error('sobrou modo em ' + de);
  s = um(s, "'vsl_'+VSLV", "'vsl_quiz_'+VSLV", 'VTAG ' + de);
  s = um(s, 'function frTrack(event,detail){if(noTrack())return;', "function frTrack(event,detail){if(noTrack())return;if(window.__qzAberto&&event!=='entrada'){(window.__qzFila=window.__qzFila||[]).length<80&&window.__qzFila.push([event,detail]);return}", 'frTrack ' + de);
  const b = s.match(/<body[^>]*>/)[0]; s = s.replace(b, () => b + ponte(lg, titulo)); grava(para, s);
}
comTypebot('it-friends.html', 'it-friends-quiz.html', 'it', 'Dimostrazione');
comTypebot('fr-friends.html', 'fr-friends-quiz.html', 'fr', 'Démonstration');
comTypebot('es-ebook/app.html', 'es-ebook/app-quiz.html', 'es', 'Demostración');
comTypebot('fr-ebook/app.html', 'fr-ebook/app-quiz.html', 'fr', 'Démonstration');
comTypebot('it-ebook/app.html', 'it-ebook/app-quiz.html', 'it', 'Dimostrazione');
comTypebot('vsl-friends-pronto.html', 'vsl-friends-pronto-quiz.html', 'en', 'Demonstração');
