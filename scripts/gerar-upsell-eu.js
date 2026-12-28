// 11/12/2026 (Marcos: "fazer o upsell igual dos outros no padrão de vitalício"): upsell VITALÍCIO da Itália e da França.
// Mesma carta do /es/vitalicio (LATAM), traduzida. O CSS e o molde vêm direto de app/es/vitalicio/page.tsx (layout idêntico).
// Página estática (como /it/friends) pra não carregar o pixel BR do layout: aqui só o pixel EUROPA 1575894534373314.
// Hotmart: produto Fluency Route - Premium Coaching (2066736), ofertas IT z9t9ts81 (€27) e FR lginy87z (€27), à vista.
// Funis "ITALIA VITALIZIO" (produto 9223387) e "FRANCE A VIE" (9223400): up1 = oferta acima; aceitar/recusar -> /it/grazie | /fr/merci.
// 14/12 JAPÃO: oferta bdm8f265 (3.900 ienes), /ja/mukigen e /ja/arigatou, funil da Hotmart "JAPAO MUKIGEN".
// Uso: node scripts/gerar-upsell-eu.js  -> public/it-a-vita.html, public/fr-a-vie.html, public/it-grazie.html, public/fr-merci.html
const fs = require('fs')
const path = require('path')

const raiz = path.join(__dirname, '..')
const tsx = fs.readFileSync(path.join(raiz, 'app/es/vitalicio/page.tsx'), 'utf8')
const styles = tsx.match(/const styles = `([\s\S]*?)`/)[1]
const ok = '<i><svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg></i>'
const PIXEL = '1575894534373314'
const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co/rest/v1/funnel_events'
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBldHJ0ZXdpc21ocHppZGNtbXdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MDg3NDYsImV4cCI6MjA4OTM4NDc0Nn0.CTGC11dPKawf3tFWrEu9jXgxn2oPmPMXQS9bFcN4o10'

