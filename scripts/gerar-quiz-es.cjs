// Gera public/quiz-es.html = o typebot do inglês (quiz-en.html) em ESPANHOL, pra LATAM. 02/12/2026, Marcos:
// "o link na bio vai ser o da versão TYPEBOT, igual estamos fazendo hoje para o BR" (Instagram da LATAM).
// Mesma conversa, traduzida; sai o áudio do aluno (ele fala português, como na VSL LATAM); telas do app em espanhol (public/app/es).
// No fim chama a página de trás (/es/aberta) ou, aberto sozinho, vai pra /es/friends. Rodar de novo se a quiz-en.html mudar.
const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'public');
let s = fs.readFileSync(path.join(P, 'quiz-en.html'), 'utf8');
const T = (a, b) => { const k = s.split(a).length - 1; if (k !== 1) throw new Error('esperava 1x, achei ' + k + 'x: ' + a.slice(0, 80)); s = s.replace(a, () => b); };

// ── cabeça e rastreio ──
T('<html lang="pt-BR">', '<html lang="es">');
T('<link rel="prefetch" href="/friends">', '<link rel="prefetch" href="/es/friends">');
T('<title>O truque simples pra entender Friends sem legenda</title>', '<title>El truco simple para entender Friends sin subtítulos</title>');
T("funnel:'ingles',page:'quiz-en',event:event,variant:'quiz_demo_en'", "funnel:'ingles-latam',page:'quiz-es',event:event,variant:'quiz_demo_es'");

// ── capa ──
T('<p class="c-meta">Demonstração grátis, leva 2 minutos</p>', '<p class="c-meta">Demostración gratis, toma 2 minutos</p>');
T('O truque simples pra entender <span class="fr">', 'El truco simple para entender <span class="fr">');
T('</span> sem legenda</h1>', '</span> sin subtítulos</h1>');
T('<span class="nm">Cena 1 · Piloto</span>', '<span class="nm">Escena 1 · Piloto</span>');
T('<h2>Você entende inglês falado sem legenda?</h2>', '<h2>¿Entiendes el inglés hablado sin subtítulos?</h2>');
T('<button data-v="Mais ou menos">Mais ou menos</button><button data-v="Não">Não</button><button data-v="Entendo bem">Entendo bem</button>', '<button data-v="Más o menos">Más o menos</button><button data-v="No">No</button><button data-v="Entiendo bien">Entiendo bien</button>');
T('<span id="st">online</span>', '<span id="st">en línea</span>');
T('<span class="dia">Hoje</span>', '<span class="dia">Hoy</span>');
T("st.textContent='digitando…'", "st.textContent='escribiendo…'");
T("st.textContent='online'", "st.textContent='en línea'");
T('aria-label="Tocar a cena"', 'aria-label="Reproducir la escena"');

// ── conversa ──
T("await ele('Tem um truque simples pra aprender inglês com <b>Friends</b>, que você faz enquanto faz outras coisas no seu dia, usando só o fone de ouvido.');",
  "await ele('Hay un truco simple para aprender inglés con <b>Friends</b>, que haces mientras haces otras cosas en tu día, usando solo los audífonos.');");
T("await ele('E funciona justamente porque, quando você tá fazendo outras coisas, você <b>desliga a tradução mental</b> e deixa o cérebro adquirir o idioma de verdade.',null,1000);",
  "await ele('Y funciona justamente porque, cuando estás haciendo otras cosas, <b>apagas la traducción mental</b> y dejas que tu cerebro adquiera el idioma de verdad.',null,1000);");
T("await seg('Como assim?',1)", "await seg('¿Cómo así?',1)");
T("await ele('Escuta essa cena aqui. Sem legenda.');", "await ele('Escucha esta escena. Sin subtítulos.');");
T("await ele('Conseguiu entender o que ele falou?',null,700);", "await ele('¿Pudiste entender lo que dijo?',null,700);");
T("await opcoes([{t:'Quase nada'},{t:'Algumas palavras'},{t:'Entendi tudo'}])", "await opcoes([{t:'Casi nada'},{t:'Algunas palabras'},{t:'Entendí todo'}])");
T("await ele(en.t==='Entendi tudo'?'Boa. Agora imagina um episódio inteiro assim, 20 minutos sem pausa e sem legenda. É aí que o inglês embola.':'Normal. Parece que eles falam tudo grudado e rápido demais.');",
  "await ele(en.t==='Entendí todo'?'Bien. Ahora imagina un episodio entero así, 20 minutos sin pausa y sin subtítulos. Ahí es donde el inglés se enreda.':'Normal. Parece que hablan todo pegado y demasiado rápido.');");
