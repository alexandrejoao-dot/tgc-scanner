/* =========================================================
   INVENTÁRIO — lista por categoria, ficha de cada exemplar e o
   formulário partilhado com o ecrã de detalhe da pesquisa.
   ========================================================= */
// Cores validadas para daltonismo sobre o fundo escuro; o nome da categoria
// aparece sempre ao lado, por isso a cor nunca é a única pista.
const CATEGORIAS = {
  diamond:    { nome: "Diamond",    cor: "#8b7cf6", icone: "diamond",      nota: "Premium, longo prazo" },
  hold:       { nome: "Hold",       cor: "#178a4c", icone: "lock",         nota: "A manter" },
  watch:      { nome: "Watch",      cor: "#c69005", icone: "visibility",   nota: "Potencial a acompanhar" },
  sell:       { nome: "Sell",       cor: "#cf3a4a", icone: "sell",         nota: "Destinada a venda" },
  collection: { nome: "Collection", cor: "#2f8fd0", icone: "favorite",     nota: "Pessoal, fora do valor financeiro" },
};
const ESTADOS = { "": "Por confirmar", MT: "Mint", NM: "Near Mint", EX: "Excellent", GD: "Good", LP: "Light Played", PL: "Played", PO: "Poor" };
const IDIOMAS = { "": "Por confirmar", EN: "Inglês", PT: "Português", ES: "Espanhol", FR: "Francês", DE: "Alemão", IT: "Italiano", JP: "Japonês", KO: "Coreano", ZH: "Chinês simplificado", ZHT: "Chinês tradicional", KLI: "Klingon" };
const JOGOS = { pokemon: "Pokémon", magic: "Magic", cyberpunk: "Cyberpunk 2077" };

const filtros = { categoria: "todas", jogo: "todos", ordem: "valor", direcao: "desc", texto: "", atencao: false };

const nomeFoil = jogo => jogo === "pokemon" ? "Reverse holo" : "Foil";
const precisaAtencao = i => i.origem_valor === "por_avaliar" || i.origem_valor === "sem_preco";

function etiquetaCategoria(categoria){
  const c = CATEGORIAS[categoria];
  return `<span class="inline-flex items-center gap-1 px-sm rounded-full bg-surface-container-highest font-body-sm text-[12px] text-on-surface whitespace-nowrap">
    <span style="width:8px;height:8px;border-radius:50%;background:${c.cor}"></span>${c.nome}</span>`;
}

function textoValor(i){
  if(i.origem_valor === "por_avaliar") return `<span class="font-body-sm text-[13px] text-on-surface-variant">Por avaliar</span>`;
  if(i.origem_valor === "sem_preco") return `<span class="font-body-sm text-[13px] text-on-surface-variant">Sem preço</span>`;
  const aprox = i.origem_valor === "mercado" && i.preco_estimado ? "≈" : "";
  return `<span class="font-price-display text-[16px] text-on-surface whitespace-nowrap">${aprox}${formatarEUR(i.valor_total)}</span>`;
}

// Variação do preço de mercado: só faz sentido ao lado de um valor de mercado.
const mostraVariacao = i => i.origem_valor === "mercado" && i.variacao && i.variacao.pct !== null;

function textoVariacao(v){
  if(!v.eur) return `<span class="text-on-surface-variant">Igual a ${formatarData(v.desde)}</span>`;
  return `<span class="inline-flex items-center gap-sm">${iconeVariacao(v.pct)}<span>${v.eur > 0 ? "+" : ""}${formatarEUR(v.eur)}</span></span> <span class="text-outline">· desde ${formatarData(v.desde)}</span>`;
}