const L = {
  it: {
    lang: 'it', funnel: 'ingles-it', arq: 'it-a-vita.html', arqObr: 'it-grazie.html',
    title: 'Complimenti! · Rotta della Fluidità', anual: '49 €', vit: '19', colA: '52px', // 19/12: vitalício 27 → 19 (40% do front de 49, mesma proporção da LATAM)
    faixa: 'Il tuo acquisto è stato approvato. <b>Non chiudere ancora questa pagina.</b>',
    h1: 'Complimenti! Sei dentro la Rotta della Fluidità.',
    lead: 'Il tuo accesso è già attivo ed è arrivato nella tua email. Prima di andare, <span class="mk">c\'è 1 condizione che esiste solo adesso, in questa pagina.</span>',
    fatos: ['Il tuo Piano annuale ha una data di scadenza.', 'Solo il 1° episodio di Friends ha <span class="mk">277 scene</span>. E poi arrivano altri 69 episodi, in 3 serie.', 'E la vita va avanti: lavoro, figli, viaggi.'],
    kick: 'Per questo, solo per chi è appena entrato',
    h2a: 'Per stare tranquillo al 100%,<br><span class="pv">aggiungi l\'accesso a vita al tuo piano.</span>',
    p1: 'Paghi <span class="mk">1 sola volta</span> e l\'app è tua. Per sempre. Senza rinnovo, senza scadenza, senza orologio che corre.',
    p2: 'Ogni nuova serie e ogni nuovo episodio che entra nell\'app, lo ricevi senza pagare nient\'altro.',
    sempre: [['Settimana pesante e non ti sei allenato?', 'L\'app è lì.'], ['Ti sei fermato 3 mesi per il lavoro?', 'L\'app è lì, da dove l\'avevi lasciata.'], ['Parti per un viaggio e vuoi ripassare prima?', 'L\'app è lì.'], ['Tra 5 anni?', 'L\'app è lì, con più serie di oggi.']],
    h2b: 'Guarda la differenza<br><span class="pv">nei prossimi 3 anni.</span>',
    sem: 'Senza l\'accesso a vita', com: 'Con l\'accesso a vita', anos: ['Anno 1', 'Anno 2', 'Anno 3'], hoje: 'Oggi',
    grande: 'Meno della metà di 1 anno. <span class="mk">E mai più.</span>',
    recibo: ['Il tuo piano con l\'accesso a vita', ['Prodotto', 'Rotta della Fluidità'], ['Nuove serie', 'Incluse'], ['Quando vuoi', 'L\'app è lì'], ['Il tuo accesso scade', 'MAI']],
    tag: 'Solo in questa pagina', kbh: 'Rotta della Fluidità <span class="kb-pill">a vita</span>', kbsub: 'l\'app lì, ogni volta che la vuoi',
    de: 'invece di <s>49 € ogni anno</s>, solo', paga: 'paghi', vista: 'pagamento unico · una sola volta',
    lista: ['L\'app intera, senza data di scadenza', 'Fermati e torna quando vuoi, senza perdere nulla', 'Ogni nuova serie ed episodio che entra, senza pagare nulla', 'Mai più rinnovi'],
    seguro: 'Acquisto sicuro', garantia: 'Garanzia di 30 giorni',
    urgT: 'Questa condizione vale solo in questo momento.',
    urg1: 'L\'accesso a vita <b>non si vende da nessun\'altra parte</b>: né sul sito, né nell\'app, né su WhatsApp. Compare solo qui, una volta, subito dopo il tuo acquisto.',
    urg2: '<span class="mkr">Se chiudi questa pagina, l\'offerta sparisce</span> e non torna più.',
    urgBtn: 'Voglio aggiungere l\'accesso a vita adesso',
    obrigado: 'Grazie per la fiducia, e benvenuto nella Rotta.',
    ps: '<b>P.S.</b> Tocca il pulsante verde e l\'accesso a vita entra nella stessa email dell\'acquisto che hai appena fatto. Se preferisci non aggiungerlo, va bene lo stesso: il tuo accesso è già attivo.',
    rodape: 'Fluency Route · Rotta della Fluidità',
    // página de obrigado (aceitou ou recusou)
    oTitle: 'Acquisto confermato · Rotta della Fluidità', oKick: 'Acquisto confermato', oH1: 'Benvenuto nella Rotta!',
    oP: 'Il tuo accesso è stato elaborato. Nei prossimi minuti riceverai un\'email con i tuoi dati di accesso e il primo passo del programma.',
    oPasso: 'Prossimo passo:', oPasso2: 'Controlla la tua casella di posta (anche lo spam). L\'email contiene il link di accesso e la prima lezione per iniziare oggi stesso.',
  },
  fr: {
    lang: 'fr', funnel: 'ingles-fr', arq: 'fr-a-vie.html', arqObr: 'fr-merci.html',
    title: 'Félicitations ! · Route de la Fluidité', anual: '67 €', vit: '27', colA: '86px',
    faixa: 'Ton achat a été approuvé. <b>Ne ferme pas encore cette page.</b>',
    h1: 'Félicitations&nbsp;! Te voilà sur la Route de la Fluidité.',
    lead: 'Ton accès est déjà activé et il est arrivé dans ta boîte mail. Avant de partir, <span class="mk">il y a 1 condition qui n\'existe que maintenant, sur cette page.</span>',
    fatos: ['Ton Plan annuel a une date d\'expiration.', 'Rien que le 1er épisode de Friends compte <span class="mk">277 scènes</span>. Et ensuite, il reste 69 épisodes, dans 3 séries.', 'Et la vie continue&nbsp;: le travail, les enfants, les voyages.'],
    kick: 'C\'est pour ça, seulement pour ceux qui viennent d\'entrer',
    h2a: 'Pour être totalement tranquille,<br><span class="pv">ajoute l\'accès à vie à ton plan.</span>',
    p1: 'Tu paies <span class="mk">1 seule fois</span> et l\'app est à toi. Pour toujours. Sans renouvellement, sans date d\'expiration, sans compte à rebours.',
    p2: 'Chaque nouvelle série et chaque nouvel épisode ajouté à l\'app, tu les reçois sans rien payer de plus.',
    sempre: [['Semaine chargée et tu ne t\'es pas entraîné&nbsp;?', 'L\'app est là.'], ['Tu as fait une pause de 3 mois à cause du travail&nbsp;?', 'L\'app est là, là où tu t\'étais arrêté.'], ['Tu pars en voyage et tu veux réviser avant&nbsp;?', 'L\'app est là.'], ['Dans 5 ans&nbsp;?', 'L\'app est là, avec plus de séries qu\'aujourd\'hui.']],
    h2b: 'Regarde la différence<br><span class="pv">sur les 3 prochaines années.</span>',
    sem: 'Sans l\'accès à vie', com: 'Avec l\'accès à vie', anos: ['Année 1', 'Année 2', 'Année 3'], hoje: 'Aujourd\'hui',
    grande: 'Moins de la moitié d\'une année. <span class="mk">Et plus jamais.</span>',
    recibo: ['Ton plan avec l\'accès à vie', ['Produit', 'Route de la Fluidité'], ['Nouvelles séries', 'Incluses'], ['Quand tu veux', 'L\'app est là'], ['Ton accès expire', 'JAMAIS']],
    tag: 'Seulement sur cette page', kbh: 'Route de la Fluidité <span class="kb-pill">à vie</span>', kbsub: 'l\'app là, chaque fois que tu en as envie',
    de: 'au lieu de <s>67 € chaque année</s>, seulement', paga: 'tu paies', vista: 'paiement unique · une seule fois',
    lista: ['L\'app complète, sans date d\'expiration', 'Fais une pause et reviens quand tu veux, sans rien perdre', 'Chaque nouvelle série et chaque nouvel épisode, sans rien payer', 'Plus jamais de renouvellement'],
    seguro: 'Paiement sécurisé', garantia: 'Garantie de 30 jours',
    urgT: 'Cette condition n\'existe qu\'en ce moment.',
    urg1: 'L\'accès à vie <b>n\'est vendu nulle part ailleurs</b>&nbsp;: ni sur le site, ni dans l\'app, ni sur WhatsApp. Il n\'apparaît qu\'ici, une seule fois, juste après ton achat.',
    urg2: '<span class="mkr">Si tu fermes cette page, l\'offre disparaît</span> et ne revient plus.',
    urgBtn: 'Je veux ajouter l\'accès à vie maintenant',
    obrigado: 'Merci pour ta confiance, et bienvenue sur la Route.',
    ps: '<b>P.-S.</b> Touche simplement le bouton vert et l\'accès à vie arrive dans le même e-mail que l\'achat que tu viens de faire. Si tu préfères ne pas l\'ajouter, pas de souci&nbsp;: ton accès est déjà activé.',
    rodape: 'Fluency Route · Route de la Fluidité',
    oTitle: 'Achat confirmé · Route de la Fluidité', oKick: 'Achat confirmé', oH1: 'Bienvenue sur la Route&nbsp;!',
    oP: 'Ton accès a été traité. Dans quelques minutes, tu vas recevoir un e-mail avec tes identifiants et la première étape du programme.',
    oPasso: 'Prochaine étape&nbsp;:', oPasso2: 'Vérifie ta boîte de réception (et les spams). L\'e-mail contient le lien d\'accès et la première leçon pour commencer dès aujourd\'hui.',
  },
  // 14/12 JAPÃO (Yui): 3.900 ienes = 40% de 9.800. Preço com imposto escrito (税込) e link pra 特定商取引法.
  // 23/12 ÁRABE (Golfo): US$15 no mesmo produto Premium Coaching, /ar/upsell e /ar/shukran, direita para a esquerda
  ar: {
    lang: 'ar', funnel: 'ingles-ar', arq: 'ar-upsell.html', arqObr: 'ar-shukran.html', moeda: '$', simbolo: '$', nome: 'نورة', cargo: 'Fluency Route',
    title: 'مبروك! · مسار الطلاقة الأساسية', anual: '39$', vit: '15', colA: '84px',
    faixa: 'تمت عملية الشراء. <b>لا تقفل هذه الصفحة الحين.</b>',
    h1: 'مبروك! أنت الحين داخل مسار الطلاقة الأساسية.',
    lead: 'تطبيقك جاهز، وبيانات الدخول في طريقها إلى بريدك. قبل ما تفتحه، <span class="mk">عندي لك شي واحد في هذه الصفحة بس.</span>',
    fatos: ['دخولك الحالي لمدة سنة، وبعدها ينتهي.', 'أول حلقة من Friends لوحدها فيها <span class="mk">مئات المشاهد القصيرة</span>. وبعدها تكمل معك باقي الحلقات، ومسلسل ثاني.', 'والأيام مزحومة. شغل، عيال، سفر.'],
    kick: 'عشان كذا، للي بدأ اليوم بس',
    h2a: 'تقدر تنسى تاريخ الانتهاء.<br><span class="pv">خل دخولك مدى الحياة.</span>',
    p1: 'تدفع <span class="mk">مرة وحدة</span> ويبقى التطبيق معك دايم. بدون تجديد، وبدون تاريخ انتهاء، وبدون عدّ أيام.',
    p2: 'وأي مسلسل أو حلقة جديدة تنزل في التطبيق، تفتح عندك بدون أي مبلغ إضافي.',
    sempre: [['انشغلت أسبوع كامل وما تدربت؟', 'التطبيق ينتظرك.'], ['وقفت 3 شهور بسبب الشغل؟', 'تكمل من نفس المكان.'], ['عندك سفرة وتبي تراجع؟', 'التطبيق في جيبك.'], ['بعد 5 سنين؟', 'لسه معك.']],
    h2b: 'احسبها على<br><span class="pv">3 سنين.</span>',
    sem: 'لو جددت كل سنة', com: 'مع الدخول مدى الحياة', anos: ['السنة 1', 'السنة 2', 'السنة 3'], hoje: 'اليوم',
    grande: 'أقل من نص سعر سنة وحدة. <span class="mk">وما تدفع بعدها شي.</span>',
    recibo: ['مسارك مع الدخول مدى الحياة', ['المنتج', 'مسار الطلاقة الأساسية'], ['المسلسلات الجديدة', 'بدون مبلغ إضافي'], ['تستخدمه', 'أي وقت تبي'], ['ينتهي', 'أبداً']],
    tag: 'في هذه الصفحة بس', kbh: 'مسار الطلاقة الأساسية <span class="kb-pill">مدى الحياة</span>', kbsub: 'التطبيق معك، أي وقت تحتاجه',
    de: 'بدل <s>39$ كل سنة</s>', paga: 'مرة وحدة', vista: 'دفعة وحدة · بدون تجديد تلقائي',
    lista: ['كل التطبيق، وبدون تاريخ انتهاء', 'توقف متى ما تبي وتكمل من نفس المكان', 'المسلسلات والحلقات الجديدة بدون مبلغ إضافي', 'ما فيه تجديد ولا رسوم سنوية'],
    seguro: 'دفع آمن', garantia: 'ضمان 30 يوم',
    urgT: 'هذا العرض يظهر لك الحين بس.',
    urg1: 'بهذا السعر، الدخول مدى الحياة <b>ينعرض مرة وحدة</b>، في هذه الصفحة، بعد الشراء مباشرة.',
    urg2: '<span class="mkr">إذا قفلت الصفحة، انتهى العرض.</span>',
    urgBtn: 'أبي الدخول مدى الحياة',
    obrigado: 'شكراً على ثقتك. يلا نبدأ مع بعض.',
    ps: '<b>ملاحظة:</b> تضغط الزر الأخضر، ويتفعل الدخول مدى الحياة على نفس البريد اللي اشتريت فيه. وإذا ما تبيه، ما فيه مشكلة. دخولك لمدة سنة جاهز.',
    rodape: 'Fluency Route · مسار الطلاقة الأساسية',
    oTitle: 'شكراً لك · مسار الطلاقة الأساسية', oKick: 'تم الشراء', oH1: 'أهلاً بك في المسار!',
    oP: 'كل شي تمام. خلال دقائق توصلك على البريد بيانات الدخول والخطوات الأولى.',
    oPasso: 'الخطوة الجاية', oPasso2: 'شيّك على بريدك (وعلى الرسائل غير المرغوبة بعد). افتح التطبيق من الزر اللي في الرسالة وابدأ أول تدريب لك اليوم. وإذا ما وصلتك الرسالة، <a href="/entrar.html?lang=ar" style="color:#5EEAD4">ادخل من هنا</a>.',
  },

  // 28/12 COREIA: oferta 77g53zxo (US$19) no produto 2066736, /ko/upsell e /ko/thanks, funil da Hotmart "COREIA VITALICIO". Pixel próprio 1033275749330409.
  ko: {
    lang: 'ko', funnel: 'ingles-ko', arq: 'ko-upsell.html', arqObr: 'ko-thanks.html', moeda: '$', simbolo: '$', nome: '하은', cargo: 'Fluency Route',
    title: '결제가 완료됐어요 · 핵심 유창성 루트', anual: '$49', vit: '19', colA: '64px',
    faixa: '결제가 완료됐어요. <b>아직 이 페이지를 닫지 마세요.</b>',
    h1: '축하해요! 이제 핵심 유창성 루트가 시작됐어요.',
    lead: '앱은 이미 준비됐고, 로그인 정보는 이메일로 보내 드렸어요. 열어 보기 전에, <span class="mk">이 페이지에서만 알려 드리는 게 하나 있어요.</span>',
    fatos: ['지금 이용권은 1년이고, 기간이 끝나면 종료돼요.', '프렌즈는 첫 에피소드에만 <span class="mk">장면이 276개</span> 있어요. 그다음엔 나머지 에피소드와 또 다른 미드가 기다리고 있고요.', '그런데 하루하루는 바쁘죠. 일, 육아, 여행까지.'],
    kick: '그래서, 오늘 시작한 분께만',
    h2a: '기간 걱정 없이 하고 싶다면,<br><span class="pv">평생 이용으로 바꾸세요.</span>',
    p1: '결제는 <span class="mk">딱 한 번</span>. 앱을 계속 쓸 수 있어요. 갱신도, 만료일도, 남은 날짜를 셀 일도 없어요.',
    p2: '앞으로 앱에 새 미드나 새 에피소드가 추가되면, 추가 비용 없이 그대로 이용하면 돼요.',
    sempre: [['바빠서 일주일 동안 훈련을 못 했다면?', '앱은 그대로 있어요.'], ['일 때문에 석 달을 쉬었다면?', '멈춘 곳에서 바로 이어서.'], ['여행 전에 복습하고 싶다면?', '앱은 늘 휴대폰 안에.'], ['5년 뒤에는?', '여전히 내 앱이에요.']],
    h2b: '앞으로 3년을<br><span class="pv">비교해 보세요.</span>',
    sem: '1년 이용권을 매년 다시 살 때', com: '평생 이용일 때', anos: ['1년 차', '2년 차', '3년 차'], hoje: '오늘',
    grande: '1년 가격의 절반도 안 돼요. <span class="mk">그리고 이걸로 끝이에요.</span>',
    recibo: ['평생 이용을 추가한 내 루트', ['상품', '핵심 유창성 루트'], ['새로운 미드', '추가 비용 없음'], ['쓰고 싶을 때', '언제든지'], ['이용 기간', '평생']],
    tag: '이 페이지에서만', kbh: '핵심 유창성 루트 <span class="kb-pill">평생</span>', kbsub: '필요할 때 언제든 앱을 열 수 있게',
    de: '<s>매년 $49</s> 대신', paga: '딱 한 번', vista: '한 번 결제 · 자동 갱신 없음',
    lista: ['앱의 모든 기능을 기간 제한 없이', '쉬었다가도 멈춘 곳에서 다시 시작', '새 미드와 새 에피소드도 추가 비용 없이', '갱신 절차도, 연회비도 없음'],
    seguro: '안전한 결제', garantia: '30일 환불 보장',
    urgT: '이 안내는 지금만 볼 수 있어요.',
    urg1: '이 가격의 평생 이용은 구매 직후 이 페이지에서 <b>딱 한 번만</b> 안내해 드려요.',
    urg2: '<span class="mkr">이 페이지를 닫으면 안내도 끝나요.</span>',
    urgBtn: '평생 이용 추가하기',
    obrigado: '믿고 함께해 주셔서 고마워요. 이제 같이 시작해요.',
    ps: '<b>추신.</b> 초록색 버튼을 누르면, 방금 구매한 이메일 계정에 평생 이용이 바로 추가돼요. 추가하지 않아도 괜찮아요. 1년 이용권은 이미 준비돼 있어요.',
    rodape: 'Fluency Route · 핵심 유창성 루트',
    oTitle: '구매해 주셔서 감사합니다 · 핵심 유창성 루트', oKick: '결제 완료', oH1: '루트에 오신 걸 환영해요!',
    oP: '모두 완료됐어요. 몇 분 안에 로그인 정보와 첫 단계를 이메일로 보내 드릴게요.',
    oPasso: '다음 단계', oPasso2: '받은 편지함을 확인해 주세요. 스팸함도 함께 봐 주세요. 이메일 속 버튼으로 앱을 열면 오늘 바로 첫 훈련을 시작할 수 있어요. 이메일이 안 왔다면 <a href="/entrar.html?lang=ko" style="color:#5EEAD4">여기로 들어오세요</a>.',
  },

  ja: {
    lang: 'ja', funnel: 'ingles-ja', arq: 'ja-mukigen.html', arqObr: 'ja-arigatou.html', gads: 'AW-16694165189/FmAbCKvpjM4dEMX9spg-', gadsValor: 9800, gadsMoeda: 'JPY', moeda: '円', simbolo: '¥', nome: 'ユイ', cargo: 'Fluency Route 講師', legal: true,
    title: 'ご購入ありがとうございます · コア英語力へのルート', anual: '9,800円', vit: '3,900', colA: '52px',
    faixa: 'ご購入が完了しました。<b>このページはまだ閉じないでください。</b>',
    h1: 'おめでとうございます！コア英語力へのルート、スタートです。',
    lead: 'アプリはもうご利用いただけます。ログイン情報はメールでお送りしました。その前に、<span class="mk">今このページだけのご案内が1つあります。</span>',
    fatos: ['今のプランは1年間で、期限があります。', 'フレンズは第1話だけで<span class="mk">277シーン</span>。そのあとも、3つのドラマで69話が続きます。', 'そして毎日は忙しいものです。仕事、子育て、旅行。'],
    kick: 'だから、今日始めた方だけに',
    h2a: '期限を気にせず続けたいなら、<br><span class="pv">アクセスを無期限に。</span>',
    p1: 'お支払いは<span class="mk">一回だけ</span>。アプリをずっと使えます。更新も、期限も、残り日数のカウントもありません。',
    p2: 'これからアプリに加わる新しいドラマも新しいエピソードも、追加料金なしでご覧いただけます。',
    sempre: [['忙しくて、1週間トレーニングできなかった？', 'アプリは待っています。'], ['仕事で3か月お休みした？', '止めたところから、すぐ再開。'], ['旅行の前に復習したい？', 'アプリはいつでもそこに。'], ['5年後は？', '今より多くのドラマと一緒に。']],
    h2b: 'これからの3年間で<br><span class="pv">比べてみてください。</span>',
    sem: '1年プランを毎年買い直す場合', com: '無期限アクセスの場合', anos: ['1年目', '2年目', '3年目'], hoje: '今日',
    grande: '1年分の半分以下。<span class="mk">しかも、これっきり。</span>',
    recibo: ['無期限アクセスを追加したプラン', ['商品', 'コア英語力へのルート'], ['新しいドラマ', '追加料金なし'], ['使いたいとき', 'いつでも'], ['アクセスの期限', 'なし']],
    tag: 'このページだけ', kbh: 'コア英語力へのルート <span class="kb-pill">無期限</span>', kbsub: '使いたいときに、いつでもアプリを',
    de: '<s>毎年 9,800円</s> ではなく', paga: '一回だけ', vista: '税込 · 一回払い · 自動更新なし',
    lista: ['アプリの全機能を、期限なしで', 'お休みしても、止めたところから再開', '新しいドラマもエピソードも追加料金なし', '更新の手続きも、更新料もなし'],
    seguro: '安全なお支払い', garantia: '30日間返金保証',
    urgT: 'このご案内は、今だけです。',
    urg1: '無期限アクセスは、<b>ほかでは販売していません</b>。サイトにも、アプリの中にもありません。ご購入直後のこのページで、一度だけご案内しています。',
    urg2: '<span class="mkr">このページを閉じると、ご案内は終了します。</span>',
    urgBtn: '無期限アクセスを追加する',
    obrigado: '信頼してくださって、ありがとうございます。一緒に始めましょう。',
    ps: '<b>追伸</b> 緑のボタンを押すだけで、先ほどのご購入と同じメールアドレスに無期限アクセスが追加されます。追加しなくても大丈夫です。1年間のアクセスは、もうご利用いただけます。',
    rodape: 'Fluency Route · コア英語力へのルート',
    oTitle: 'ご購入ありがとうございます · コア英語力へのルート', oKick: 'ご購入完了', oH1: 'ルートへようこそ！',
    oP: 'お手続きが完了しました。数分以内に、ログイン情報と最初のステップをメールでお送りします。',
    oPasso: '次のステップ', oPasso2: '受信トレイをご確認ください（迷惑メールフォルダもあわせてご確認ください）。メールのボタンからアプリを開けば、今日から最初のレッスンを始められます。',
    // 16/12 up2 (速習コース) e downsell (ライト). Ordem no funil da Hotmart: mukigen → sokushu → (recusa) sokushu-lite → arigatou.
    up2: [
      {
        arq: 'ja-sokushu.html', page: 'upsell2', title: '速習コースのご案内 · コア英語力へのルート', preco: '19,800',
        faixa: 'もう1つだけ、ご案内があります。<b>このページはまだ閉じないでください。</b>',
        h1: 'アプリは「方法」です。<br>続けられるかどうかは、<br>これからの90日で決まります。',
        lead: '英語の勉強をやめてしまう人の多くは、方法でつまずくのではありません。<span class="mk">ひとりで続けること</span>でつまずきます。',
        fatos: ['何をすればいいかわからない日がある。', '忙しい週が続いて、いつの間にか開かなくなる。', '上達しているのか、自分ではわからない。'],
        kick: 'だから、今日始めた方だけに',
        h2a: '90日間、毎日やることが決まっている<br><span class="pv">「速習コース」</span>',
        p1: 'アプリはそのままに、毎日のプランと毎週のふり返りを加えます。今日から使えるのは、この4つです。',
        itens: [
          ['90日プラン', '最初に3つの質問に答えると、あなたのレベルと使える時間（10分・20分・30分）に合わせて、毎日のミッションが決まります。耳 → 口 → 会話 → 英語漬け → 卒業の5つのフェーズで進みます。'],
          ['週替わりチャレンジ', '13週間、毎週ひとつ。小さくて少し照れくさいことですが、頭の中の英語を口から出す練習になります。'],
          ['毎週の発音チェック', '毎週5つのフレーズを声に出すと、AIが1語ずつ採点します。週ごとのスコアがグラフで残ります。'],
          ['毎週の発音レポート', '毎週月曜日、講師のユイからメールが届きます。その週の録音回数と平均スコア、上達した単語、次に練習したい単語を、あなたの実際の録音からまとめます。'],
        ],
        h2b: '毎日はこう進みます',
        dia: ['プランを開くと、<span class="mk">今日のミッション</span>が表示されます。アプリでミッションをこなして、「完了」を押すだけ。連続日数も記録されます。', '週に一度、発音チェック。そして月曜日にレポートが届き、次の1週間で何を直せばいいかがわかります。'],
        tag: 'このページだけ', kbh: '速習コース <span class="kb-pill">90日</span>', kbsub: '毎日のプランと、毎週のふり返り',
        lista: ['あなた専用の90日プラン（毎日のミッション）', '週替わりチャレンジ（13週）', 'AIによる毎週の発音チェック', 'ユイからの毎週の発音レポート（メール）'],
        urgT: 'このご案内は、今だけです。', urg1: '速習コースは、<b>ほかでは販売していません</b>。ご購入直後のこのページで、一度だけご案内しています。<span class="mkr">このページを閉じると、ご案内は終了します。</span>',
        urgBtn: '速習コースを追加する',
        obrigado: '90日後、字幕なしのシーンを見て「わかる」と感じていただけるように。一緒に進みましょう。',
        ps: '<b>追伸</b> ボタンを押すだけで、先ほどと同じメールアドレスに速習コースが追加され、プランへのリンクがメールで届きます。追加しなくても大丈夫です。アプリは、もうご利用いただけます。',
      },
      {
        arq: 'ja-sokushu-lite.html', page: 'downsell', title: '速習コース ライトのご案内 · コア英語力へのルート', preco: '9,800',
        faixa: '最後のご案内です。<b>このページはまだ閉じないでください。</b>',
        h1: 'わかりました。<br>では、もっとシンプルな形で。',
        lead: '発音チェックやレポートはなくてもいい。でも、<span class="mk">毎日何をやるかは決めておきたい。</span>そんな方のための「ライト」です。',
        fatos: ['毎日のミッションは、速習コースと同じ90日プラン。', '週替わりチャレンジも同じ13週。', '毎週の発音チェックとユイのレポートは含まれません。'],
        kick: '半分の価格で',
        h2a: '毎日やることが決まっている<br><span class="pv">「速習コース ライト」</span>',
        p1: '今日から使えるのは、この2つです。',
        itens: [
          ['90日プラン', '3つの質問に答えると、あなたのレベルと時間に合わせて毎日のミッションが決まります。5つのフェーズで、耳から英語漬けまで進みます。'],
          ['週替わりチャレンジ', '13週間、毎週ひとつ。頭の中の英語を口から出すための、小さな習慣です。'],
        ],
        h2b: '毎日はこう進みます',
        dia: ['プランを開くと、今日のミッションが表示されます。アプリでこなして、「完了」を押すだけ。連続日数も記録されます。'],
        tag: 'このページだけ', kbh: '速習コース <span class="kb-pill">ライト</span>', kbsub: '毎日のプランだけを、シンプルに',
        lista: ['あなた専用の90日プラン（毎日のミッション）', '週替わりチャレンジ（13週）'],
        urgT: 'これが最後のご案内です。', urg1: 'ライトも、<b>ほかでは販売していません</b>。<span class="mkr">このページを閉じると、ご案内は終了します。</span>',
        urgBtn: 'ライトを追加する',
        obrigado: 'どちらを選んでも大丈夫です。アプリで、今日の1分から始めましょう。',
        ps: '<b>追伸</b> ボタンを押すだけで、同じメールアドレスにライトが追加されます。追加しなくても、アプリはもうご利用いただけます。',
      },
    ],
  },
}

