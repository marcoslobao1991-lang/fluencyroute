// /api/vigia-acesso — cron de hora em hora (vercel.json). 19/12/2026.
// Comprador da HOTMART (América Latina, Itália, França, Japão, Turquia) que pagou e NUNCA entrou no app recebe, na língua
// dele: senha nova TESTADA + botão. Régua: 3 h, 1 dia e 3 dias depois da compra (máx. 3), para sozinho quando ele entra.
// O Brasil (Kiwify) já tem a régua dele no /api/acesso-nudge. Em 19/12 eram 21 compradores Hotmart parados sem entrar.
// Teste: ?key=CRON_SECRET&dry=1 (só conta).
import { NextResponse } from "next/server";
import { sql, sb, SUPA, senhaTestada, type Lang } from "../../lib/suporte-agente";

export const runtime = "nodejs";
export const maxDuration = 300;

const TX: Record<string, { assunto: string; corpo: (n: string) => string; email: string; senha: string; botao: string; nota: string; fim: string }> = {
  es: { assunto: "Aquí está tu acceso a la app", corpo: (n) => `¡Hola${n ? ", " + n : ""}! Vi que todavía no entraste a la app, así que te dejé todo listo. Toca el botón desde tu celular y entras directo.`, email: "Correo", senha: "Contraseña", botao: "ENTRAR A LA APP", nota: "La contraseña de Hotmart no sirve en la app: usa esta. Empieza por la primera escena de Friends.", fim: "Si tienes cualquier problema, solo responde este correo.<br>Un abrazo,<br>Soporte Fluency Route" },
  it: { assunto: "Ecco il tuo accesso all'app", corpo: (n) => `Ciao${n ? " " + n : ""}! Ho visto che non sei ancora entrato nell'app, quindi ti ho preparato tutto. Tocca il pulsante dal telefono ed entri subito.`, email: "Email", senha: "Password", botao: "ENTRA NELL'APP", nota: "La password di Hotmart non funziona nell'app: usa questa. Inizia dalla prima scena di Friends.", fim: "Per qualsiasi problema, rispondi pure a questa email.<br>Un abbraccio,<br>Assistenza Fluency Route" },
  fr: { assunto: "Voici ton accès à l'app", corpo: (n) => `Bonjour${n ? " " + n : ""} ! J'ai vu que tu n'es pas encore entré dans l'app, alors j'ai tout préparé. Touche le bouton depuis ton téléphone et tu entres directement.`, email: "E-mail", senha: "Mot de passe", botao: "ENTRER DANS L'APP", nota: "Le mot de passe Hotmart ne marche pas dans l'app : utilise celui-ci. Commence par la première scène de Friends.", fim: "Au moindre souci, réponds simplement à cet e-mail.<br>À bientôt,<br>Support Fluency Route" },
  ko: { assunto: "앱 로그인 정보를 다시 보내드려요", corpo: (n) => `안녕하세요${n ? ", " + n + "님" : ""}! 아직 앱에 들어오지 않으신 것 같아 바로 시작할 수 있게 준비해 두었어요. 휴대폰에서 버튼을 눌러 들어오세요.`, email: "이메일", senha: "비밀번호", botao: "앱 열기", nota: "Hotmart 비밀번호는 앱에서 쓸 수 없어요. 이 비밀번호를 사용하세요. 프렌즈 첫 장면부터 시작해 보세요.", fim: "문제가 있으면 이 이메일에 그대로 답장해 주세요.<br>감사합니다.<br>Fluency Route 고객지원" },
  tr: { assunto: "Uygulama erişimin burada", corpo: (n) => `Merhaba${n ? " " + n : ""}! Uygulamaya henüz girmediğini gördüm, her şeyi senin için hazırladım. Telefonundan butona dokun, doğrudan gir.`, email: "E-posta", senha: "Şifre", botao: "UYGULAMAYA GİR", nota: "Hotmart şifresi uygulamada çalışmaz: bunu kullan.", fim: "Bir sorun olursa bu e-postayı yanıtla.<br>Sevgiler,<br>Fluency Route Destek" },
  ja: { assunto: "【Fluency Route】アプリのログイン情報をお送りします", corpo: (n) => `${n ? n + " 様" : "お客様"}<br><br>Fluency Routeをご購入いただき、ありがとうございます。まだアプリにログインされていないようでしたので、すぐにご利用いただけるよう準備いたしました。スマートフォンで下のボタンを押すと、アプリが開きます。`, email: "メールアドレス", senha: "パスワード", botao: "アプリを開く", nota: "※Hotmartのパスワードはアプリでは使えません。こちらのパスワードをお使いください。まずはフレンズの最初のシーンから始めてみてください。", fim: "ご不明な点がございましたら、このメールにそのままご返信ください。<br>今後ともよろしくお願いいたします。<br>Fluency Route サポート" },
};

