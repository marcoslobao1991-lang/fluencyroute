// 16/12/2026 · Gera public/ja-coach.html (速習コース = Fast-Track do JAPÃO: ensina INGLÊS, interface em japonês).
// Mesma base do es-coach (LATAM): visual do coach-src.html, corpo do coach-ja-body.html, bloco de PRONÚNCIA do spanish-app.html.
// Estado no mesmo app_metadata.latam_coach (API /api/es-coach, link assinado pelo webhook fluencyroute-latam, app/lib/coach.ts).
// Rodar: node scripts/gerar-coach-ja.cjs
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(R, 'public', 'spanish-app.html'), 'utf8');
const i = app.indexOf('/* ═══ PRONUNCIATION'), j = app.indexOf('function float32ToWav'), k = app.indexOf('\n', app.indexOf('return new Blob([buf]', j));
if (i < 0 || j < 0 || k < 0) throw new Error('bloco de pronúncia não achado no spanish-app.html');
const PRON = app.slice(i, k + 1);
const src = fs.readFileSync(path.join(__dirname, 'coach-src.html'), 'utf8');
const JA_CSS = '\nhtml,body{font-family:Inter,"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif;line-break:strict;word-break:normal}h1,h2,.op,.btn,.tasks li{font-family:inherit}h1{line-height:1.35}h2{line-height:1.45}.tip,.soft{line-height:1.7}\n';
const head = src.slice(0, src.indexOf('</style>')).replace('<html lang="en">', '<html lang="ja">').replace('<title>Fluency Fast-Track</title>', '<title>速習コース · Fluency Route</title>') + JA_CSS;
const body = fs.readFileSync(path.join(__dirname, 'coach-ja-body.html'), 'utf8');
const out = head + body.replace('/*PRON*/', PRON);
fs.writeFileSync(path.join(R, 'public', 'ja-coach.html'), out);
[...out.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m) => new Function(m[1]));
console.log('ok', Math.round(out.length / 1024) + ' KB, sintaxe ok');