async function mostrarInventario(novosFiltros){
  Object.assign(filtros, novosFiltros || {});
  marcarNavAtiva("inventario");
  definirAcoesCabecalho("");
  const vez = navegacao;
  ecra.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl px-md">A carregar...</div>`;
  let itens;
  try{
    itens = (await pedidoAPI("/api/inventario")).itens;
  }catch(e){
    if(vez === navegacao && e.message !== "sessao-invalida") ecra.innerHTML = `<div class="text-center text-error font-body-sm mt-xl px-md">Não consegui carregar o inventário.</div>`;
    return;
  }
  if(vez !== navegacao) return;

  ecra.innerHTML = `
    <div class="px-md mt-md">
      <div class="relative mb-md">
        <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline">search</span>
        <input id="inv-texto" type="search" placeholder="Procurar no inventário..." aria-label="Procurar no inventário" value="${escaparHTML(filtros.texto)}"
          class="w-full bg-surface-container-high border border-white/10 rounded-xl pl-11 pr-md py-3 text-on-surface font-body-lg focus:outline-none focus:border-primary">
      </div>
      <div id="inv-filtros"></div>
      <p id="inv-nota" class="font-body-sm text-[12px] text-on-surface-variant mb-sm empty:hidden"></p>
      <div id="inv-lista" class="grid grid-cols-1 gap-sm pb-md"></div>
    </div>`;
  document.getElementById("inv-texto").addEventListener("input", e => { filtros.texto = e.target.value; pintarInventario(itens); });
  pintarInventario(itens);
}

function pintarInventario(itens){
  const chip = (campo, valor, rotulo, ativo) => `
    <button data-campo="${campo}" data-valor="${valor}" aria-pressed="${ativo}" class="px-md py-sm ${ativo ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface border border-white/5"} font-body-sm rounded-full whitespace-nowrap transition-colors">${rotulo}</button>`;
  const contar = teste => itens.filter(teste).reduce((s, i) => s + i.quantidade, 0);
  const jogos = Object.keys(JOGOS).filter(j => itens.some(i => i.jogo === j));
  const nAtencao = contar(precisaAtencao);
  if(!nAtencao) filtros.atencao = false;

  const filtrosEl = document.getElementById("inv-filtros");
  const deslocamento = filtrosEl.querySelector("section")?.scrollLeft || 0;
  filtrosEl.innerHTML = `
    <section class="flex gap-sm overflow-x-auto pb-sm no-scrollbar" aria-label="Categoria">
      ${chip("categoria", "todas", `Todas ${contar(() => true)}`, filtros.categoria === "todas")}
      ${Object.entries(CATEGORIAS).map(([k, c]) => chip("categoria", k, `${c.nome} ${contar(i => i.categoria === k)}`, filtros.categoria === k)).join("")}
    </section>
    <section class="flex gap-sm overflow-x-auto pb-sm no-scrollbar" aria-label="Jogo e estado">
      ${jogos.length > 1 ? chip("jogo", "todos", "Todos os jogos", filtros.jogo === "todos") + jogos.map(j => chip("jogo", j, JOGOS[j], filtros.jogo === j)).join("") : ""}
      ${nAtencao ? chip("atencao", "1", `Por avaliar ou sem preço ${nAtencao}`, filtros.atencao) : ""}
    </section>
    <section class="flex items-center gap-sm pb-md overflow-x-auto no-scrollbar" aria-label="Ordenar">
      <span class="material-symbols-outlined text-outline text-[18px]">sort</span>
      ${[["valor", "Valor"], ["recentes", "Recentes"], ["nome", "Nome"]].map(([o, r]) =>
        chip("ordem", o, r + (filtros.ordem === o ? (filtros.direcao === "asc" ? " ↑" : " ↓") : ""), filtros.ordem === o)).join("")}
    </section>`;
  filtrosEl.querySelector("section").scrollLeft = deslocamento;
  filtrosEl.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    const { campo, valor } = b.dataset;
    if(campo === "atencao") filtros.atencao = !filtros.atencao;
    else if(campo === "ordem" && filtros.ordem === valor) filtros.direcao = filtros.direcao === "asc" ? "desc" : "asc";
    else{
      filtros[campo] = valor;
      if(campo === "ordem") filtros.direcao = valor === "nome" ? "asc" : "desc";
    }
    pintarInventario(itens);
  }));

  const termo = filtros.texto.trim().toLowerCase();
  const visiveis = itens.filter(i =>
    (filtros.categoria === "todas" || i.categoria === filtros.categoria) &&
    (filtros.jogo === "todos" || i.jogo === filtros.jogo) &&
    (!filtros.atencao || precisaAtencao(i)) &&
    (!termo || `${i.nome} ${i.set_nome} ${i.numero} ${i.variante}`.toLowerCase().includes(termo)));
  const comparar = {
    valor: (a, b) => (a.valor_total ?? -1) - (b.valor_total ?? -1),
    recentes: (a, b) => a.criado_em.localeCompare(b.criado_em),
    nome: (a, b) => a.nome.localeCompare(b.nome, "pt"),
  }[filtros.ordem];
  visiveis.sort((a, b) => filtros.direcao === "asc" ? comparar(a, b) : comparar(b, a));

  const comparados = visiveis.filter(mostraVariacao).map(i => i.variacao.desde).sort();
  document.getElementById("inv-nota").textContent = comparados.length
    ? `As setas comparam o preço de mercado com a atualização anterior (${formatarData(comparados.at(-1))}).` : "";
  const listaEl = document.getElementById("inv-lista");
  listaEl.innerHTML = visiveis.length ? visiveis.map(linhaExemplar).join("")
    : itens.length ? `<div class="text-center text-outline font-body-sm mt-lg">Nenhuma carta com estes filtros.</div>`
    : `<div class="text-center text-outline font-body-sm mt-lg">O inventário está vazio. Usa a Pesquisa para adicionar a primeira carta.</div>`;
  listaEl.querySelectorAll("[data-exemplar]").forEach(b => b.addEventListener("click", () => mostrarFicha(b.dataset.exemplar, mostrarInventario)));
}

