/* =========================================================
   TCG PORTFOLIO — navegação, pesquisa, detalhe de carta, definições.
   (dashboard em portefolio.js, inventário em inventario.js)
   ========================================================= */
const ecra = document.getElementById("ecra");
const cabecalhoAcoesEl = document.getElementById("cabecalho-acoes");

let estado = {
  jogoPesquisa: "pokemon",
  ultimaPesquisa: "",
  expansaoId: null,
  expansaoNome: "",
};

const cacheSets = {};
async function obterSets(jogo){
  if(cacheSets[jogo]) return cacheSets[jogo];
  const dados = await pedidoAPI(`/api/sets?jogo=${jogo}`);
  cacheSets[jogo] = dados.sets || [];
  return cacheSets[jogo];
}

/* ---------- helpers ---------- */
const FORMATO_EUR = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", useGrouping: "always" });
function formatarEUR(valor){
  if(valor === null || valor === undefined) return "—";
  return FORMATO_EUR.format(Number(valor));
}

function formatarData(iso){
  return new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("pt-PT");
}

function iconeVariacao(pct){
  if(pct === null || pct === undefined) return `<span class="text-outline text-body-sm">—</span>`;
  const cor = pct > 0 ? "text-tertiary" : pct < 0 ? "text-error" : "text-outline";
  const icone = pct > 0 ? "arrow_upward" : pct < 0 ? "arrow_downward" : "remove";
  return `<span class="font-body-sm ${cor} flex items-center justify-end gap-1">
    <span class="material-symbols-outlined text-sm">${icone}</span>${Math.abs(pct).toFixed(1).replace(".", ",")}%
  </span>`;
}