// japonês não tem espaço: BudouX marca onde a linha pode quebrar (<wbr>) e o CSS proíbe quebrar no resto
let parserJa
function quebraJa(html) {
  if (!parserJa) parserJa = require(process.env.BUDOUX || path.join(raiz, '../vsl-europa/jp/node_modules/budoux')).loadDefaultJapaneseParser()
  const partes = html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>|<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->|<[^>]+>)/)
  return partes.map((p, i) => (i % 2 || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(p) ? p : parserJa.parse(p).join('<wbr>'))).join('')
}
const CSS_KO = `
  body,.up,.g,.up .kb-tag{font-family:'Inter','Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif!important}
  .up,.g{word-break:keep-all;overflow-wrap:anywhere}
  .up h1{font-size:clamp(27px,7vw,40px);line-height:1.3}.up h2{line-height:1.35}.up h2 .pv{line-height:1.45}.up p{line-height:1.75}.up .lead{line-height:1.65}.up .grande{line-height:1.45}
  .up h1,.up h2,.g h1{text-wrap:balance}.up .kick,.up .urg-t,.up .grande,.up h1,.up h2,.g h1{letter-spacing:0}.up .urg-t{line-height:1.4!important}.up .kb-vista{margin-top:14px}`
const CSS_AR = `
  body,.up,.g,.up .kb-tag{font-family:'Tajawal','Inter',system-ui,sans-serif!important}
  .up *,.g *{letter-spacing:0!important}
  .up h1{line-height:1.35}.up h2{line-height:1.4}.up h2 .pv{line-height:1.5}.up p{line-height:1.8}.up .lead{line-height:1.7}.up .grande{line-height:1.5}
  .up .urg-t{line-height:1.4!important}.up .kb-vista{margin-top:14px}.g h1{line-height:1.4}.g .box{text-align:right}
  .up .fatos{border-left:0;border-right:4px solid #1d1b18;padding:2px 16px 2px 0}`
