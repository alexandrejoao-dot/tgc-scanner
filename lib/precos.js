import { obterCartasPokemon } from './pokemontcg.js';
import { obterCartasMagic } from './scryfall.js';
import { lerTudo } from './supabase.js';
import { chaveCarta, hoje, resumir } from './portefolio.js';

const FONTES = { magic: obterCartasMagic, pokemon: obterCartasPokemon };
const ESCRITAS_EM_PARALELO = 10;

function verificar({ error }) {
  if (error) throw new Error(error.message);
}

export const precoDaCarta = (carta, foil) => (foil ? carta.preco_foil_eur : carta.preco_eur);

export async function registarPrecos(supabase, linhas) {
  if (!linhas.length) return;
  verificar(await supabase.from('precos_historico').upsert(linhas));
}

// Atualiza os preços de mercado de todo o inventário, guarda-os no histórico
// e tira a fotografia diária do portefólio. Uma fonte em baixo não impede a
// outra; as cartas sem preço novo mantêm o último valor conhecido.
export async function atualizarPrecos(supabase) {
  const itens = await lerTudo(() => supabase.from('exemplares').select('*').order('id'));
  const chaves = new Map();
  for (const i of itens) {
    if (i.provider_id && FONTES[i.jogo]) {
      chaves.set(chaveCarta(i), { jogo: i.jogo, provider_id: i.provider_id, foil: i.foil });
    }
  }

  const falhas = [];
  const cartas = new Map();
  await Promise.all(
    Object.entries(FONTES).map(async ([jogo, obter]) => {
      const ids = [...new Set([...chaves.values()].filter((c) => c.jogo === jogo).map((c) => c.provider_id))];
      if (!ids.length) return;
      try {
        const lote = await obter(ids);
        for (const carta of lote.cartas) cartas.set(`${jogo}|${carta.id}`, carta);
        if (lote.falhou) falhas.push(jogo);
      } catch (err) {
        console.error(`Falha ao atualizar preços de ${jogo}:`, err);
        falhas.push(jogo);
      }
    })
  );

  const novos = [];
  for (const c of chaves.values()) {
    const carta = cartas.get(`${c.jogo}|${c.provider_id}`);
    const preco = carta ? precoDaCarta(carta, c.foil) : null;
    if (preco != null) novos.push({ ...c, preco, estimado: !c.foil && carta.preco_estimado });
  }

  const agora = new Date().toISOString();
  for (let i = 0; i < novos.length; i += ESCRITAS_EM_PARALELO) {
    await Promise.all(
      novos.slice(i, i + ESCRITAS_EM_PARALELO).map(async (n) =>
        verificar(
          await supabase
            .from('exemplares')
            .update({ preco_mercado_eur: n.preco, preco_estimado: n.estimado, preco_mercado_em: agora })
            .match({ jogo: n.jogo, provider_id: n.provider_id, foil: n.foil })
        )
      )
    );
  }
  await registarPrecos(
    supabase,
    novos.map((n) => ({ jogo: n.jogo, provider_id: n.provider_id, foil: n.foil, dia: hoje(), preco_eur: n.preco }))
  );

  // Se nenhuma fonte respondeu, é melhor uma falha no gráfico do que repetir
  // o valor de ontem como se fosse de hoje.
  if (novos.length || !chaves.size) {
    const atuais = await lerTudo(() => supabase.from('exemplares').select('*').order('id'));
    verificar(
      await supabase.from('portefolio_historico').upsert(
        resumir(atuais).categorias.map((c) => ({
          dia: hoje(), categoria: c.categoria, valor_eur: c.valor, cartas: c.cartas,
        }))
      )
    );
  }
  return { cartas: chaves.size, atualizadas: novos.length, falhas };
}
