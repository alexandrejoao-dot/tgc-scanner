// Regras de avaliação do portefólio. É o único sítio onde se decide quanto
// vale um exemplar — o frontend só mostra o que vem daqui.
export const CATEGORIAS = ['diamond', 'hold', 'watch', 'sell', 'collection'];
// '' = por confirmar (em ambos).
export const ESTADOS = ['', 'MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'];
export const IDIOMAS = ['', 'EN', 'PT', 'ES', 'FR', 'DE', 'IT', 'JP', 'KO', 'ZH', 'ZHT', 'KLI'];

// O preço de mercado reflete cartas em bom estado. Abaixo de EX não serve de
// referência: sem avaliação manual, o exemplar fica fora dos totais. Um estado
// por confirmar conta ao preço de mercado, e a app assinala-o.
const ESTADOS_COM_PRECO_DE_MERCADO = ['', 'MT', 'NM', 'EX'];

const PRECO_MINIMO_MOVIMENTO = 1; // € — abaixo disto, cêntimos dão % enormes

const numero = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const arredondar = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
export const chaveCarta = (c) => `${c.jogo}|${c.provider_id}|${!!c.foil}`;
export const hoje = () => new Date().toISOString().slice(0, 10);

export function avaliar(item) {
  const manual = numero(item.avaliacao_manual_eur);
  const mercado = numero(item.preco_mercado_eur);
  let valor_unitario = null;
  let origem_valor;
  if (manual !== null) {
    valor_unitario = manual;
    origem_valor = 'manual';
  } else if (!ESTADOS_COM_PRECO_DE_MERCADO.includes(item.estado)) {
    origem_valor = 'por_avaliar';
  } else if (mercado !== null) {
    valor_unitario = mercado;
    origem_valor = 'mercado';
  } else {
    origem_valor = 'sem_preco';
  }
  return {
    ...item,
    valor_unitario,
    valor_total: valor_unitario === null ? null : arredondar(valor_unitario * item.quantidade),
    origem_valor,
  };
}

export function resumir(itens) {
  const avaliados = itens.map(avaliar);
  const somar = (lista) => ({
    cartas: lista.reduce((s, i) => s + i.quantidade, 0),
    valor: arredondar(lista.reduce((s, i) => s + (i.valor_total ?? 0), 0)),
  });
  // A Collection é pessoal: conta cartas, mas não entra no valor financeiro.
  const financeiros = avaliados.filter((i) => i.categoria !== 'collection');
  const categorias = CATEGORIAS.map((categoria) => ({
    categoria,
    ...somar(avaliados.filter((i) => i.categoria === categoria)),
  }));
  const { valor } = somar(financeiros);
  const de = (nome) => categorias.find((c) => c.categoria === nome);
  return {
    valor,
    cartas: somar(avaliados).cartas,
    categorias,
    colecao: de('collection'),
    venda: de('sell'),
    concentracao_diamond: valor ? (de('diamond').valor / valor) * 100 : null,
    jogos: [...new Set(financeiros.map((i) => i.jogo))]
      .map((jogo) => ({ jogo, ...somar(financeiros.filter((i) => i.jogo === jogo)) }))
      .sort((a, b) => b.valor - a.valor),
    por_avaliar: somar(avaliados.filter((i) => i.origem_valor === 'por_avaliar')).cartas,
    sem_preco: somar(avaliados.filter((i) => i.origem_valor === 'sem_preco')).cartas,
  };
}

// Junta a cada exemplar o preço de mercado do dia de atualização anterior.
// Compara dias e não cliques: atualizar duas vezes seguidas não apaga a variação.
export function comVariacao(itens, historico) {
  const porCarta = new Map();
  for (const h of historico) {
    const chave = chaveCarta(h);
    if (!porCarta.has(chave)) porCarta.set(chave, []);
    porCarta.get(chave).push(h);
  }
  return itens.map((i) => {
    const atual = numero(i.preco_mercado_eur);
    const dia = i.preco_mercado_em?.slice(0, 10);
    let anterior = null;
    if (atual !== null && dia) {
      for (const h of porCarta.get(chaveCarta(i)) || []) {
        if (h.dia < dia && (!anterior || h.dia > anterior.dia)) anterior = h;
      }
    }
    const antes = anterior ? Number(anterior.preco_eur) : null;
    return {
      ...i,
      variacao: anterior && {
        desde: anterior.dia,
        eur: arredondar(atual - antes),
        pct: antes ? ((atual - antes) / antes) * 100 : null,
      },
    };
  });
}