const CSS_JA = `
  body,.up,.g,.up .kb-tag{font-family:'Inter','Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',Meiryo,sans-serif!important}
  .up,.g{word-break:keep-all;overflow-wrap:anywhere;line-break:strict}
  .up h1{font-size:clamp(27px,7vw,40px);line-height:1.28;letter-spacing:0}
  .up h2{font-size:clamp(24px,6.2vw,33px);line-height:1.35;letter-spacing:0}
  .up h2 .pv{line-height:1.5}
  .up .lead{line-height:1.7}.up p{line-height:1.8}.up .fatos p{line-height:1.6}.up .grande{line-height:1.5;letter-spacing:0}
  .up .kick{letter-spacing:.04em}.up .urg-t{line-height:1.4!important;letter-spacing:0}
  .up .kb-vista{margin-top:14px}
  .up .rodape a{color:inherit}.g h1{letter-spacing:0;line-height:1.35}`

// pixel EUROPA (PageView dual: navegador + CAPI /api/track-eu, mesmo eventID) + evento no painel (funnel_events)
function rastreio(t, page) {
  return `<script>
(function(){function ck(n){var m=document.cookie.match(new RegExp('(?:^|; )'+n+'=([^;]*)'));return m?decodeURIComponent(m[1]):undefined}
function uuid(){try{return crypto.randomUUID()}catch(e){return Date.now()+'-'+Math.random().toString(36).slice(2)}}
var qp=new URLSearchParams(location.search);var eid=Date.now()+'-'+Math.random().toString(36).slice(2,10);
var ext=ck('_fluency_eu_uid');if(!ext){ext=uuid();document.cookie='_fluency_eu_uid='+encodeURIComponent(ext)+'; path=/; max-age=63072000; SameSite=Lax'}
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${PIXEL}');fbq('track','PageView',{},{eventID:eid});
try{var body=JSON.stringify({event:'PageView',eventId:eid,fbc:ck('_fbc'),fbp:ck('_fbp'),external_id:ext});if(!(navigator.sendBeacon&&navigator.sendBeacon('/api/track-eu',new Blob([body],{type:'application/json'}))))fetch('/api/track-eu',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:body})}catch(e){}
try{var sid=localStorage.getItem('fr_sid')||uuid();localStorage.setItem('fr_sid',sid);fetch('${SUPA_URL}',{method:'POST',keepalive:true,headers:{'apikey':'${ANON}','Authorization':'Bearer ${ANON}','Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({funnel:'${t.funnel}',page:'${page}',event:'pageview',variant:'A',session_id:sid,utm_source:qp.get('utm_source'),utm_campaign:qp.get('utm_campaign'),utm_content:qp.get('utm_content'),path:(location.pathname+location.search).slice(0,500),referrer:document.referrer||null,user_agent:(navigator.userAgent||'').slice(0,500)})}).catch(function(){})}catch(e){}
})();
</script>${t.gads ? gadsCompra(t) : ''}`
}

