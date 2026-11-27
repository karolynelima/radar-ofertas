#!/usr/bin/env node
// Testa se cada fonte responde a partir da máquina atual (útil para ver o que o GitHub Actions consegue acessar).
// Uso: node scripts/diagnostico.mjs
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const FONTES = [
  ['Zoom (produto)', 'https://www.zoom.com.br/fritadeira/fritadeira-eletrica-sem-oleo-mondial-afn-40-fb-capacidade-4l', /"@type":"Product"/],
  ['Pelando (busca)', 'https://www.pelando.com.br/busca/air%20fryer', /SearchFeedContent/],
  ['Pelando (cupons)', 'https://www.pelando.com.br/cupons-de-descontos/amazon', /data-copy-code=/],
  ['Promobit (cupons)', 'https://www.promobit.com.br/cupons/loja/amazon/', /serverCoupons/],
  ['Amazon (produto)', 'https://www.amazon.com.br/dp/B0BDJ5Q5Z7', /a-offscreen|"price"/],
  ['Mercado Livre (lista)', 'https://lista.mercadolivre.com.br/air-fryer-mondial', /andes-money-amount|"price"/],
];
for (const [nome, url, sinal] of FONTES) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Accept: 'text/html' }, redirect: 'follow' });
    const h = await r.text();
    console.log(`${r.ok && sinal.test(h) ? '✅' : '❌'} ${nome}: HTTP ${r.status}, ${h.length} bytes, dados ${sinal.test(h) ? 'encontrados' : 'NÃO encontrados'}`);
  } catch (e) {
    console.log(`❌ ${nome}: ${e.message}`);
  }
  await new Promise((res) => setTimeout(res, 1500));
}
