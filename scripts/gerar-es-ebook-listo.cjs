// 23/12/2026 (Marcos): obrigado do ebook LATAM = VSL com o aviso "em 5 minutos o ebook chega no seu e-mail", gêmea da /ebook/pronto do Brasil.
// public/es-ebook/listo.html ← public/es-friends.html · rota /es/ebook/listo · rodar de novo depois de mexer na /es/friends
const fs = require('fs'), path = require('path'), P = path.join(__dirname, '..', 'public') + '/';
let s = fs.readFileSync(P + 'es-friends.html', 'utf8');
const T = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) throw Error(`esperava ${n}, achei ${k}: ${a.slice(0, 80)}`); s = s.split(a).join(b); };
T("(new URLSearchParams(location.search).get('modo')||'quiz')", "(new URLSearchParams(location.search).get('modo')||'auto')", 2);
T("var VTAG=(qp().get('af')?'af_':'')+'vsl_'+VSLV+", "var VTAG=(qp().get('af')?'af_':'')+'vsl_'+VSLV+'_ebook'+");
T("if(hl)hl.style.display='none';", "if(hl){hl.style.margin='0';hl.style.maxWidth='none';hl.style.padding='14px 18px 12px';hl.style.background='#fff'}");
T('<title>Fluency Route: inglés con Friends</title>', '<title>Fluency Route: inglés con Friends</title><meta name="robots" content="noindex">');
const i = s.indexOf('<p id="fr-hl"'), f = s.indexOf('</p>', i) + 4; if (i < 0 || f < 4) throw Error('fr-hl');
s = s.slice(0, i) + `<p id="fr-hl" style="max-width:420px;margin:0 auto 12px;text-align:center;font-family:Inter,-apple-system,sans-serif;font-size:15px;line-height:1.4;font-weight:500;color:#555"><strong id="fr-hl-a" style="display:block;font-weight:900;color:#111;letter-spacing:.02em;font-size:clamp(17px,5vw,21px)">¡LISTO!</strong><span style="display:block;margin-top:4px;font-size:clamp(13px,3.8vw,16px)">En 5 minutos tu ebook llega a tu correo. Mientras tanto, <span style="color:#111;font-weight:800;background:linear-gradient(transparent 62%,#bff9ff 62%)">mira esta clase</span>:</span></p><script>(function(){try{var n=(new URLSearchParams(location.search).get('n')||'').trim().split(/\\s+/)[0].slice(0,20);if(n)document.getElementById('fr-hl-a').textContent='¡LISTO, '+n.toUpperCase()+'!'}catch(e){}})();</script>` + s.slice(f);
fs.writeFileSync(P + 'es-ebook/listo.html', s); console.log('ok', s.length);