// Cartas do portefólio que mais subiram/desceram face ao preço de referência.
// Usa sempre preços de mercado: uma avaliação manual não é um movimento.
export function movimentos(itens, referencias, limite = 5) {
  const base = new Map(referencias.map((r) => [chaveCarta(r), r]));
  const vistas = new Map();
  for (const i of itens) {
    const ref = base.get(chaveCarta(i));
    const atual = numero(i.preco_mercado_eur);
    if (i.categoria === 'collection' || atual === null || !ref || ref.dia >= hoje()) continue;
    const antes = Number(ref.preco_eur);
    if (antes < PRECO_MINIMO_MOVIMENTO || antes === atual) continue;
    vistas.set(chaveCarta(i), {
      id: i.id, nome: i.nome, set_nome: i.set_nome, foil: i.foil, imagem: i.imagem,
      antes, atual, desde: ref.dia, variacao_pct: ((atual - antes) / antes) * 100,
    });
  }
  const todas = [...vistas.values()].sort((a, b) => b.variacao_pct - a.variacao_pct);
  return {
    subidas: todas.filter((m) => m.variacao_pct > 0).slice(0, limite),
    descidas: todas.filter((m) => m.variacao_pct < 0).reverse().slice(0, limite),
  };
}

// Valida os campos editáveis de um exemplar. Devolve { dados } ou { erro }.
export function validarExemplar(corpo, { parcial = false } = {}) {
  const c = corpo || {};
  const dados = {};
  const texto = (campo, max = 200) => {
    if (c[campo] !== undefined) dados[campo] = String(c[campo] ?? '').trim().slice(0, max);
  };
  const escolha = (campo, opcoes) => {
    if (c[campo] === undefined) return true;
    dados[campo] = c[campo];
    return opcoes.includes(c[campo]);
  };
  const dinheiro = (campo) => {
    if (c[campo] === undefined) return true;
    const v = numero(c[campo]);
    dados[campo] = v;
    return v === null || (Number.isFinite(v) && v >= 0);
  };

  texto('variante');
  texto('notas', 2000);
  if (!escolha('categoria', CATEGORIAS)) return { erro: 'Categoria inválida.' };
  if (!escolha('estado', ESTADOS)) return { erro: 'Estado inválido.' };
  if (!escolha('idioma', IDIOMAS)) return { erro: 'Idioma inválido.' };
  if (!dinheiro('avaliacao_manual_eur')) return { erro: 'Avaliação manual inválida.' };
  if (!dinheiro('preco_alvo_eur') || dados.preco_alvo_eur === 0) return { erro: 'Preço-alvo inválido.' };
  if (c.data_revisao !== undefined) {
    dados.data_revisao = c.data_revisao || null;
    const d = dados.data_revisao;
    if (d !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))) {
      return { erro: 'Data de revisão inválida.' };
    }
  }
  if (!dinheiro('custo_aquisicao_eur')) return { erro: 'Custo de aquisição inválido.' };
  if (c.quantidade !== undefined) {
    dados.quantidade = Number(c.quantidade);
    if (!Number.isInteger(dados.quantidade) || dados.quantidade < 1) return { erro: 'Quantidade inválida.' };
  }
  if (c.foil !== undefined) dados.foil = !!c.foil;

  if (!parcial) {
    if (!['pokemon', 'magic'].includes(c.jogo) || !c.provider_id || !c.nome || !c.categoria) {
      return { erro: 'Pedido inválido.' };
    }
    dados.jogo = c.jogo;
    ['provider_id', 'nome', 'set_nome', 'numero', 'raridade'].forEach((campo) => texto(campo));
    texto('imagem', 500);
    dados.ano = Number.isInteger(c.ano) ? c.ano : null;
  }
  return { dados };
}