function debounce(fn, ms){
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// Cada ecrã chama isto ao abrir. Quem espera por dados compara `navegacao`
// antes e depois, para uma resposta lenta não tapar o ecrã seguinte.
let navegacao = 0;
function definirAcoesCabecalho(html){
  navegacao++;
  cabecalhoAcoesEl.innerHTML = html;
}

function marcarNavAtiva(nome){
  document.querySelectorAll(".nav-item").forEach(btn => {
    const ativo = btn.dataset.ecra === nome;
    btn.classList.toggle("text-primary", ativo);
    btn.classList.toggle("bg-primary-container/20", ativo);
    btn.classList.toggle("rounded-xl", ativo);
    btn.classList.toggle("text-outline", !ativo);
  });
}

document.querySelectorAll(".nav-item").forEach(btn => {
  btn.addEventListener("click", () => {
    const destino = btn.dataset.ecra;
    if(destino === "portefolio") mostrarPortefolio();
    else if(destino === "inventario") mostrarInventario();
    else if(destino === "pesquisar") mostrarPesquisa();
    else if(destino === "definicoes") mostrarDefinicoes();
  });
});

/* =========================================================
   PESQUISAR
   ========================================================= */
function mostrarPesquisa(){
  marcarNavAtiva("pesquisar");
  definirAcoesCabecalho(`<button onclick="sair()" class="material-symbols-outlined text-primary hover:opacity-80 active:scale-95 transition-transform" title="Sair">logout</button>`);

  ecra.innerHTML = `
    <div class="px-md pt-md">
      <div class="flex gap-sm mb-md">
        <button id="jogo-pokemon" class="jogo-chip flex-1 py-2 rounded-lg font-body-sm font-semibold transition-colors"></button>
        <button id="jogo-magic" class="jogo-chip flex-1 py-2 rounded-lg font-body-sm font-semibold transition-colors"></button>
      </div>
      <div class="relative mb-md">
        <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline">search</span>
        <input id="input-pesquisa" type="text" placeholder="Pesquisar por nome da carta..."
          class="w-full bg-surface-container-high border border-white/10 rounded-xl pl-11 pr-11 py-3 text-on-surface font-body-lg focus:outline-none focus:border-primary"
          value="${estado.ultimaPesquisa ? escaparHTML(estado.ultimaPesquisa) : ""}">
        <button id="btn-limpar-pesquisa" class="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors ${estado.ultimaPesquisa ? "" : "hidden"}">close</button>
      </div>
      <div class="relative mb-md">
        <input id="input-expansao" type="text" placeholder="Filtrar por expansão (opcional)..." autocomplete="off"
          class="w-full bg-surface-container-high border border-white/10 rounded-xl pl-4 pr-11 py-2.5 text-on-surface font-body-sm focus:outline-none focus:border-primary"
          value="${estado.expansaoNome ? escaparHTML(estado.expansaoNome) : ""}">
        <button id="btn-limpar-expansao" class="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors ${estado.expansaoId ? "" : "hidden"}">close</button>
        <div id="sugestoes-expansao" class="absolute z-30 w-full mt-1 bg-surface-container-high border border-white/10 rounded-xl overflow-hidden hidden max-h-64 overflow-y-auto shadow-xl"></div>
      </div>
      <div id="resultados-pesquisa"></div>
    </div>
  `;

  const btnPokemon = document.getElementById("jogo-pokemon");
  const btnMagic = document.getElementById("jogo-magic");
  function pintarChips(){
    const ativoClasses = ["bg-primary", "text-on-primary"];
    const inativoClasses = ["bg-surface-container-high", "text-on-surface", "border", "border-white/5"];
    btnPokemon.className = "jogo-chip flex-1 py-2 rounded-lg font-body-sm font-semibold transition-colors " + (estado.jogoPesquisa === "pokemon" ? ativoClasses.join(" ") : inativoClasses.join(" "));
    btnMagic.className = "jogo-chip flex-1 py-2 rounded-lg font-body-sm font-semibold transition-colors " + (estado.jogoPesquisa === "magic" ? ativoClasses.join(" ") : inativoClasses.join(" "));
  }
  btnPokemon.textContent = "Pokémon";
  btnMagic.textContent = "Magic";
  pintarChips();
  btnPokemon.addEventListener("click", () => { estado.jogoPesquisa = "pokemon"; limparExpansao(); pintarChips(); executarPesquisa(); });
  btnMagic.addEventListener("click", () => { estado.jogoPesquisa = "magic"; limparExpansao(); pintarChips(); executarPesquisa(); });

  const input = document.getElementById("input-pesquisa");
  const btnLimpar = document.getElementById("btn-limpar-pesquisa");
  const pesquisaAdiada = debounce(executarPesquisa, 450);
  input.addEventListener("input", () => {
    estado.ultimaPesquisa = input.value;
    btnLimpar.classList.toggle("hidden", !input.value);
    pesquisaAdiada();
  });
  btnLimpar.addEventListener("click", () => {
    input.value = "";
    estado.ultimaPesquisa = "";
    btnLimpar.classList.add("hidden");
    input.focus();
    executarPesquisa();
  });

  const inputExpansao = document.getElementById("input-expansao");
  const btnLimparExpansao = document.getElementById("btn-limpar-expansao");
  const sugestoesEl = document.getElementById("sugestoes-expansao");

  function limparExpansao(){
    estado.expansaoId = null;
    estado.expansaoNome = "";
    inputExpansao.value = "";
    btnLimparExpansao.classList.add("hidden");
    sugestoesEl.classList.add("hidden");
    sugestoesEl.innerHTML = "";
  }

  function selecionarExpansao(set){
    estado.expansaoId = set.id;
    estado.expansaoNome = set.nome;
    inputExpansao.value = set.nome;
    btnLimparExpansao.classList.remove("hidden");
    sugestoesEl.classList.add("hidden");
    sugestoesEl.innerHTML = "";
    executarPesquisa();
  }

  async function filtrarSugestoesExpansao(){
    const termo = inputExpansao.value.trim().toLowerCase();
    if(!termo){ sugestoesEl.classList.add("hidden"); return; }
    try{
      const sets = await obterSets(estado.jogoPesquisa);
      const correspondencias = sets.filter(s => s.nome.toLowerCase().includes(termo)).slice(0, 8);
      if(!correspondencias.length){ sugestoesEl.classList.add("hidden"); sugestoesEl.innerHTML = ""; return; }
      sugestoesEl.innerHTML = correspondencias.map(s => `
        <button type="button" class="sugestao-expansao w-full text-left px-md py-sm hover:bg-surface-container-highest transition-colors font-body-sm" data-id="${escaparHTML(s.id)}" data-nome="${escaparHTML(s.nome)}">
          ${escaparHTML(s.nome)}${s.ano ? ` <span class="text-outline">(${s.ano})</span>` : ""}
        </button>
      `).join("");
      sugestoesEl.classList.remove("hidden");
      sugestoesEl.querySelectorAll(".sugestao-expansao").forEach(btn => {
        btn.addEventListener("click", () => selecionarExpansao({ id: btn.dataset.id, nome: btn.dataset.nome }));
      });
    }catch(e){
      sugestoesEl.classList.add("hidden");
    }
  }

  const filtrarSugestoesAdiado = debounce(filtrarSugestoesExpansao, 200);
  inputExpansao.addEventListener("input", () => {
    if(estado.expansaoId && inputExpansao.value !== estado.expansaoNome){
      estado.expansaoId = null;
      estado.expansaoNome = "";
      btnLimparExpansao.classList.add("hidden");
    }
    filtrarSugestoesAdiado();
  });
  inputExpansao.addEventListener("focus", () => { if(inputExpansao.value.trim()) filtrarSugestoesExpansao(); });
  document.addEventListener("click", (e) => {
    if(e.target !== inputExpansao && !sugestoesEl.contains(e.target)) sugestoesEl.classList.add("hidden");
  });
  btnLimparExpansao.addEventListener("click", () => {
    limparExpansao();
    executarPesquisa();
  });

  const resultados = document.getElementById("resultados-pesquisa");
  if(estado.ultimaPesquisa && estado.ultimaPesquisa.trim().length >= 2){
    executarPesquisa();
  }else{
    resultados.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">Escreve o nome de uma carta para começar.</div>`;
  }
}

async function executarPesquisa(){
  const resultados = document.getElementById("resultados-pesquisa");
  const q = (estado.ultimaPesquisa || "").trim();
  if(!resultados) return;
  if(q.length < 2){
    resultados.innerHTML = q.length === 0
      ? `<div class="text-center text-outline font-body-sm mt-xl">Escreve o nome de uma carta para começar.</div>`
      : `<div class="text-center text-outline font-body-sm mt-xl">Escreve pelo menos 2 letras.</div>`;
    return;
  }
  resultados.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">A pesquisar...</div>`;
  try{
    const filtroSet = estado.expansaoId ? `&set=${encodeURIComponent(estado.expansaoId)}` : "";
    const dados = await pedidoAPI(`/api/pesquisar?jogo=${estado.jogoPesquisa}&q=${encodeURIComponent(q)}${filtroSet}`);
    const lista = dados.resultados || [];
    if(!lista.length){
      resultados.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">Sem resultados para "${escaparHTML(q)}".</div>`;
      return;
    }
    resultados.innerHTML = `<div class="flex flex-col gap-sm pb-md">${lista.map(cartaoResultado).join("")}</div>`;
    resultados.querySelectorAll(".resultado").forEach(btn => {
      btn.addEventListener("click", () => mostrarDetalhe(btn.dataset.jogo, btn.dataset.id));
    });
  }catch(e){
    resultados.innerHTML = `<div class="text-center text-error font-body-sm mt-xl">Não consegui pesquisar. Tenta outra vez.</div>`;
  }
}

function cartaoResultado(c){
  return `
    <button data-jogo="${c.jogo}" data-id="${escaparHTML(c.id)}"
      class="resultado glass-panel p-md rounded-xl flex items-center gap-md text-left hover:border-primary/40 transition-colors">
      <div class="w-14 h-20 flex-shrink-0 bg-surface-container-lowest rounded overflow-hidden">
        ${c.imagem_pequena ? `<img class="w-full h-full object-cover" src="${c.imagem_pequena}" alt="">` : ""}
      </div>
      <div class="flex-grow min-w-0">
        <h3 class="font-headline-md text-[16px] text-on-surface truncate">${escaparHTML(c.nome)}</h3>
        <p class="font-body-sm text-on-surface-variant truncate">${c.raridade ? escaparHTML(c.raridade) + " • " : ""}${escaparHTML(c.set_nome)}${c.numero ? " • " + escaparHTML(c.numero) : ""}</p>
      </div>
      <div class="text-right flex-shrink-0">
        <p class="font-price-display text-[16px] text-primary">${c.preco_estimado ? "≈" : ""}${formatarEUR(c.preco_eur)}</p>
        ${c.preco_estimado ? `<p class="font-body-sm text-[10px] text-outline">conv. de USD</p>` : ""}
        ${c.preco_foil_eur != null ? `<p class="font-body-sm text-[12px] text-secondary flex items-center justify-end gap-1"><span class="material-symbols-outlined text-[13px]">auto_awesome</span>${formatarEUR(c.preco_foil_eur)}</p>` : ""}
      </div>
    </button>
  `;
}

/* =========================================================
   DETALHE DA CARTA
   ========================================================= */
async function mostrarDetalhe(jogo, id){
  definirAcoesCabecalho(`<button onclick="mostrarPesquisa()" class="material-symbols-outlined text-primary hover:opacity-80 active:scale-95 transition-transform">arrow_back</button>`);
  document.querySelectorAll(".nav-item").forEach(btn => btn.classList.remove("text-primary", "bg-primary-container/20", "rounded-xl"));

  const vez = navegacao;
  ecra.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">A carregar...</div>`;
  window.scrollTo(0, 0);
  try{
    const dados = await pedidoAPI(`/api/carta?jogo=${jogo}&id=${encodeURIComponent(id)}`);
    if(vez !== navegacao) return;
    const c = dados.carta;
    ecra.innerHTML = `
      <section class="relative w-full flex items-center justify-center overflow-hidden py-lg px-container-padding">
        <div class="absolute inset-0 flex items-center justify-center opacity-30">
          <div class="w-64 h-64 bg-primary blur-[100px] animate-glow"></div>
        </div>
        <div class="relative z-10">
          ${c.imagem ? `<img class="relative rounded-xl w-64 shadow-2xl border border-white/10" src="${c.imagem}" alt="">` : ""}
        </div>
      </section>
      <div class="px-container-padding -mt-8 relative z-20">
        <div class="glass-panel rounded-xl p-md">
          <div class="flex justify-between items-start gap-sm">
            <div class="min-w-0">
              <h2 class="font-headline-md text-headline-md text-on-surface truncate">${escaparHTML(c.nome)}</h2>
              <p class="font-body-sm text-outline">${escaparHTML(c.set_nome)}${c.numero ? " • " + escaparHTML(c.numero) : ""}${c.ano ? " • " + c.ano : ""}</p>
              ${c.raridade ? `<p class="font-body-sm text-on-surface-variant mt-xs">${escaparHTML(c.raridade)}</p>` : ""}
            </div>
          </div>
          ${c.commander ? `
          <div class="flex flex-wrap gap-xs mt-sm">
            <span class="bg-primary-container/20 text-primary px-sm py-xs rounded-full font-data-label text-data-label uppercase flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">military_tech</span>Pode ser Commander</span>
          </div>` : ""}
        </div>
      </div>
      <section class="px-container-padding mt-md">
        <div class="grid grid-cols-3 gap-sm">
          <div class="glass-panel p-md rounded-xl flex flex-col items-center">
            <span class="font-data-label text-data-label text-outline uppercase tracking-wider">Preço</span>
            <span class="font-price-display text-[16px] leading-6 text-primary mt-xs whitespace-nowrap">${c.preco_estimado ? "≈" : ""}${formatarEUR(c.preco_eur)}</span>
            ${c.preco_estimado ? `<span class="font-data-label text-[9px] text-outline mt-1">conv. de USD</span>` : ""}
          </div>
          <div class="glass-panel p-md rounded-xl flex flex-col items-center">
            <span class="font-data-label text-data-label text-outline uppercase tracking-wider">${c.jogo === "pokemon" ? "Reverse" : "Foil"}</span>
            <span class="font-price-display text-[16px] leading-6 text-on-surface mt-xs whitespace-nowrap">${formatarEUR(c.preco_foil_eur)}</span>
          </div>
          <div class="glass-panel p-md rounded-xl flex flex-col items-center">
            <span class="font-data-label text-data-label text-outline uppercase tracking-wider">Variação</span>
            <div class="mt-xs">${iconeVariacao(c.variacao_pct)}</div>
          </div>
        </div>
      </section>
      ${graficoTendencia(c.historico)}
      <section class="px-container-padding mt-lg pb-lg">
        <h3 class="font-headline-md text-[18px] text-on-surface mb-md">Adicionar ao inventário</h3>
        ${formularioExemplar({ jogo: c.jogo, categoria: estado.ultimaCategoria || "hold", foil: c.preco_eur == null && c.preco_foil_eur != null }, "Adicionar")}
      </section>
    `;
    ligarFormularioExemplar(async (campos) => {
      await pedidoAPI("/api/inventario", {
        method: "POST",
        body: JSON.stringify({
          ...campos,
          jogo: c.jogo, provider_id: c.id, nome: c.nome, set_nome: c.set_nome,
          numero: c.numero, raridade: c.raridade, ano: c.ano, imagem: c.imagem,
        }),
      });
      estado.ultimaCategoria = campos.categoria;
      return "Adicionada!";
    });
  }catch(e){
    if(vez !== navegacao || e.message === "sessao-invalida") return;
    ecra.innerHTML = `<div class="text-center text-error font-body-sm mt-xl">Não consegui carregar esta carta.</div>`;
  }
}

// Só a Cardmarket (via pokemontcg.io) expõe algo parecido com histórico —
// médias a 30 e 7 dias, não uma série diária real. O Scryfall (Magic)
// não tem nada disto, por isso esta secção simplesmente não aparece.
function graficoTendencia(historico){
  if(!historico) return "";
  const pontos = [
    { rotulo: "30 dias", valor: historico.d30 },
    { rotulo: "7 dias", valor: historico.d7 },
  ].filter(p => p.valor != null);
  if(pontos.length < 2) return "";

  const maxValor = Math.max(...pontos.map(p => p.valor));
  return `
    <section class="px-container-padding mt-lg">
      <div class="glass-panel p-md rounded-xl">
        <h3 class="font-headline-md text-[16px] text-on-surface mb-md">Média de preço (Cardmarket)</h3>
        <div class="h-32 w-full flex items-end gap-md px-sm">
          ${pontos.map(p => {
            const alturaPct = maxValor ? Math.max(10, (p.valor / maxValor) * 100) : 10;
            return `
            <div class="flex-1 flex flex-col items-center justify-end h-full">
              <span class="font-data-label text-[10px] text-outline mb-1">${formatarEUR(p.valor)}</span>
              <div class="w-full bg-primary/40 rounded-t-sm" style="height:${alturaPct}%"></div>
              <span class="font-data-label text-[10px] text-outline mt-xs uppercase">${p.rotulo}</span>
            </div>`;
          }).join("")}
        </div>
        <p class="font-body-sm text-outline mt-sm">Médias de venda da Cardmarket nestas duas janelas — não é um histórico diário.</p>
      </div>
    </section>
  `;
}

/* =========================================================
   DEFINIÇÕES
   ========================================================= */
function mostrarDefinicoes(){
  marcarNavAtiva("definicoes");
  definirAcoesCabecalho("");
  ecra.innerHTML = `
    <div class="px-md py-lg">
      <section class="mb-xl">
        <div class="flex items-center justify-between mb-md">
          <h3 class="font-headline-md text-headline-md text-on-surface">Jogos</h3>
        </div>
        <div class="space-y-sm">
          ${linhaJogo("Pokémon TCG", "Preços via pokemontcg.io (Cardmarket)", true, true)}
          ${linhaJogo("Magic: The Gathering", "Preços via Scryfall (Cardmarket)", true, true)}
          ${linhaJogo("Cyberpunk 2077", "Futuramente", false, false)}
          ${linhaJogo("Yu-Gi-Oh!", "Brevemente", false, false)}
        </div>
      </section>
      <section class="mb-xl">
        <h3 class="font-headline-md text-headline-md text-on-surface mb-md">Moeda</h3>
        <div class="glass-panel p-md rounded-xl">
          <div class="flex gap-sm">
            <button class="flex-1 py-2 rounded-lg bg-primary-container/20 border border-primary text-primary font-price-display text-price-display">EUR</button>
            <button disabled class="flex-1 py-2 rounded-lg bg-surface-container-high border border-white/5 text-outline/50 font-price-display text-price-display cursor-not-allowed">USD</button>
            <button disabled class="flex-1 py-2 rounded-lg bg-surface-container-high border border-white/5 text-outline/50 font-price-display text-price-display cursor-not-allowed">GBP</button>
          </div>
          <p class="font-body-sm text-outline mt-sm">Os preços vêm diretamente da Cardmarket, em euros.</p>
        </div>
      </section>
      <button onclick="sair()" class="w-full h-12 glass-panel text-error font-headline-md text-[16px] rounded-xl flex items-center justify-center gap-sm active:scale-95 transition-transform">
        <span class="material-symbols-outlined">logout</span> Sair
      </button>
      <footer class="text-center pt-xl pb-md">
        <p class="font-data-label text-data-label text-outline uppercase tracking-[0.2em]">TCG Portfolio</p>
      </footer>
    </div>
  `;
}

function linhaJogo(nome, nota, ativo, disponivel){
  return `
    <div class="glass-panel px-md py-md rounded-xl flex items-center justify-between ${disponivel ? "" : "opacity-60"}">
      <div>
        <p class="font-body-lg text-body-lg font-semibold">${nome}</p>
        <p class="font-body-sm text-body-sm text-outline">${nota}</p>
      </div>
      <label class="switch">
        <input type="checkbox" ${ativo ? "checked" : ""} disabled>
        <span class="slider"></span>
      </label>
    </div>
  `;
}

/* ---------- escape helpers ---------- */
function escaparHTML(texto){
  const mapa = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(texto ?? "").replace(/[&<>"']/g, c => mapa[c]);
}
// iniciarApp() é chamado em index.html, depois de todos os ecrãs carregarem.
