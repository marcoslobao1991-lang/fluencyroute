// 13/12/2026: a Kiwify converte o checkout de quem compra fora do Brasil. Nesses pedidos `charge_amount` vem na moeda
// do comprador (USD 50, EUR 59,04, GBP 40...) e era gravado e mandado pra Meta como se fosse R$ 50.
// O preço da oferta em real vem no mesmo aviso, em `product_base_price` + `product_base_price_currency: 'BRL'`.
// Compra em real continua igual: `charge_amount` (com o juro do parcelamento).
const centavos = (v: any): number => Math.round(Number(v) || 0)

export function valorKiwifyEmReais(body: any): { cents: number; moedaCobrada: string; convertido: boolean } {
  const c = body?.Commissions || {}
  const moeda = String(c.currency || 'BRL').toUpperCase()
  const base = centavos(c.product_base_price)
  const baseEmReal = String(c.product_base_price_currency || '').toUpperCase() === 'BRL'
  if (moeda !== 'BRL' && baseEmReal && base > 0) return { cents: base, moedaCobrada: moeda, convertido: true }
  return { cents: centavos(c.charge_amount ?? body?.Product?.price ?? 0), moedaCobrada: moeda, convertido: false }
}

// 19/12/2026: o que FICA pro produtor (Commissions.my_commission, em centavos de real, já sem juros do parcelamento e sem
// taxa da Kiwify). Só pro painel: grava em funnel_events.liquido do pedido. Nunca derruba o webhook.
export function liquidoKiwifyEmReais(body: any): number | null {
  const c = body?.Commissions || {}
  const v = Number(c.my_commission ?? c.settlement_amount)
  return Number.isFinite(v) && v > 0 ? Math.round(v) / 100 : null
}

export async function gravarLiquidoKiwify(body: any, orderId: string, supaUrl: string, key: string): Promise<void> {
  try {
    const liquido = liquidoKiwifyEmReais(body)
    if (liquido == null || !orderId) return
    await fetch(`${supaUrl}/rest/v1/funnel_events?event=eq.purchase&detail=eq.${encodeURIComponent('kiwify:' + orderId)}`, {
      method: 'PATCH',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ liquido, liquido_moeda: 'BRL' }),
    })
  } catch (e: any) { console.error('[Kiwify] liquido painel', e?.message) }
}
