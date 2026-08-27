// Taxa de câmbio USD->EUR, usada só como último recurso quando uma carta
// não tem preço em EUR da Cardmarket mas tem preço em USD (TCGplayer) — ex.:
// sets de Pokémon demasiado recentes para já estarem sincronizados na
// pokemontcg.io. Fonte: Frankfurter (dados do BCE, grátis, sem chave).
const URL = 'https://api.frankfurter.dev/v1/latest?from=USD&to=EUR';
const VALIDADE_MS = 24 * 60 * 60 * 1000; // 24 horas

let cache = null; // { valor, obtidoEm }

export async function obterTaxaUsdParaEur() {
  if (cache && Date.now() - cache.obtidoEm < VALIDADE_MS) return cache.valor;
  const resp = await fetch(URL);
  if (!resp.ok) throw new Error(`frankfurter.app respondeu ${resp.status}`);
  const dados = await resp.json();
  const valor = dados.rates?.EUR;
  if (!valor) throw new Error('Taxa de câmbio USD->EUR indisponível.');
  cache = { valor, obtidoEm: Date.now() };
  return valor;
}

// Nunca deixa uma falha na taxa de câmbio derrubar uma pesquisa — é só um
// extra sobre o preço real, não a fonte principal.
export async function obterTaxaUsdParaEurSegura() {
  try {
    return await obterTaxaUsdParaEur();
  } catch {
    return null;
  }
}