// 16/12 JAPÃO no YouTube Ads: conversão "Compra JAPÃO pagina" (7948416171). Dispara uma vez por compra na 1ª página
// pós-checkout que abrir (mukigen ou arigatou); o fsid da Hotmart vira transaction_id e trava no localStorage (modelo GoogleCompra.tsx).
function gadsCompra(t) {
  return `<script>
(function(){try{var q=new URLSearchParams(location.search);var id=q.get('fsid')||q.get('transaction')||'';var k='gcompra:${t.gads}:'+(id||'semid');
var v=localStorage.getItem(k);if(v&&(id||Date.now()-(+v)<432e5))return;localStorage.setItem(k,String(Date.now()));
var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=AW-16694165189';document.head.appendChild(s);
window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','AW-16694165189');
gtag('event','conversion',{send_to:'${t.gads}',value:${t.gadsValor},currency:'${t.gadsMoeda}',transaction_id:id});}catch(e){}})();
</script>`
}

function upsell(t) {
  const oferta = `
<div class="kb-buy" id="oferta"><div class="kb-card">
  <span class="kb-tag">${t.tag}</span>
  <p class="kb-h">${t.kbh}</p>
  <p class="kb-sub"><span>${t.kbsub}</span></p>
  <p class="kb-de">${t.de}</p>
  <div class="kb-preco"><span class="x"><span>${t.paga}</span><span class="rs">${t.simbolo || '€'}</span></span><span class="v">${t.vit}</span></div>
  <p class="kb-vista">${t.vista}</p>
  <div id="hotmart-sales-funnel" class="hm-widget"></div>
  <ul class="kb-lista">
${t.lista.map((x) => `    <li>${ok}${x}</li>`).join('\n')}
  </ul>
  <div class="kb-selos"><span><svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>${t.seguro}</span><span><svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>${t.garantia}</span></div>
</div></div>`
  const carta = `
<div class="faixa">${t.faixa}</div>
<main class="carta">
  <h1>${t.h1}</h1>
  <p class="lead">${t.lead}</p>
  <div class="fatos">
${t.fatos.map((x) => `    <p>${x}</p>`).join('\n')}
  </div>
  <span class="kick">${t.kick}</span>
  <h2>${t.h2a}</h2>
  <p>${t.p1}</p>
  <p>${t.p2}</p>
  <div class="sempre">
${t.sempre.map(([q, r]) => `    <div class="q">${q}</div><div class="r">${ok}${r}</div>`).join('\n')}
  </div>
  <h2>${t.h2b}</h2>
  <div class="conta">
    <div class="bloco">
      <p class="tit">${t.sem}</p>
${t.anos.map((a) => `      <div class="ano"><span class="a">${a}</span><span class="b r">${t.anual}</span></div>`).join('\n')}
    </div>
    <div class="bloco">
      <p class="tit">${t.com}</p>
      <div class="ano"><span class="a">${t.hoje}</span><span class="b v">${t.vit}${t.moeda || ' €'}</span></div>
      <div class="ano"><span class="a">${t.anos[1]}</span><span class="b z">0${t.moeda || ' €'}</span></div>
      <div class="ano"><span class="a">${t.anos[2]}</span><span class="b z">0${t.moeda || ' €'}</span></div>
    </div>
  </div>
  <p class="grande">${t.grande}</p>
  <div class="recibo vit">
    <div class="topo">${ok}${t.recibo[0]}</div>
${t.recibo.slice(1).map(([a, b], i) => `    <div class="lin${i === 3 ? ' fim' : ''}"><span>${a}</span><span>${b}</span></div>`).join('\n')}
  </div>
  ${oferta}
  <div class="urg">
    <p class="urg-t">${t.urgT}</p>
    <p>${t.urg1}</p>
    <p>${t.urg2}</p>
    <a class="urg-btn" href="#oferta">${t.urgBtn}</a>
  </div>
  <div class="assin">
    <p>${t.obrigado}</p>
    <p class="nome">${t.nome || 'Manuela'}</p>
    <p class="cargo">${t.cargo || 'Fluency Route'}</p>
  </div>
  <div class="ps">
    <p>${t.ps}</p>
  </div>
  <p class="rodape">${t.rodape}${t.legal ? '<br><a href="/ja/tokushoho" target="_blank" rel="noopener">特定商取引法に基づく表記</a>' : ''}</p>
</main>`
  return `<!DOCTYPE html>
<html lang="${t.lang}"${t.lang === 'ar' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light">
<title>${t.title}</title>
<link rel="preconnect" href="https://checkout.hotmart.com" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900${t.lang === 'ar' ? '&family=Tajawal:wght@400;500;700;800;900' : ''}&display=swap" rel="stylesheet">
<style>${styles}
  .up .conta .ano .a{flex:0 0 ${t.colA}}
  html,body{margin:0}${t.lang === 'ja' ? CSS_JA : t.lang === 'ar' ? CSS_AR : t.lang === 'ko' ? CSS_KO : ''}
</style>
</head>
<body>
<div class="up">${carta}
</div>
<!-- widget do funil de vendas da Hotmart: botões aceitar/recusar de 1 clique -->
<script src="https://checkout.hotmart.com/lib/hotmart-checkout-elements.js" async></script>
<script>
(function(){var n=0;var iv=setInterval(function(){var el=document.getElementById('hotmart-sales-funnel');
if(window.checkoutElements&&el&&!el.childElementCount){try{window.checkoutElements.init('salesFunnel').mount('#hotmart-sales-funnel')}catch(e){}}
if((el&&el.childElementCount)||++n>40)clearInterval(iv)},300)})();
</script>
${rastreio(t, 'upsell')}
</body>
</html>
`
}