function linhaExemplar(i){
  const detalhes = [i.set_nome, i.numero && "#" + i.numero, i.variante].filter(Boolean).map(escaparHTML).join(" · ");
  return `
    <button data-exemplar="${i.id}" class="glass-panel p-sm rounded-xl flex gap-md items-center text-left w-full hover:border-primary/40 transition-colors">
      <div class="w-14 h-20 flex-shrink-0 bg-surface-container-lowest rounded overflow-hidden">
        ${i.imagem ? `<img class="w-full h-full object-cover" loading="lazy" src="${escaparHTML(i.imagem)}" alt="">` : ""}
      </div>
      <div class="flex-grow min-w-0">
        <h3 class="font-headline-md text-[16px] leading-6 text-on-surface truncate">${i.quantidade > 1 ? `${i.quantidade}× ` : ""}${escaparHTML(i.nome)}</h3>
        <p class="font-body-sm text-[13px] text-on-surface-variant truncate">${detalhes}</p>
        <div class="flex items-center gap-sm mt-xs">
          ${etiquetaCategoria(i.categoria)}
          <span class="font-body-sm text-[12px] text-on-surface-variant whitespace-nowrap truncate">${i.estado || "Estado?"} · ${i.idioma || "Idioma?"}${i.foil ? ` · ${nomeFoil(i.jogo)}` : ""}</span>
        </div>
      </div>
      <div class="text-right flex-shrink-0">${textoValor(i)}${i.origem_valor === "manual" ? `<p class="font-body-sm text-[11px] text-on-surface-variant">manual</p>` : ""}${mostraVariacao(i) ? iconeVariacao(i.variacao.pct) : ""}</div>
    </button>`;
}

