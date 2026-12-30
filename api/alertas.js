import { exigirSessao } from '../lib/auth.js';
import { getSupabase, lerTudo } from '../lib/supabase.js';
import { avaliar } from '../lib/portefolio.js';
import { avaliarAlertas, lerAlertas } from '../lib/alertas.js';
import { chavePublica } from '../lib/push.js';

const OBJETIVO_PCT = 50;
const MESES_REVISAO = 6;

const baseDe = (i) => (i.valor_inicial_eur != null ? Number(i.valor_inicial_eur) : i.valor_unitario);
const semObjetivo = (i) =>
  i.categoria === 'watch' && i.preco_alvo_eur == null && !i.data_revisao && baseDe(i) > 0;

const lerExemplares = async (supabase) =>
  (await lerTudo(() => supabase.from('exemplares').select('*').order('id'))).map(avaliar);

// GET    -> alertas por ver e cartas acompanhadas.
// PATCH  -> { id } dispensa um alerta.
// POST   -> dá o objetivo habitual às cartas Watch que ainda não têm nenhum.
export default async function handler(req, res) {
  if (!exigirSessao(req, res)) return;
  try {
    const supabase = getSupabase();
    if (req.method === 'GET') {
      const [alertas, itens] = await Promise.all([lerAlertas(supabase), lerExemplares(supabase)]);
      res.status(200).json({
        alertas,
        acompanhadas: itens.filter((i) => i.preco_alvo_eur != null || i.data_revisao),
        sem_objetivo: itens.filter(semObjetivo).length,
        chave_push: chavePublica(),
      });
      return;
    }
    if (req.method === 'PATCH') {
      if (!req.body?.id) {
        res.status(400).json({ erro: 'Pedido inválido.' });
        return;
      }
      const { error } = await supabase
        .from('alertas').update({ dispensado_em: new Date().toISOString() }).eq('id', req.body.id);
      if (error) throw new Error(error.message);
      res.status(200).json({ dispensado: true });
      return;
    }
    if (req.method === 'POST') {
      const data = new Date();
      data.setUTCMonth(data.getUTCMonth() + MESES_REVISAO);
      const alvos = (await lerExemplares(supabase)).filter(semObjetivo);
      await Promise.all(
        alvos.map(async (i) => {
          const { error } = await supabase.from('exemplares').update({
            preco_alvo_eur: Math.round(baseDe(i) * (100 + OBJETIVO_PCT)) / 100,
            data_revisao: data.toISOString().slice(0, 10),
            atualizado_em: new Date().toISOString(),
          }).eq('id', i.id);
          if (error) throw new Error(error.message);
        })
      );
      await avaliarAlertas(supabase);
      res.status(200).json({ cartas: alvos.length });
      return;
    }
    res.status(405).json({ erro: 'Método não permitido' });
  } catch (err) {
    console.error('Erro nos alertas:', err);
    res.status(500).json({ erro: 'Não foi possível aceder aos alertas agora.' });
  }
}
