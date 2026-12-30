import { exigirSessao } from '../lib/auth.js';
import { getSupabase, lerTudo } from '../lib/supabase.js';
import { hoje, movimentos, resumir } from '../lib/portefolio.js';

const JANELAS = [30, 90, 365];

// GET ?dias=30|90|365 -> dashboard: totais, evolução e cartas em movimento.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ erro: 'Método não permitido' });
    return;
  }
  if (!exigirSessao(req, res)) return;

  const dias = JANELAS.includes(Number(req.query?.dias)) ? Number(req.query.dias) : 30;
  const desde = new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);
  const supabase = getSupabase();

  try {
    const [itens, fotografias, referencias] = await Promise.all([
      lerTudo(() => supabase.from('exemplares').select('*').order('id')),
      lerTudo(() =>
        supabase
          .from('portefolio_historico')
          .select('dia, categoria, valor_eur')
          .gte('dia', desde)
          .neq('categoria', 'collection')
          .order('dia')
          .order('categoria')
      ),
      lerTudo(() =>
        supabase.rpc('precos_referencia', { desde }).order('jogo').order('provider_id').order('foil')
      ),
    ]);

    const resumo = resumir(itens);
    const porDia = new Map();
    for (const f of fotografias) porDia.set(f.dia, (porDia.get(f.dia) || 0) + Number(f.valor_eur));
    // O ponto de hoje é sempre o valor atual, mesmo que o inventário tenha
    // mudado depois da fotografia diária.
    if (itens.length) porDia.set(hoje(), resumo.valor);

    const datas = itens.map((i) => i.preco_mercado_em).filter(Boolean).sort();
    res.status(200).json({
      dias,
      resumo,
      evolucao: [...porDia].map(([dia, valor]) => ({ dia, valor: Math.round(valor * 100) / 100 })),
      movimentos: movimentos(itens, referencias),
      precos_em: datas.at(-1) ?? null,
    });
  } catch (err) {
    console.error('Erro no portefólio:', err);
    res.status(500).json({ erro: 'Não foi possível carregar o portefólio agora.' });
  }
}