/* ---------- ficha de um exemplar ---------- */
let voltarDaFicha = null;
async function mostrarFicha(id, voltar){
  voltarDaFicha = () => voltar();
  definirAcoesCabecalho(`<button onclick="voltarDaFicha()" aria-label="Voltar" class="material-symbols-outlined text-primary hover:opacity-80 active:scale-95 transition-transform">arrow_back</button>`);
  const vez = navegacao;
  ecra.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">A carregar...</div>`;
  window.scrollTo(0, 0);
  let dados;
  try{
    dados = await pedidoAPI(`/api/inventario?id=${encodeURIComponent(id)}`);
  }catch(e){
    if(vez === navegacao && e.message !== "sessao-invalida") ecra.innerHTML = `<div class="text-center text-error font-body-sm mt-xl">Não consegui carregar esta carta.</div>`;
    return;
  }
  if(vez !== navegacao) return;
  const i = dados.item;
  const linha = (rotulo, valor) => `<div class="flex justify-between gap-md py-sm border-t border-white/10 font-body-sm"><span class="text-on-surface-variant">${rotulo}</span><span class="text-right">${valor}</span></div>`;
  const avisos = {
    por_avaliar: `O preço de mercado é de cartas em bom estado. Em ${ESTADOS[i.estado]}, esta fica fora dos totais até lhe dares uma avaliação manual.`,
    sem_preco: "A fonte de preços não tem valor para esta carta. Podes dar-lhe uma avaliação manual.",
  };

  ecra.innerHTML = `
    <div class="px-md pt-md pb-lg">
      <div class="glass-panel rounded-xl p-md">
        <div class="flex gap-md">
          ${i.imagem ? `<img class="w-28 rounded-lg self-start" src="${escaparHTML(i.imagem)}" alt="">` : ""}
          <div class="min-w-0">
            <h2 class="font-headline-md text-[20px] leading-7 text-on-surface">${escaparHTML(i.nome)}</h2>
            <p class="font-body-sm text-on-surface-variant mb-sm">${[i.set_nome, i.numero && "#" + i.numero, i.raridade, i.ano].filter(Boolean).map(escaparHTML).join(" · ")}</p>
            ${etiquetaCategoria(i.categoria)}
            <div class="mt-sm">${textoValor(i)}</div>
          </div>
        </div>
        ${avisos[i.origem_valor] ? `<p class="font-body-sm text-on-surface mt-md flex gap-sm"><span class="material-symbols-outlined text-[18px]">info</span>${avisos[i.origem_valor]}</p>` : ""}
        <div class="mt-md">
          ${linha("Preço de mercado", `${i.preco_estimado ? "≈" : ""}${formatarEUR(i.preco_mercado_eur)}${i.preco_mercado_em ? ` <span class="text-outline">· ${formatarData(i.preco_mercado_em)}</span>` : ""}`)}
          ${i.variacao ? linha("Desde a última atualização", textoVariacao(i.variacao)) : ""}
          ${i.avaliacao_manual_eur != null ? linha("Avaliação manual", `${formatarEUR(i.avaliacao_manual_eur)}${i.avaliacao_manual_em ? ` <span class="text-outline">· ${formatarData(i.avaliacao_manual_em)}</span>` : ""}`) : ""}
          ${i.valor_inicial_eur != null ? linha("Valor inicial", `${formatarEUR(i.valor_inicial_eur)}${i.valor_inicial_em ? ` <span class="text-outline">· ${formatarData(i.valor_inicial_em)}</span>` : ""}`) : ""}
          ${i.preco_alvo_eur != null ? linha("Preço-alvo", formatarEUR(i.preco_alvo_eur)) : ""}
          ${i.data_revisao ? linha("Data de revisão", formatarData(i.data_revisao)) : ""}
          ${i.quantidade > 1 ? linha("Quantidade", i.quantidade) : ""}
        </div>
      </div>
      <div class="glass-panel rounded-xl p-md mt-md">
        <h3 class="font-headline-md text-[16px] text-on-surface mb-sm">Histórico do preço de mercado</h3>
        <div id="ficha-grafico"></div>
      </div>
      <h3 class="font-headline-md text-[18px] text-on-surface mt-lg mb-md">Editar</h3>
      ${formularioExemplar(i, "Guardar")}
      <button id="btn-remover" class="w-full h-12 mt-md glass-panel text-error font-headline-md text-[16px] rounded-xl flex items-center justify-center gap-sm">
        <span class="material-symbols-outlined">delete</span>Remover do inventário
      </button>
    </div>`;
  desenharGraficoLinha(document.getElementById("ficha-grafico"),
    dados.historico.map(h => ({ dia: h.dia, valor: Number(h.preco_eur) })), "Preço de mercado");
  ligarFormularioExemplar(i, async campos => {
    await pedidoAPI("/api/inventario", { method: "PATCH", body: JSON.stringify({ id, ...campos }) });
    atualizarContadorAlertas();
    await mostrarFicha(id, voltar);
  });
  document.getElementById("btn-remover").addEventListener("click", async () => {
    if(!confirm(`Remover "${i.nome}" do inventário?`)) return;
    try{
      await pedidoAPI("/api/inventario", { method: "DELETE", body: JSON.stringify({ id }) });
      voltar();
    }catch(e){
      alert("Não consegui remover.");
    }
  });
}

