// Regras da watchlist: quando é que uma carta merece um alerta.
import { avaliar, comVariacao, hoje } from './portefolio.js';
import { lerTudo } from './supabase.js';

const LIMIARES = {
  variacao_pct: 15, // face à atualização anterior
  desvio_pct: 20, // face ao valor inicial
  minimo_eur: 1, // abaixo disto, cêntimos dão % enormes
};
const DIAS_VARIACAO = 7; // quanto recuar nos preços e quanto dura um alerta de variação

export const diasAtras = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export const lerPrecosRecentes = (supabase) =>
  lerTudo(() =>
    supabase.from('precos_historico').select('*').gte('dia', diasAtras(DIAS_VARIACAO))
      .order('dia').order('jogo').order('provider_id').order('foil')
  );

function verificar({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

// Condições que se verificam agora: { tipo: dados }. Espera um exemplar já
// avaliado e com variação.
export function condicoes(item, dia = hoje()) {
  const c = {};
  const atual = item.valor_unitario;
  if (item.preco_alvo_eur != null && atual !== null && atual >= Number(item.preco_alvo_eur)) {
    c.alvo = { alvo: Number(item.preco_alvo_eur), atual };
  }
  if (item.data_revisao && item.data_revisao <= dia) c.revisao = { data: item.data_revisao };

  // Uma avaliação manual não se mexe com o mercado, e a Collection é pessoal.
  if (item.origem_valor !== 'mercado' || item.categoria === 'collection') return c;

  const v = item.variacao;
  if (v?.pct != null && Math.abs(v.pct) >= LIMIARES.variacao_pct && Math.abs(v.eur) >= LIMIARES.minimo_eur) {
    c.variacao = { pct: v.pct, atual, desde: v.desde, dia: item.preco_mercado_em.slice(0, 10) };
  }
  const inicial = Number(item.valor_inicial_eur);
  if (inicial > 0 && Math.abs(atual - inicial) >= LIMIARES.minimo_eur) {
    const pct = ((atual - inicial) / inicial) * 100;
    if (pct <= -LIMIARES.desvio_pct) c.queda = { pct, inicial, atual };
    if (pct >= LIMIARES.desvio_pct && item.categoria === 'sell') c.categoria = { pct, inicial, atual };
  }
  return c;
}

// Compara as condições com os alertas ativos: o que criar e o que encerrar.
export function planear(itens, ativos, dia = hoje(), limiteVariacao = diasAtras(DIAS_VARIACAO)) {
  const existentes = new Map(ativos.map((a) => [`${a.exemplar_id}|${a.tipo}`, a]));
  const criar = [];
  const manter = new Set();
  for (const item of itens) {
    const c = condicoes(item, dia);
    for (const [tipo, dados] of Object.entries(c)) {
      const a = existentes.get(`${item.id}|${tipo}`);
      // Uma variação é um acontecimento de um dia: noutro dia, é outro alerta.
      if (a && (tipo !== 'variacao' || a.dados.dia === dados.dia)) manter.add(a.id);
      else criar.push({ exemplar_id: item.id, tipo, dados });
    }
    const v = existentes.get(`${item.id}|variacao`);
    if (v && !c.variacao && v.dados.dia > limiteVariacao) manter.add(v.id);
  }
  return { criar, encerrar: ativos.filter((a) => !manter.has(a.id)).map((a) => a.id) };
}

export async function avaliarAlertas(supabase) {
  const [itens, precos, ativos] = await Promise.all([
    lerTudo(() => supabase.from('exemplares').select('*').order('id')),
    lerPrecosRecentes(supabase),
    lerTudo(() => supabase.from('alertas').select('*').eq('ativo', true).order('id')),
  ]);
  const { criar, encerrar } = planear(comVariacao(itens.map(avaliar), precos), ativos);
  for (let i = 0; i < encerrar.length; i += 100) {
    verificar(await supabase.from('alertas').update({ ativo: false }).in('id', encerrar.slice(i, i + 100)));
  }
  if (criar.length) {
    const { error } = await supabase.from('alertas').insert(criar);
    // 23505: outra avaliação ao mesmo tempo já os criou.
    if (error && error.code !== '23505') throw new Error(error.message);
  }
  return criar.length;
}

const euros = (v) => `${Number(v).toFixed(2).replace('.', ',')} €`;
const percentagem = (v) => `${Math.abs(v).toFixed(0)}%`;
const data = (iso) => iso.split('-').reverse().join('/');

export function textoAlerta({ tipo, dados: d }) {
  return {
    alvo: () => `Atingiu o preço-alvo: ${euros(d.atual)} (alvo ${euros(d.alvo)})`,
    revisao: () => `Data de revisão: ${data(d.data)}`,
    variacao: () => `${d.pct > 0 ? 'Subiu' : 'Desceu'} ${percentagem(d.pct)} desde ${data(d.desde)}, para ${euros(d.atual)}`,
    queda: () => `Desvalorizou ${percentagem(d.pct)} face ao valor inicial: ${euros(d.inicial)} → ${euros(d.atual)}`,
    categoria: () => `Está em Sell mas valorizou ${percentagem(d.pct)}: ${euros(d.inicial)} → ${euros(d.atual)}. Vale a pena rever a categoria?`,
  }[tipo]();
}

// Alertas por ver, com a carta a que pertencem.
export async function lerAlertas(supabase, { porNotificar = false } = {}) {
  const linhas = await lerTudo(() => {
    let q = supabase.from('alertas').select('*, exemplares(nome, set_nome, foil, jogo, imagem, categoria)')
      .eq('ativo', true).is('dispensado_em', null);
    if (porNotificar) q = q.is('notificado_em', null);
    return q.order('criado_em', { ascending: false }).order('id');
  });
  return linhas.map(({ exemplares: carta, ...a }) => ({
    id: a.id, exemplar_id: a.exemplar_id, tipo: a.tipo, criado_em: a.criado_em, texto: textoAlerta(a), carta,
  }));
}
