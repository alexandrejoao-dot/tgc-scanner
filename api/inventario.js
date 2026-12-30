import { exigirSessao } from '../lib/auth.js';
import { getSupabase, lerTudo } from '../lib/supabase.js';
import { avaliar, comVariacao, hoje, validarExemplar } from '../lib/portefolio.js';
import { avaliarAlertas, lerPrecosRecentes } from '../lib/alertas.js';
import { precoDaCarta, registarPrecos } from '../lib/precos.js';
import { obterCartaPokemon } from '../lib/pokemontcg.js';
import { obterCartaMagic } from '../lib/scryfall.js';

// Preço atual da carta+acabamento, lido na fonte (não confia no browser).
async function precoAtual({ jogo, provider_id, foil }) {
  try {
    const carta = jogo === 'magic' ? await obterCartaMagic(provider_id) : await obterCartaPokemon(provider_id);
    const preco = precoDaCarta(carta, foil);
    return {
      preco_mercado_eur: preco ?? null,
      preco_estimado: preco != null && !foil && carta.preco_estimado,
      preco_mercado_em: preco != null ? new Date().toISOString() : null,
    };
  } catch (err) {
    console.error('Sem preço ao gravar exemplar:', err);
    return { preco_mercado_eur: null, preco_estimado: false, preco_mercado_em: null };
  }
}

async function guardarNoHistorico(supabase, item) {
  if (item.preco_mercado_eur == null || !item.provider_id) return;
  await registarPrecos(supabase, [
    { jogo: item.jogo, provider_id: item.provider_id, foil: item.foil, dia: hoje(), preco_eur: item.preco_mercado_eur },
  ]);
}

// Mudar o objetivo recomeça o alerta respetivo e volta a avaliar já.
async function rever(supabase, antes, item) {
  const alvo = (i) => (i.preco_alvo_eur === null ? null : Number(i.preco_alvo_eur));
  const tipos = [];
  if (alvo(antes) !== alvo(item)) tipos.push('alvo');
  if (antes.data_revisao !== item.data_revisao) tipos.push('revisao');
  if (!tipos.length) return;
  try {
    const { error } = await supabase
      .from('alertas').update({ ativo: false }).eq('exemplar_id', item.id).eq('ativo', true).in('tipo', tipos);
    if (error) throw new Error(error.message);
    await avaliarAlertas(supabase);
  } catch (err) {
    // A carta já ficou gravada; a avaliação diária trata do resto.
    console.error('Alertas por rever:', err);
  }
}

// GET            -> inventário completo, já avaliado.
// GET ?id=       -> um exemplar + histórico de preços da carta.
// POST           -> adiciona. PATCH -> edita. DELETE -> remove.
export default async function handler(req, res) {
  if (!exigirSessao(req, res)) return;
  const supabase = getSupabase();

  try {
    if (req.method === 'GET') {
      const id = req.query?.id;
      if (!id) {
        const [itens, precos] = await Promise.all([
          lerTudo(() =>
            supabase.from('exemplares').select('*').order('criado_em', { ascending: false }).order('id')
          ),
          lerPrecosRecentes(supabase),
        ]);
        res.status(200).json({ itens: comVariacao(itens.map(avaliar), precos) });
        return;
      }
      const { data: item, error } = await supabase.from('exemplares').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!item) {
        res.status(404).json({ erro: 'Carta não encontrada.' });
        return;
      }
      const historico = item.provider_id
        ? await lerTudo(() =>
            supabase
              .from('precos_historico')
              .select('*')
              .match({ jogo: item.jogo, provider_id: item.provider_id, foil: item.foil })
              .order('dia')
          )
        : [];
      res.status(200).json({ item: comVariacao([avaliar(item)], historico)[0], historico });
      return;
    }

    if (req.method === 'POST') {
      const { dados, erro } = validarExemplar(req.body);
      if (erro) {
        res.status(400).json({ erro });
        return;
      }
      if (dados.avaliacao_manual_eur != null) dados.avaliacao_manual_em = new Date().toISOString();
      const preco = await precoAtual({ ...dados, foil: !!dados.foil });
      const { data: item, error } = await supabase
        .from('exemplares')
        .insert({
          ...dados,
          ...preco,
          valor_inicial_eur: dados.avaliacao_manual_eur ?? preco.preco_mercado_eur,
          valor_inicial_em: hoje(),
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      await guardarNoHistorico(supabase, item);
      res.status(201).json({ item: avaliar(item) });
      return;
    }

    if (req.method === 'PATCH') {
      const { id, ...campos } = req.body || {};
      const { dados, erro } = validarExemplar(campos, { parcial: true });
      if (!id || erro || !Object.keys(dados).length) {
        res.status(400).json({ erro: erro || 'Pedido inválido.' });
        return;
      }
      const { data: antes, error: erroLer } = await supabase.from('exemplares').select('*').eq('id', id).maybeSingle();
      if (erroLer) throw new Error(erroLer.message);
      if (!antes) {
        res.status(404).json({ erro: 'Carta não encontrada.' });
        return;
      }
      const agora = new Date().toISOString();
      if (dados.avaliacao_manual_eur !== undefined) {
        const anterior = antes.avaliacao_manual_eur === null ? null : Number(antes.avaliacao_manual_eur);
        if (dados.avaliacao_manual_eur !== anterior) {
          dados.avaliacao_manual_em = dados.avaliacao_manual_eur === null ? null : agora;
        }
      }
      // Normal e foil têm preços diferentes: trocar de acabamento troca o preço.
      const mudouFoil = dados.foil !== undefined && dados.foil !== antes.foil;
      if (mudouFoil && antes.provider_id) Object.assign(dados, await precoAtual({ ...antes, foil: dados.foil }));

      const { data: item, error } = await supabase
        .from('exemplares')
        .update({ ...dados, atualizado_em: agora })
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      if (mudouFoil) await guardarNoHistorico(supabase, item);
      await rever(supabase, antes, item);
      res.status(200).json({ item: avaliar(item) });
      return;
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      if (!id) {
        res.status(400).json({ erro: 'Pedido inválido.' });
        return;
      }
      const { error } = await supabase.from('exemplares').delete().eq('id', id);
      if (error) throw new Error(error.message);
      res.status(200).json({ removido: true });
      return;
    }

    res.status(405).json({ erro: 'Método não permitido' });
  } catch (err) {
    console.error('Erro no inventário:', err);
    res.status(500).json({ erro: 'Não foi possível aceder ao inventário agora.' });
  }
}
