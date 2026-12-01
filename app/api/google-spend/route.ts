import { NextRequest, NextResponse } from 'next/server'

// ═══════════════════════════════════════════════════════════════
//  GOOGLE ADS → ad_spend_daily (gasto no /stats, 01/12/2026)
//  Quem chama: o SCRIPT do Google Ads da conta 105-335-5345 (Ferramentas → Ações em massa → Scripts),
//  de hora em hora, com o gasto por anúncio dos últimos dias. Sem API do Google Ads nem token de desenvolvedor.
//  Grava na MESMA tabela do Meta, com conta própria (google-1053355345 / "GOOGLE ADS"), então o painel soma o gasto
//  no funil pelo NOME da campanha (fr_campanha_funil): "FLUENCY LATAM GOOGLE ..." → LATAM, "SPANISH TRICK GOOGLE ..." → spanish,
//  "FLUENCY GOOGLE ..." → inglês BR. ad_id ganha prefixo "g" (nunca colide com id do Meta; chave = date + ad_id).
//  tax_rate = 0: o Google Ads não soma imposto em cima como o Meta (12,15%) — conferir na 1ª fatura.
//  Auth: ?key=CRON_SECRET ou Authorization: Bearer.
// ═══════════════════════════════════════════════════════════════

const SUPA_URL = 'https://petrtewismhpzidcmmwb.supabase.co'
const CONTA = 'google-1053355345'

type Linha = {
  date: string; campaign_id: string; campaign_name: string; ad_group_id?: string; ad_group_name?: string
  ad_id?: string; ad_name?: string; cost: number; impressions?: number; clicks?: number; currency?: string
}

export async function POST(req: NextRequest) {
  // chave PRÓPRIA (GOOGLE_SPEND_KEY) pro script do Google Ads: se vazar, só dá pra gravar gasto, não o resto do sistema
  const chaves = [process.env.GOOGLE_SPEND_KEY, process.env.CRON_SECRET].filter(Boolean) as string[]
  const auth = req.headers.get('authorization')
  const k = req.nextUrl.searchParams.get('key')
  if (!chaves.length || !chaves.some((s) => auth === `Bearer ${s}` || k === s)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  let body: { rows?: Linha[] }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'json' }, { status: 400 }) }
  const rows = Array.isArray(body?.rows) ? body.rows : []
  const ok = rows.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) && r.campaign_id && r.campaign_name)
  if (!ok.length) return NextResponse.json({ ok: true, gravadas: 0 })

  const out = ok.map((r) => {
    const adKey = r.ad_id ? `g${r.ad_id}` : r.ad_group_id ? `gag${r.ad_group_id}` : `gc${r.campaign_id}`
    const cost = Math.round((Number(r.cost) || 0) * 100) / 100
    return {
      date: r.date, ad_id: adKey, adset_id: r.ad_group_id ? `g${r.ad_group_id}` : null, campaign_id: String(r.campaign_id), // SEM prefixo: casa com o id que vai no utm_campaign "NOME|{campaignid}" da visita
      ad_name: r.ad_name || r.ad_group_name || r.campaign_name, adset_name: r.ad_group_name || null, campaign_name: r.campaign_name,
      account_id: CONTA, account_name: 'GOOGLE ADS', spend: cost, spend_orig: cost, currency: r.currency || 'BRL', fx_rate: 1, tax_rate: 0,
      impressions: Number(r.impressions) || 0, clicks: Number(r.clicks) || 0, link_clicks: Number(r.clicks) || 0,
      updated_at: new Date().toISOString(),
    }
  })
  const key = process.env.SUPABASE_SERVICE_KEY!
  const r = await fetch(`${SUPA_URL}/rest/v1/ad_spend_daily?on_conflict=date,ad_id`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(out),
  })
  if (!r.ok) return NextResponse.json({ error: 'upsert', status: r.status, detail: (await r.text()).slice(0, 300) }, { status: 500 })
  return NextResponse.json({ ok: true, gravadas: out.length })
}
