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