/* ---------- formulário partilhado ---------- */
function formularioExemplar(v, acao){
  const campoCls = "w-full mt-xs bg-surface-container-high border border-white/10 rounded-lg px-sm py-2 text-on-surface font-body-lg focus:outline-none focus:border-primary";
  const seletor = (nome, rotulo, opcoes, atual) => `
    <label class="block font-body-sm text-on-surface-variant">${rotulo}
      <select name="${nome}" class="${campoCls}">${Object.entries(opcoes).map(([k, t]) => `<option value="${k}" ${k === atual ? "selected" : ""}>${t}</option>`).join("")}</select>
    </label>`;
  const entrada = (nome, rotulo, valor, extra = "") => `
    <label class="block font-body-sm text-on-surface-variant">${rotulo}
      <input name="${nome}" value="${escaparHTML(valor)}" class="${campoCls}" ${extra}>
    </label>`;
  const euros = x => x == null ? "" : String(x).replace(".", ",");
  return `
    <form id="form-exemplar" class="glass-panel rounded-xl p-md">
      <fieldset>
        <legend class="font-body-sm text-on-surface-variant mb-xs">Categoria</legend>
        <div class="grid grid-cols-2 gap-sm">
          ${Object.entries(CATEGORIAS).map(([k, c]) => `
            <label class="opcao-categoria flex items-center gap-sm rounded-lg border border-white/10 bg-surface-container-high px-sm py-2 cursor-pointer ${k === "collection" ? "col-span-2" : ""}">
              <input type="radio" name="categoria" value="${k}" class="sr-only" ${k === v.categoria ? "checked" : ""}>
              <span class="material-symbols-outlined text-[20px]" style="color:${c.cor}">${c.icone}</span>
              <span class="min-w-0"><span class="block font-body-sm font-semibold text-on-surface">${c.nome}</span><span class="block font-body-sm text-[11px] leading-4 text-on-surface-variant">${c.nota}</span></span>
            </label>`).join("")}
        </div>
      </fieldset>
      <div class="grid grid-cols-2 gap-md mt-md items-end">
        ${seletor("foil", "Acabamento", { nao: "Normal", sim: nomeFoil(v.jogo) }, v.foil ? "sim" : "nao")}
        ${entrada("quantidade", "Quantidade", v.quantidade ?? 1, 'type="number" min="1" step="1" inputmode="numeric" required')}
        ${seletor("estado", "Estado", ESTADOS, v.estado ?? "NM")}
        ${seletor("idioma", "Idioma", IDIOMAS, v.idioma ?? "EN")}
        ${entrada("custo_aquisicao_eur", "Custo por carta (€)", euros(v.custo_aquisicao_eur), 'inputmode="decimal" placeholder="Opcional"')}
        ${entrada("avaliacao_manual_eur", "Avaliação manual (€)", euros(v.avaliacao_manual_eur), 'inputmode="decimal" placeholder="Usa o mercado"')}
      </div>
      <div class="mt-md">${entrada("variante", "Variante", v.variante ?? "", 'placeholder="Ex.: Showcase, Borderless" maxlength="200"')}</div>
      <fieldset class="mt-md pt-md border-t border-white/10">
        <legend class="float-left w-full font-body-sm font-semibold text-on-surface mb-sm">Acompanhar</legend>
        <div class="grid grid-cols-2 gap-md items-end clear-both">
          ${entrada("objetivo_pct", "Objetivo (%)", "", 'inputmode="decimal" placeholder="Ex.: 50"')}
          ${entrada("preco_alvo_eur", "Preço-alvo (€)", euros(v.preco_alvo_eur), 'inputmode="decimal" placeholder="Opcional"')}
          <div class="col-span-2">${entrada("data_revisao", "Data de revisão", v.data_revisao ?? "", 'type="date"')}</div>
        </div>
        <p id="base-objetivo" class="font-body-sm text-[12px] text-on-surface-variant mt-xs empty:hidden"></p>
      </fieldset>
      <label class="block font-body-sm text-on-surface-variant mt-md">Notas
        <textarea name="notas" rows="2" maxlength="2000" class="${campoCls}">${escaparHTML(v.notas ?? "")}</textarea>
      </label>
      <p id="form-erro" role="alert" class="font-body-sm text-error mt-sm empty:hidden"></p>
      <button type="submit" class="w-full h-12 mt-md bg-primary-container text-on-primary-container font-headline-md text-[16px] rounded-xl active:scale-95 transition-transform disabled:opacity-60">${acao}</button>
    </form>`;
}