T('<p class="pt">Não tem nada pra contar. É só um cara do trabalho.</p>', '<p class="pt">No hay nada que contar. Es solo un chico del trabajo.</p>');
T("await ele('Lendo é fácil. Aposto que você conhece quase todas essas palavras.',null,700);", "await ele('Leyendo es fácil. Apuesto a que conoces casi todas esas palabras.',null,700);");
T("await ele('Se você já estudou pelo menos um pouco de inglês, <b>seu problema não é vocabulário. É falta de treino.</b>',null,600);",
  "await ele('Si ya estudiaste al menos un poco de inglés, <b>tu problema no es el vocabulario. Es falta de entrenamiento.</b>',null,600);");
T("await seg('E como é esse treino?',3)", "await seg('¿Y cómo es ese entrenamiento?',3)");
T("await ele('Um linguista muito famoso, o <b>Paul Nation</b>, mostrou que se você for fluente em <b>500 palavras</b>, já é mais do que suficiente pra conversar em inglês pelo resto da vida.');",
  "await ele('Un lingüista muy famoso, <b>Paul Nation</b>, mostró que si eres fluido en <b>500 palabras</b>, ya es más que suficiente para conversar en inglés por el resto de tu vida.');");
T("await ele('Eu peguei o script de uma temporada inteira de Friends e coloquei numa calculadora de palavras.',null,800);",
  "await ele('Tomé el guion de una temporada entera de Friends y lo puse en una calculadora de palabras.',null,800);");
T('<span>palavras diferentes numa temporada inteira</span>', '<span>palabras diferentes en una temporada entera</span>');
T('<p class="lg">Essas aparecem mais de 100 vezes num único episódio.</p>', '<p class="lg">Estas aparecen más de 100 veces en un solo episodio.</p>');
T("await seg('Sério?',4)", "await seg('¿En serio?',4)");
T("await ele('Se você já estudou pelo menos um pouco de inglês, você provavelmente já conhece essas palavras.');",
  "await ele('Si ya estudiaste al menos un poco de inglés, probablemente ya conoces esas palabras.');");
T("await ele('Você só <b>não é fluente nelas</b>. Por isso não adianta ficar aprendendo uma palavra nova todo dia.',null,800);",
  "await ele('Solo que <b>no eres fluido en ellas</b>. Por eso no sirve de nada aprender una palabra nueva cada día.',null,800);");
T("await ele('Eu chamo isso de <b>fluência essencial</b>: ser fluente no inglês mais falado 90% do tempo nas conversas.',null,800);",
  "await ele('A eso lo llamo <b>fluidez esencial</b>: ser fluido en el inglés que más se habla, el 90% del tiempo en las conversaciones.',null,800);");
T("await seg('E como eu fico fluente nelas?',5)", "await seg('¿Y cómo me vuelvo fluido en ellas?',5)");
T("await ele('Com <b>treino concentrado</b>. O idioma inteiro é muita coisa. A gente reduz pro inglês essencial, depois pra 1 episódio de Friends, depois pra <b>uma única cena</b>.');",
  "await ele('Con <b>entrenamiento concentrado</b>. El idioma entero es demasiado. Lo reducimos al inglés esencial, después a 1 episodio de Friends, después a <b>una sola escena</b>.');");
T("await ele('Deixa eu te mostrar no app.',null,600);", "await ele('Déjame mostrarte en la app.',null,600);");
T("fone('app/demo-real.mp4','O app funcionando: série, episódio e uma cena por vez',true)", "fone('app/es/app-demo.mp4','La app funcionando: serie, episodio y una escena a la vez',true)");
T("await seg('E como é o treino da cena?',6)", "await seg('¿Y cómo es el entrenamiento de la escena?',6)");
T("await ele('Você escuta a cena sem legenda. Não entendeu? <b>Repete.</b> Ainda travou? Abre a legenda em inglês. Se precisar, a tradução.');",
  "await ele('Escuchas la escena sin subtítulos. ¿No entendiste? <b>Repite.</b> ¿Todavía te trabaste? Abre el subtítulo en inglés. Si hace falta, la traducción.');");
T("fone('app/app-cena-pt.jpg','Inglês e tradução, só quando você precisa')", "fone('app/es/app-cena-es.jpg','Inglés y traducción, solo cuando lo necesitas')");
T("await ele('No fim você marca como foi, e o app traz a cena de volta na hora certa pra você não esquecer.',null,800);",
  "await ele('Al final marcas cómo te fue, y la app te trae la escena de vuelta en el momento justo para que no la olvides.',null,800);");
