'use client'
import { useEffect } from 'react'

// 01/12/2026 (Marcos: "não é só a gente fazer igual no Brasil?"): marcação de COMPRA do Google Ads pras vendas da HOTMART
// (LATAM e Trick), igual à do Brasil (app/obrigado/PurchaseTrigger). Vai na 1ª página que o comprador vê depois de pagar
// (/es/vitalicio e /spanish/vitalicio). Como roda no navegador, o Google reconhece sozinho o clique (gclid, e gbraid/wbraid
// de iPhone, que o arquivo diário não levava). Dispara 1 vez por compra (guarda no aparelho) pra recarregar não contar em dobro.
// O arquivo diário (/google-vendas-latam.csv e -trick.csv) continua existindo só como conferência, FORA da meta das campanhas.
declare global { interface Window { gtag?: (...a: unknown[]) => void } }

export default function GoogleCompra({ sendTo, value, currency = 'USD' }: { sendTo: string; value: number; currency?: string }) {
  useEffect(() => {
    let parou = false
    const q = new URLSearchParams(window.location.search)
    const pedido = q.get('transaction') || q.get('transaction_id') || q.get('order_id') || q.get('hottok') || ''
    // sem número do pedido na URL: trava por 12 h (ninguém compra o mesmo produto 2 vezes nesse intervalo)
    const chave = 'gcompra:' + sendTo + ':' + (pedido || 'sem')
    try {
      const antes = Number(localStorage.getItem(chave) || 0)
      if (antes && (pedido || Date.now() - antes < 12 * 3600 * 1000)) return
    } catch {}
    const dispara = () => {
      if (parou || typeof window.gtag !== 'function') return false
      parou = true
      window.gtag('event', 'conversion', { send_to: sendTo, value, currency, ...(pedido ? { transaction_id: pedido } : {}) })
      try { localStorage.setItem(chave, String(Date.now())) } catch {}
      return true
    }
    if (dispara()) return
    const t0 = Date.now()
    const iv = setInterval(() => { if (dispara() || Date.now() - t0 > 20000) clearInterval(iv) }, 200)
    return () => clearInterval(iv)
  }, [sendTo, value, currency])
  return null
}
