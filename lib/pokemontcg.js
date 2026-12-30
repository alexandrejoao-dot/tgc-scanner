import { obterTaxaUsdParaEurSegura } from './cambio.js';

const BASE = 'https://api.pokemontcg.io/v2';

function cabecalhos() {
  const headers = { Accept: 'application/json' };
  if (process.env.POKEMONTCG_API_KEY) headers['X-Api-Key'] = process.env.POKEMONTCG_API_KEY;
  return headers;
}

// A pokemontcg.io sem chave de API é instável (erros 500/502 intermitentes,
// mesmo em pedidos válidos) — tenta outra vez antes de desistir.
// Cada tentativa tem um limite de tempo, para um pedido pendurado não gastar
// o tempo das seguintes.
const LIMITE_TENTATIVA_MS = 8000;

async function fetchComRetentativas(url, tentativas = 6) {
  let ultimoErro;
  for (let i = 0; i < tentativas; i++) {
    try {
      const resp = await fetch(url, {
        headers: cabecalhos(),
        signal: AbortSignal.timeout(LIMITE_TENTATIVA_MS),
      });
      if (resp.ok || resp.status < 500) return resp; // sucesso, ou erro do cliente (não vale a pena repetir)
      ultimoErro = new Error(`pokemontcg.io respondeu ${resp.status}`);
    } catch (err) {
      ultimoErro = err; // falha de rede ou limite de tempo — também vale a pena repetir
    }
    if (i < tentativas - 1) await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  throw ultimoErro;
}

// A Cardmarket usa 0 para "sem dados" — não é um preço.
const positivo = (v) => (v > 0 ? v : null);

// Normaliza uma carta da pokemontcg.io para a forma comum usada pelo frontend,
// independentemente do jogo de origem.
function normalizar(carta, taxaUsdParaEur) {
  const cm = carta.cardmarket?.prices;
  const trend = positivo(cm?.trendPrice);
  const avg7 = positivo(cm?.avg7);
  const variacao_pct = trend != null && avg7 ? ((trend - avg7) / avg7) * 100 : null;
  const preco_usd = carta.tcgplayer?.prices
    ? Object.values(carta.tcgplayer.prices)[0]?.market ?? null
    : null;

  let preco_eur = trend ?? positivo(cm?.averageSellPrice);
  let preco_estimado = false;
  // Sem preço da Cardmarket (sets demasiado recentes para já estarem
  // sincronizados) — na falta de melhor, converte o preço em USD do
  // TCGplayer usando a taxa de câmbio do dia, e assinala como estimativa.
  if (preco_eur == null && preco_usd != null && taxaUsdParaEur) {
    preco_eur = Number((preco_usd * taxaUsdParaEur).toFixed(2));
    preco_estimado = true;
  }

  return {
    jogo: 'pokemon',
    id: carta.id,
    nome: carta.name,
    set_nome: carta.set?.name ?? '',
    numero: carta.number ?? '',
    raridade: carta.rarity ?? '',
    ano: carta.set?.releaseDate ? Number(carta.set.releaseDate.slice(0, 4)) : null,
    commander: null, // conceito exclusivo de Magic
    imagem: carta.images?.large || carta.images?.small || '',
    imagem_pequena: carta.images?.small || carta.images?.large || '',
    preco_eur,
    preco_estimado, // true quando preco_eur vem de uma conversão USD->EUR, não da Cardmarket
    preco_foil_eur: positivo(cm?.reverseHoloTrend), // em Pokémon, "foil" = reverse holo
    preco_baixo_eur: cm?.lowPrice ?? null,
    preco_alto_eur: null,
    preco_usd,
    variacao_pct,
    // Médias de preço da Cardmarket em três janelas — é o único histórico que
    // esta fonte expõe (não há série diária nem dados a 3 meses).
    historico: (cm?.avg1 != null || cm?.avg7 != null || cm?.avg30 != null)
      ? { d1: cm?.avg1 ?? null, d7: cm?.avg7 ?? null, d30: cm?.avg30 ?? null }
      : null,
  };
}

export async function pesquisarPokemon(query, setId) {
  let q = `name:"${query}*"`;
  if (setId) q += ` set.id:${setId}`;
  const url = `${BASE}/cards?q=${encodeURIComponent(q)}&pageSize=20&orderBy=-set.releaseDate`;
  const [resp, taxaUsdParaEur] = await Promise.all([fetchComRetentativas(url), obterTaxaUsdParaEurSegura()]);
  if (!resp.ok) throw new Error(`pokemontcg.io respondeu ${resp.status}`);
  const dados = await resp.json();
  return (dados.data || []).map((c) => normalizar(c, taxaUsdParaEur));
}

export async function obterCartaPokemon(id) {
  const [resp, taxaUsdParaEur] = await Promise.all([
    fetchComRetentativas(`${BASE}/cards/${encodeURIComponent(id)}`),
    obterTaxaUsdParaEurSegura(),
  ]);
  if (!resp.ok) throw new Error(`pokemontcg.io respondeu ${resp.status}`);
  const dados = await resp.json();
  return normalizar(dados.data, taxaUsdParaEur);
}

// Várias cartas de uma vez, para a atualização diária de preços. A fonte falha
// muito: insiste mais do que numa pesquisa e um lote perdido não perde os outros.
export async function obterCartasPokemon(ids) {
  const POR_PEDIDO = 25;
  const TENTATIVAS = 8;
  let falhou = false;
  const taxaUsdParaEur = await obterTaxaUsdParaEurSegura();
  const cartas = [];
  for (let i = 0; i < ids.length; i += POR_PEDIDO) {
    const q = ids.slice(i, i + POR_PEDIDO).map((id) => `id:"${id}"`).join(' OR ');
    try {
      const url = `${BASE}/cards?q=${encodeURIComponent(q)}&pageSize=${POR_PEDIDO}`;
      const resp = await fetchComRetentativas(url, TENTATIVAS);
      if (!resp.ok) throw new Error(`pokemontcg.io respondeu ${resp.status}`);
      const dados = await resp.json();
      cartas.push(...(dados.data || []).map((c) => normalizar(c, taxaUsdParaEur)));
    } catch (err) {
      console.error('Lote de preços Pokémon falhou:', err);
      falhou = true;
    }
  }
  return { cartas, falhou };
}

// Lista de expansões, para o filtro de pesquisa — muda raramente, por isso
// fica em cache na instância da função enquanto ela estiver "quente".
let cacheSetsPokemon = null;
export async function listarSetsPokemon() {
  if (cacheSetsPokemon) return cacheSetsPokemon;
  const resp = await fetchComRetentativas(`${BASE}/sets?orderBy=-releaseDate`);
  if (!resp.ok) throw new Error(`pokemontcg.io respondeu ${resp.status}`);
  const dados = await resp.json();
  cacheSetsPokemon = (dados.data || []).map((s) => ({
    id: s.id,
    nome: s.name,
    ano: s.releaseDate ? Number(s.releaseDate.slice(0, 4)) : null,
  }));
  return cacheSetsPokemon;
}
