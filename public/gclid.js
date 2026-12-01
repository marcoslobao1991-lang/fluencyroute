/* gclid.js (01/12/2026, teste de YouTube Ads): páginas ESTÁTICAS (/friends, /es/friends, /friends-m, bio, quiz) não passam
   pelo PageViewTracker do Next. Este arquivo (carregado no <head>, antes do script da página):
   1) guarda gclid/gbraid/wbraid da URL por 90 dias (cookie _fr_* no domínio inteiro, o mesmo do PageViewTracker);
   2) expõe window.__frGoogleIds(): a beacon() de cada página chama isso e acrescenta os ids em todo POST pra
      /api/checkout-session → a costura grava o clique do Google e a venda (Kiwify ou Hotmart) volta pro Google Ads
      na importação offline (/api/google-conversions). Sem clique do Google, devolve {} e nada muda. */
(function () {
  var K = ['gclid', 'gbraid', 'wbraid'];
  var dom = /fluencyroute\.com\.br$/.test(location.hostname) ? '; domain=.fluencyroute.com.br' : '';
  try {
    var q = new URLSearchParams(location.search);
    K.forEach(function (k) {
      var v = q.get(k);
      if (v) document.cookie = '_fr_' + k + '=' + encodeURIComponent(v) + '; path=/' + dom + '; max-age=' + 60 * 60 * 24 * 90 + '; SameSite=Lax';
    });
  } catch (e) {}
  window.__frGoogleIds = function () {
    var o = {};
    try {
      var q = new URLSearchParams(location.search);
      K.forEach(function (k) {
        var m = document.cookie.match(new RegExp('(?:^|; )_fr_' + k + '=([^;]*)'));
        var v = q.get(k) || (m ? decodeURIComponent(m[1]) : '');
        if (v) o[k] = v;
      });
    } catch (e) {}
    return o;
  };
})();