T('<img class="bts" src="app/botoes.jpg" alt="Não entendi, difícil, entendi, fácil">', '<img class="bts" src="app/es/botoes.jpg" alt="No entendí, difícil, entendí, fácil">');
T("await seg('E o que acontece depois?',7)", "await seg('¿Y qué pasa después?',7)");
T("await ele('Aí o embolado começa a ficar nítido. Você percebe que eles falam numa <b>velocidade normal</b>.');",
  "await ele('Ahí lo enredado empieza a sonar nítido. Te das cuenta de que hablan a una <b>velocidad normal</b>.');");
T("await ele('E a segunda cena fica muito mais fácil, porque o inglês se repete o tempo inteiro.',null,800);",
  "await ele('Y la segunda escena se vuelve mucho más fácil, porque el inglés se repite todo el tiempo.',null,800);");
T("await ele('Cena por cena, até a sua primeira meta: <b>entender o primeiro episódio 100% em inglês, sem legenda</b>. Em questão de dias, e não de anos.',null,1000);",
  "await ele('Escena por escena, hasta tu primera meta: <b>entender el primer episodio 100% en inglés, sin subtítulos</b>. En cuestión de días, y no de años.',null,1000);");
T("await seg('E a parte de falar?',8)", "await seg('¿Y la parte de hablar?',8)");
T("await ele('Pra destravar a boca: você segura o microfone e <b>imita a fala da cena</b>. É o shadowing.');",
  "await ele('Para soltar la lengua: mantienes presionado el micrófono e <b>imitas la frase de la escena</b>. Es el shadowing.');");
// tela do shadowing: a BR está em português; sem tela em espanhol por enquanto, a mensagem seguinte explica
T("    await ele(fone('app/app-shad.jpg','Grava, compara com a voz original e recebe nota'),'midia',800);\n", "    await ele('Grabas tu voz, la comparas con la original y recibes tu nota.',null,800);\n");
T("await ele('E a IA te dá <b>nota de pronúncia</b>, mostrando onde você tá bem e onde precisa melhorar.',null,800);",
  "await ele('Y la IA te da una <b>nota de pronunciación</b>, mostrando dónde vas bien y dónde necesitas mejorar.',null,800);");
// prova: sai o áudio do aluno (português), como na VSL LATAM
T("    await seg('Isso funciona mesmo?',9);tr('mec','9-fala');\n", "    await seg('Quiero ver cómo empiezo',9);tr('mec','9-fala');\n");
T("    await ele('Olha o que um aluno me mandou. Detalhe: ele <b>mora nos Estados Unidos</b> e estava fazendo aula presencial lá.');\n    await ele(audio(),'midia',700);ligaAudio();\n    await ele('Ele saiu do curso presencial pra treinar com a gente. E a esposa dele também.',null,900);\n", '');
T("await ele('A gente gravou uma demonstração pra te apresentar tudo em detalhes: as metas, as fases do treino e como você começa hoje.',null,1000);",
  "await ele('Grabamos una demostración para presentarte todo en detalle: las metas, las fases del entrenamiento y cómo empiezas hoy.',null,1000);");
T("await seg('Quero assistir',10)", "await seg('Quiero verla',10)");
T("await opcoes([{t:'Assistir demonstração',cta:true}])", "await opcoes([{t:'Ver la demostración',cta:true}])");
T("location.href='/friends'+qs+'modo=auto&de=quiz'", "location.href='/es/friends'+qs+'modo=auto&de=quiz'");
T("eu(v==='Não'?'Não entendo':v);if(v==='Entendo bem'){ele('Então você já tá na frente da maioria. O truque é o que te leva de entender bem pra entender um episódio inteiro, sem legenda.')",
  "eu(v==='No'?'No entiendo':v);if(v==='Entiendo bien'){ele('Entonces ya vas por delante de la mayoría. El truco es lo que te lleva de entender bien a entender un episodio entero, sin subtítulos.')");
s = s.replace("'Ahí es donde el inglés se enreda.'", "'Ahí es donde el inglés se enreda.'");
fs.writeFileSync(path.join(P, 'quiz-es.html'), s);

// sobrou português? (palavras que só existem em português)
const corpo = s.slice(s.indexOf('<body>'));
const resto = (corpo.match(/[^<>'"]*\b(você|não|pra|legenda|inglês|também|então|falar|treino|cena)\b[^<>'"]*/gi) || []).filter((x) => !/^\s*(\/\/|\/\*)/.test(x.trim()) && !/QUIZ DEMO|copy é a da VSL|gravação real/.test(x));
console.log('ok · quiz-es.html', s.length, '· trechos em português que sobraram:', resto.length);
resto.slice(0, 12).forEach((x) => console.log('  ·', x.trim().slice(0, 110)));