// 16/12 JAPÃO up2 (速習コース ¥19.800) e downsell (ライト ¥9.800): mesma casca do upsell (estilos, widget de 1 clique
// da Hotmart, rastreio), carta própria. Só promete o que a entrega tem: plano de 90 dias, desafio da semana,
// 発音チェック semanal e relatório da Yui toda segunda (o Lite não tem os dois últimos). Entrega: ja-coach.html.
function up2(t, o) {
  const carta = `
<div class="faixa">${o.faixa}</div>
<main class="carta">
  <h1>${o.h1}</h1>
  <p class="lead">${o.lead}</p>
  <div class="fatos">
${o.fatos.map((x) => `    <p>${x}</p>`).join('\n')}
  </div>
  <span class="kick">${o.kick}</span>
  <h2>${o.h2a}</h2>
  <p>${o.p1}</p>
  <div class="sempre">
${o.itens.map(([q, r]) => `    <div class="q">${q}</div><div class="r">${ok}${r}</div>`).join('\n')}
  </div>
  <h2>${o.h2b}</h2>
${o.dia.map((x) => `  <p>${x}</p>`).join('\n')}
  <div class="kb-buy" id="oferta"><div class="kb-card">
    <span class="kb-tag">${o.tag}</span>
    <p class="kb-h">${o.kbh}</p>
    <p class="kb-sub"><span>${o.kbsub}</span></p>
    <div class="kb-preco"><span class="x"><span>${t.paga}</span><span class="rs">${t.simbolo}</span></span><span class="v" style="font-size:64px;white-space:nowrap">${o.preco}</span></div>
    <p class="kb-vista">${t.vista}</p>
    <div id="hotmart-sales-funnel" class="hm-widget"></div>
    <ul class="kb-lista">
${o.lista.map((x) => `      <li>${ok}${x}</li>`).join('\n')}
    </ul>
    <div class="kb-selos"><span><svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>${t.seguro}</span><span><svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>${t.garantia}</span></div>
  </div></div>
  <div class="urg">
    <p class="urg-t">${o.urgT}</p>
    <p>${o.urg1}</p>
    <a class="urg-btn" href="#oferta">${o.urgBtn}</a>
  </div>
  <div class="assin">
    <p>${o.obrigado}</p>
    <p class="nome">${t.nome}</p>
    <p class="cargo">${t.cargo}</p>
  </div>
  <div class="ps"><p>${o.ps}</p></div>
  <p class="rodape">${t.rodape}<br><a href="/ja/tokushoho" target="_blank" rel="noopener">特定商取引法に基づく表記</a></p>
</main>`
  return upsell(t).replace(/<title>[^<]*<\/title>/, `<title>${o.title}</title>`)
    .replace(/<div class="up">[\s\S]*?\n<\/div>\n<!-- widget/, `<div class="up">${carta}\n</div>\n<!-- widget`)
    .replace(`funnel:'${t.funnel}',page:'upsell'`, `funnel:'${t.funnel}',page:'${o.page}'`)
}