export async function GET(req: Request) {
  const u = new URL(req.url);
  const k = process.env.CRON_SECRET || "";
  if (!k || (req.headers.get("authorization") !== `Bearer ${k}` && u.searchParams.get("key") !== k)) return NextResponse.json({ error: "auth" }, { status: 401 });
  const dry = u.searchParams.get("dry") === "1";

  const cand = await sql<{ id: string; email: string; lang: Lang; nome: string; n: number; horas: number; desde_ultimo: number | null; meta: Record<string, unknown> }>(`
    select u.id, u.email, u.raw_user_meta_data->>'lang' lang,
      coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','') nome,
      coalesce((u.raw_user_meta_data->>'resgate_n')::int,0) n,
      extract(epoch from now()-min(s.created_at))/3600 horas,
      extract(epoch from now()-(u.raw_user_meta_data->>'resgate_em')::timestamptz)/3600 desde_ultimo,
      u.raw_user_meta_data meta
    from auth.users u join subscriptions s on s.user_id=u.id
    where (u.last_sign_in_at is null or u.last_sign_in_at <= coalesce((u.raw_user_meta_data->>'login_teste_em')::timestamptz, '1970-01-01') + interval '2 minutes') and s.status='active' and s.pagarme_order_id like 'HP%'
      and u.raw_user_meta_data->>'lang' in ('es','it','fr','ja','tr','ar','ko')
    group by u.id having min(s.created_at) < now()-interval '3 hours' and min(s.created_at) > now()-interval '10 days'`);
  // régua: 1º envio após 3 h; 2º se passou 20 h do 1º; 3º se passou 44 h do 2º
  const vez = cand.filter((c) => c.n === 0 || (c.n === 1 && (c.desde_ultimo ?? 99) >= 20) || (c.n === 2 && (c.desde_ultimo ?? 99) >= 44));
  if (dry) return NextResponse.json({ candidatos: cand.length, enviaria: vez.length, por_lingua: vez.reduce((a: Record<string, number>, c) => ((a[c.lang] = (a[c.lang] || 0) + 1), a), {}) });

  let ok = 0, falha = 0;
  for (const c of vez.slice(0, 40)) {
    const t = TX[c.lang] || TX.es;
    const senha = await senhaTestada(c.id, c.email);
    if (!senha) { falha++; continue; }
    const nome = c.lang === "ja" ? c.nome.trim() : (c.nome.trim().split(/\s+/)[0] || "").replace(/^./, (x) => x.toUpperCase());
    const link = `https://ruta-fluency-es.vercel.app/manu?lang=${c.lang}`;
    const html = `<div style="font:16px/1.7 Arial,sans-serif;color:#222;max-width:520px"><p>${t.corpo(nome)}</p>
<p style="text-align:center;margin:24px 0"><a href="${link}" style="background:#12B5AC;color:#fff;text-decoration:none;font-weight:bold;padding:15px 26px;border-radius:10px;display:inline-block">${t.botao}</a></p>
<div style="background:#EFFBFA;border:1px solid #BFEDE9;border-radius:12px;padding:14px 18px"><b>${t.email}:</b> ${c.email}<br><b>${t.senha}:</b> <span style="font-family:monospace;font-size:17px">${senha}</span></div>
<p>${t.nota}</p><p>${t.fim}</p></div>`;
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "Fluency Route <contato@acesso.fluencyroute.com.br>", to: [c.email], reply_to: "contato@acesso.fluencyroute.com.br", subject: t.assunto, html }) });
    if (!r.ok) { falha++; continue; }
    ok++;
    await fetch(`${SUPA}/auth/v1/admin/users/${c.id}`, { method: "PUT", headers: sb(), body: JSON.stringify({ user_metadata: { ...(c.meta || {}), resgate_n: c.n + 1, resgate_em: new Date().toISOString(), login_teste_em: new Date().toISOString() } }) });
    await new Promise((s) => setTimeout(s, 400));
  }
  return NextResponse.json({ ok: true, enviados: ok, falhas: falha, candidatos: cand.length });
}