// Percentagem e preço-alvo são a mesma coisa vista de dois lados: escrever num
// atualiza o outro. A percentagem conta a partir do valor inicial.
function ligarObjetivo(form, v){
  const { objetivo_pct: pct, preco_alvo_eur: alvo, foil, avaliacao_manual_eur: manual } = form.elements;
  const base = () => {
    const b = v.valor_inicial_eur ?? lerEuros(manual.value) ?? (v.precos ? v.precos[foil.value] : v.valor_unitario);
    return b > 0 ? Number(b) : null;
  };
  const escrever = (campo, n, casas) => { campo.value = n.toFixed(casas).replace(".", ",").replace(/,0$/, ""); };
  const deAlvo = () => {
    const b = base(), a = lerEuros(alvo.value);
    if(b && a) escrever(pct, (a / b - 1) * 100, 1); else pct.value = "";
  };
  const dePct = () => {
    const b = base(), p = lerEuros(pct.value.replace("%", ""));
    if(b && p > 0) escrever(alvo, b * (1 + p / 100), 2);
    else if(!pct.value.trim()) alvo.value = "";
  };
  const atualizar = () => {
    const b = base();
    pct.disabled = !b;
    document.getElementById("base-objetivo").textContent = b ? `A percentagem conta a partir de ${formatarEUR(b)}, o valor inicial.` : "";
  };
  pct.addEventListener("input", dePct);
  alvo.addEventListener("input", deAlvo);
  for(const campo of [foil, manual]) campo.addEventListener("input", () => { atualizar(); if(pct.value) dePct(); });
  atualizar();
  deAlvo();
}

// "1.234,50", "1234,5" e "1234.50" são todos válidos. Vazio = null.
function lerEuros(texto){
  let t = texto.trim().replace(/[€\s]/g, "");
  if(!t) return null;
  if(t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

function ligarFormularioExemplar(v, gravar){
  const form = document.getElementById("form-exemplar");
  const erroEl = document.getElementById("form-erro");
  ligarObjetivo(form, v);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(form);
    const campos = {
      categoria: f.get("categoria"), estado: f.get("estado"), idioma: f.get("idioma"),
      foil: f.get("foil") === "sim", quantidade: Number(f.get("quantidade")),
      variante: f.get("variante"), notas: f.get("notas"),
      custo_aquisicao_eur: lerEuros(f.get("custo_aquisicao_eur")),
      avaliacao_manual_eur: lerEuros(f.get("avaliacao_manual_eur")),
      preco_alvo_eur: lerEuros(f.get("preco_alvo_eur")),
      data_revisao: f.get("data_revisao") || null,
    };
    if([campos.custo_aquisicao_eur, campos.avaliacao_manual_eur, campos.preco_alvo_eur].some(Number.isNaN)){
      erroEl.textContent = "Escreve os valores em euros, por exemplo 12,50.";
      return;
    }
    erroEl.textContent = "";
    const btn = form.querySelector("button[type=submit]");
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = "A guardar...";
    try{
      const mensagem = await gravar(campos);
      btn.textContent = mensagem || original;
      if(mensagem) setTimeout(() => { btn.textContent = original; }, 2000);
    }catch(err){
      btn.textContent = original;
      erroEl.textContent = err.message === "sessao-invalida" ? "" : (err.message || "Não consegui guardar.");
    }finally{
      btn.disabled = false;
    }
  });
}