function obrigado(t) {
  return `<!DOCTYPE html>
<html lang="${t.lang}"${t.lang === 'ar' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${t.oTitle}</title>
<style>
  html,body{margin:0;background:#0A0A0A}
  .g{min-height:100vh;color:#fff;display:flex;align-items:center;justify-content:center;padding:40px 24px;box-sizing:border-box;font-family:'DM Sans',system-ui,-apple-system,sans-serif}
  .g main{max-width:560px;width:100%;text-align:center}
  .g .ck{width:80px;height:80px;border-radius:50%;background:rgba(15,118,110,.15);border:2px solid #0F766E;margin:0 auto 24px;display:flex;align-items:center;justify-content:center}
  .g .k{font-size:11px;letter-spacing:4px;text-transform:uppercase;font-weight:700;color:#0F766E;margin:0 0 16px}
  .g h1{font-size:clamp(28px,6vw,40px);font-weight:800;line-height:1.15;letter-spacing:-.03em;margin:0 0 20px}
  .g .p{font-size:16px;line-height:1.65;color:rgba(255,255,255,.72);margin:0 0 28px}
  .g .box{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:20px 24px;text-align:left;font-size:14px;color:rgba(255,255,255,.7);line-height:1.6}
  .g .box b{display:block;color:#fff;margin:0 0 8px}
  .g .rod{margin-top:48px;font-size:11px;color:rgba(255,255,255,.3);letter-spacing:2px;text-transform:uppercase}${t.lang === 'ja' ? CSS_JA : t.lang === 'ar' ? CSS_AR : t.lang === 'ko' ? CSS_KO : ''}
</style>
</head>
<body>
<div class="g"><main>
  <div class="ck"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></div>
  <p class="k">${t.oKick}</p>
  <h1>${t.oH1}</h1>
  <p class="p">${t.oP}</p>
  <div class="box"><b>${t.oPasso}</b>${t.oPasso2}</div>
  <p class="rod">Fluency Route</p>
</main></div>
${rastreio(t, 'obrigado')}
</body>
</html>
`
}

