import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.0.5', '192.168.0.0/24'],
  async redirects() {
    return [
      { source: '/aula-vsl', destination: '/vsl2', permanent: true },
      { source: '/rota-fluencia', destination: '/vsl', permanent: true },
      { source: '/rota-fluencia/checkout', destination: '/subscribe', permanent: true },
      // 19/11: Marcos subiu a SCALE do Spanish apontando pra bridge e quer mandar direto pra VSL sem mexer nos anúncios.
      // Redirect temporário (307) leva a query (utm/fbclid) junto. Pra voltar a bridge: apagar esta linha (o rewrite pro .html continua lá).
      { source: '/spanish/bridge', destination: '/spanish', permanent: false },
    ]
  },
  async rewrites() {
    return {
      // beforeFiles vence a rota app/bridge — serve a versão estática leve (42KB vs 691KB)
      beforeFiles: [
        // 09/12 (Marcos): PÁGINA ÚNICA no ar pro tráfego do ebook (?fluxo=vsl dos anúncios); ?nova=1 continua abrindo pra teste
        { source: '/ebook', has: [{ type: 'query', key: 'nova', value: '1' }], destination: '/ebook-aula.html' },
        // 10/12 (Marcos): fluxo=vsl VOLTOU pra captura -> /ebook/pronto-sl (clique pra ouvir); a página única derrubou a retenção
        { source: '/bridge', destination: '/bridge.html' },
        { source: '/bridge2', destination: '/bridge.html' },
        // 10/11: bridge antiga (09c62a7) só pros afiliados convidados; ?vsl=fk2 leva pra VSL com lead
        { source: '/bridge-af', destination: '/bridge-af.html' },
        // sales letter em 4 páginas por clique (fonte: ~/fluency-sales-letter/sales-letter-v4.html), 12x R$29 DlmRal3
        { source: '/carta', destination: '/carta.html' },
        // quiz-bridge modelado no quiz "Método APA" da Teacher Poli (inlead), 10 etapas → /vsl com respostas na query
        { source: '/quiz-ingles', destination: '/quiz-ingles.html' },
        // versão paralela para comparação, preserva a /carta atual
        { source: '/carta-paralela', destination: '/carta-paralela.html' },
        // versão anterior (texto da VSL colado, bridge-letter.html), guardada
        { source: '/carta-vsl', destination: '/carta-vsl.html' },
        // versão anterior da carta (texto do doc "E se você já soubesse"), guardada pra comparação
        { source: '/carta-doc', destination: '/carta-doc.html' },
        // mesma cirurgia da bridge: vence a rota app/vsl — estática self-contained
        // (103KB total vs 15KB HTML + 673KB de chunks React). /vsl2 segue React.
        { source: '/vsl', destination: '/vsl.html' },
        // 17/11: site novo da VSL de Friends (gerado por scripts/gerar-vsl-friends.js), R$19/mês, checkout ESzq5JN (R$193). Não toca a /vsl
        { source: '/friends', destination: '/vsl-friends.html' },
        // 24/11: TESTE PARALELO = a /friends com o quiz demo-app por cima (scripts/gerar-friends-quiz.js). A /friends não muda.
        { source: '/friends-quiz', destination: '/vsl-friends-quiz.html' },
        // 08/12: VSL de destino do TESTE GRÁTIS guiado do app e do EBOOK (scripts/gerar-vsl-friends-pronto.js). A /friends não muda.
        { source: '/teste/pronto', destination: '/vsl-friends-pronto.html' },
        // 10/12: CAPTURA do teste grátis (lead magnet irmão do ebook): cadastro → conta com login e senha → teste no app (public/teste-gratis.html)
        { source: '/teste-gratis', destination: '/teste-gratis.html' },
        { source: '/teste-de-ingles', destination: '/teste-gratis.html' },
        { source: '/ebook/pronto', destination: '/vsl-friends-pronto.html' },
        // 10/12 noite (Marcos): banner do App Friends na área de membros abre a VSL DIRETO (sem presell, sem faixa). Conta como _ebook no player.
        { source: '/ebook/app', destination: '/vsl-friends-pronto-quiz.html' } /* 14/12 (Marcos): com o typebot antes da VSL; pra voltar: /vsl-friends-pronto.html */,
        { source: '/ebook/pronto-sl', destination: '/vsl-semlead-pronto.html' },
        // 10/12 (Marcos): oferta R$27 'Rota da Fluência' (curso em vídeo, Kiwify y3yjhRN) = obrigado do ebook
        { source: '/ebook/curso', destination: '/aula-completa.html' },
        // 10/12 (Marcos): área de membros SÓ do funil do ebook (ebook + Curso em Vídeo; o app como próximo degrau). ?l=<id do lead>
        { source: '/membros', destination: '/membros.html' },
        // 10/12 noite: área DEDICADA do curso Rota da Fluência (mesma página, modo curso pelo caminho)
        { source: '/membros/rota', destination: '/membros.html' },
        // 12/12 (Marcos): material da aula em slides, junto do vídeo único da Rota da Fluência
        { source: '/membros/slides', destination: '/membros-slides.html' },
        // 10/12 (Marcos): obrigado = anúncio campeão app-g2-hook como post + "Saiba mais" → /friends (A/B com pronto-sl, chave eb_ab2)
        { source: '/ebook/feed', destination: '/ebook-feed.html' },
        // 10/12 (Marcos): PÁGINA ÚNICA cadastro → anúncio (play no toque do envio) → VSL Friends (play no toque do Saiba mais). scripts/gerar-ebook-feed-unica.js
        { source: '/ebook/unica', destination: '/ebook-unica.html' },
        // 30/11: VSL NOVA de Friends BR com a Manuela Iriany (avatar IA), teste com 5 ads dela. Gerada por scripts/gerar-vsl-friends-manuela.js. A /friends não muda.
        { source: '/friends-m', destination: '/vsl-friends-manuela.html' },
        // 23/11: cópia da /friends pro LINK DA BIO do Instagram (oferta aberta, sem presell, UTM de bio automática). Gerada por scripts/gerar-vsl-friends-bio.js
        { source: '/bio', destination: '/vsl-friends-bio.html' },
        // 01/12: /friends ABERTA (oferta sem espera, sem presell) pra remarketing e pesquisa do Google. Gerada por scripts/gerar-vsl-friends-rmkt.js
        { source: '/friends-aberta', destination: '/vsl-friends-rmkt.html' },
        // 23/11 (Marcos): o link da bio do Instagram é a /aberta; ela passa a ser a versão aberta da /friends (antes: app/aberta = VSL antiga com alwaysOpen). Pra voltar: apagar esta linha.
        // 24/11 (Marcos): /aberta (bio) = TYPEBOT do inglês com rastreio de bio (scripts/gerar-friends-quiz-bio.js). Antes: /vsl-friends-bio.html.
        { source: '/aberta', destination: '/vsl-friends-quiz-bio.html' },
        // oferta R$99/mês anual (checkout 6Fftr2I) — página nova, não toca a /vsl
        { source: '/vsl3', destination: '/vsl3.html' },
        // 14/11: página paralela pro afiliado, sem lead (fk1), checkout jTO3lIy 12x R$49 — não toca a /vsl
        { source: '/vsl49', destination: '/vsl49.html' },
        // 14/11: paralela do afiliado, sem lead (fk1), cupom -R$100 → checkout NTZlmFP R$383 (12x R$39,61); expira → jTO3lIy
        { source: '/vsl39', destination: '/vsl39.html' },
        // 14/11: página EXCLUSIVA de conferência da VSL da aula do YouTube (cortada × integral), fora do funil, sem pixel, noindex
        { source: '/vsl-yt', destination: '/vsl-yt.html' },
        // 14/11: duplicata da /vsl49 com a AULA DO YOUTUBE full (com digitação) + oferta, 52:21, pra testar tráfego (variant vsl_aula_ig)
        { source: '/vsl-aula', destination: '/vsl-aula.html' },
        // mesma cirurgia da bridge na versão Spanish/USA — estática (48KB vs ~728KB de chunks)
        { source: '/spanish/bridge', destination: '/spanish-bridge.html' },
        // funil LATAM ES como subpasta (padrão /spanish): bridge estática portada
        { source: '/es/bridge', destination: '/es-bridge.html' },
        // 25/11: /friends versão LATAM (VSL Friends da profesora Manuela, USD 49 Hotmart). Gerada por scripts/gerar-vsl-friends-latam.js. Não toca a /es/vsl
        { source: '/es/friends', destination: '/es-friends.html' },
        // 14/12 (Marcos): VSL Friends no JAPÃO (Yui, 9.800 ienes). Gerada por scripts/gerar-vsl-friends-ja.js
        { source: '/ja/friends', destination: '/ja-friends.html' },
        { source: '/ja/tokushoho', destination: '/ja-tokushoho.html' },
        { source: '/tr/friends', destination: '/tr-friends.html' },
        // 28/12 (Marcos): VSL Friends na COREIA (US$49). scripts/gerar-vsl-friends-ko.js
        { source: '/ko/friends', destination: '/ko-friends.html' },
        { source: '/ko/upsell', destination: '/ko-upsell.html' }, // 28/12 vitalício Coreia US$19
        { source: '/ko/thanks', destination: '/ko-thanks.html' },
        // 23/12 (Marcos): VSL Friends em ÁRABE pro Golfo (Noura, US$39). scripts/gerar-vsl-friends-ar.js; upsell por gerar-upsell-eu.js
        { source: '/ar/friends', destination: '/ar-friends.html' },
        { source: '/ar/upsell', destination: '/ar-upsell.html' },
        { source: '/ar/shukran', destination: '/ar-shukran.html' },
        { source: '/ja/mukigen', destination: '/ja-mukigen.html' }, // 14/12 upsell vitalício Japão
        { source: '/ja/arigatou', destination: '/ja-arigatou.html' },
        { source: '/ja/sokushu', destination: '/ja-sokushu.html' }, // 16/12 up2 Japão (速習コース)
        { source: '/ja/sokushu-lite', destination: '/ja-sokushu-lite.html' }, // 16/12 downsell Japão
        { source: '/ja/coach', destination: '/ja-coach.html' },
        // 01/12: /es/friends ABERTA (oferta sem espera, sem presell) pra remarketing do Google. scripts/gerar-vsl-friends-rmkt.js
        { source: '/es/friends-aberta', destination: '/es-friends-rmkt.html' },
        // 02/12: LINK DA BIO do Instagram da LATAM = /es/friends com o typebot em espanhol por cima (scripts/gerar-es-friends-quiz-bio.cjs), igual à /aberta do Brasil
        { source: '/es/aberta', destination: '/es-friends-quiz-bio.html' },
        // 04/12: REMARKETING LATAM (anúncio) = typebot em espanhol sem rastreio de bio, igual à /friends-quiz do Brasil (scripts/gerar-es-friends-quiz.cjs)
        { source: '/es/friends-quiz', destination: '/es-friends-quiz.html' },
        // 11/12: EUROPA = a /es/friends em italiano e francês (VSL da Manuela IT/FR, €97 Hotmart, pixel FLUENCY EUROPA). scripts/gerar-vsl-friends-eu.js
        { source: '/it/friends', destination: '/it-friends.html' },
        { source: '/fr/friends', destination: '/fr-friends.html' },
        // 14/12 (Marcos): TYPEBOT em italiano e francês por cima da VSL, pros anúncios (scripts/gerar-typebot-eu.cjs)
        { source: '/it/friends-quiz', destination: '/it-friends-quiz.html' },
        { source: '/fr/friends-quiz', destination: '/fr-friends-quiz.html' },
        // 11/12: upsell VITALÍCIO IT/FR (clone do /es/vitalicio, €27, funil Hotmart) + obrigado. scripts/gerar-upsell-eu.js
        { source: '/it/a-vita', destination: '/it-a-vita.html' },
        { source: '/fr/a-vie', destination: '/fr-a-vie.html' },
        { source: '/fr/a-vie-49', destination: '/fr-a-vie-49.html' }, // 19/12 teste de preço FR: vitalício 19 € de quem comprou a 49
        { source: '/it/grazie', destination: '/it-grazie.html' },
        { source: '/fr/merci', destination: '/fr-merci.html' },
        // 01/12: a Central de dados do Google Ads só aceita URL terminando em .csv (importação diária de vendas, auth Basic)
        { source: '/google-vendas.csv', destination: '/api/google-conversions' },
        { source: '/google-vendas-latam.csv', destination: '/api/google-conversions?m=latam' },
        { source: '/google-vendas-trick.csv', destination: '/api/google-conversions?m=trick' },
      ],
      afterFiles: [
        { source: '/manu', destination: '/manu.html' },
        // 08/12: EBOOK DA FLUÊNCIA (lead magnet): /ebook = captura, /ebook/ler = leitor estilo Kindle. Fonte em ~/funis/ebook-fluencia
        // 09/12: PÁGINA ÚNICA (cadastro + VSL longa, play com som no toque do cadastro). Em teste: só com ?nova=1 (scripts/gerar-ebook-aula.js)
        { source: '/ebook', destination: '/ebook/index.html' },
        { source: '/ebook/ler', destination: '/ebook/ler.html' },
        // 09/12: teste de VENDA do ebook a R$19 (pixel próprio 3873282292821989): /ebook/comprar = página de venda, /ebook/obrigado = pós-compra → teste grátis do app
        { source: '/ebook/comprar', destination: '/ebook/comprar.html' },
        { source: '/ebook/obrigado', destination: '/ebook/obrigado.html' },
        // 09/12: UPSELL de 1 clique do ebook = a VSL de Friends com o botão da Kiwify (scripts/gerar-ebook-upsell.js). A Kiwify do ebook redireciona pra cá.
        { source: '/ebook/oferta', destination: '/ebook-oferta.html' },
        // 13/12 (Marcos): FUNIL DO EBOOK em espanhol (LATAM) e francês (França), igual ao do Brasil: captura → área → leitor/aula em slides → VSL direta.
        // Gerado por ~/funis/ebook-idiomas/funil/gera-funil.cjs (não editar o HTML à mão).
        { source: '/es/ebook', destination: '/es-ebook/index.html' },
        { source: '/es/ebook/area', destination: '/es-ebook/area.html' },
        { source: '/es/ebook/listo', destination: '/es-ebook/listo.html' }, // 23/12 (Marcos): obrigado do ebook = VSL com o aviso do e-mail
        { source: '/es/ebook/leer', destination: '/es-ebook/ler.html' },
        { source: '/es/ebook/app', destination: '/es-ebook/app-quiz.html' } /* 14/12: typebot antes da VSL; pra voltar: app.html */,
        { source: '/fr/ebook', destination: '/fr-ebook/index.html' },
        { source: '/fr/ebook/area', destination: '/fr-ebook/area.html' },
        { source: '/fr/ebook/lire', destination: '/fr-ebook/ler.html' },
        { source: '/fr/ebook/app', destination: '/fr-ebook/app-quiz.html' } /* 14/12: typebot antes da VSL; pra voltar: app.html */,
        // 14/12 (Marcos): Itália, mesmo funil
        { source: '/it/ebook', destination: '/it-ebook/index.html' },
        { source: '/it/ebook/area', destination: '/it-ebook/area.html' },
        { source: '/it/ebook/leggi', destination: '/it-ebook/ler.html' },
        { source: '/it/ebook/app', destination: '/it-ebook/app-quiz.html' } /* 14/12: typebot antes da VSL; pra voltar: app.html */,
        { source: '/lead', destination: '/funil/comecar.html' },
        { source: '/treino', destination: '/funil/treino.html' },
        { source: '/treino-ultra', destination: '/funil/treino-ultra.html' },
      ],
      fallback: [],
    }
  },
};

export default nextConfig;