// 19/12 teste de preço da França (metade vê 67, metade vê 49): quem compra a 49 cai no funil FRANCE A VIE 49 → /fr/a-vie-49, vitalício 19 € (oferta 413640ku)
L.fr49 = { ...L.fr, arq: 'fr-a-vie-49.html', anual: '49 €', vit: '19', de: 'au lieu de <s>49 € chaque année</s>, seulement' }
// Coreia: pixel próprio e cifrão na frente (28/12). Uso: node scripts/gerar-upsell-eu.js ko  (gera só essa língua)
const ajusta = (t, h) => t.lang !== 'ko' ? h : h.split(PIXEL).join('1033275749330409').split('/api/track-eu').join('/api/track-ko').split('_fluency_eu_uid').join('_fluency_ko_uid').split('>19$<').join('>$19<').split('>0$<').join('>$0<')
for (const t of Object.values(L).filter((t) => !process.argv[2] || t.lang === process.argv[2])) {
  fs.writeFileSync(path.join(raiz, 'public', t.arq), t.lang === 'ja' ? quebraJa(upsell(t)) : ajusta(t, upsell(t)))
  fs.writeFileSync(path.join(raiz, 'public', t.arqObr), t.lang === 'ja' ? quebraJa(obrigado(t)) : ajusta(t, obrigado(t)))
  console.log('ok', t.arq, t.arqObr)
  for (const o of t.up2 || []) { fs.writeFileSync(path.join(raiz, 'public', o.arq), quebraJa(up2(t, o))); console.log('ok', o.arq) }
}
