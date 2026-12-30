/* =========================================================
   PORTEFÓLIO — dashboard: valor, categorias, evolução e movimentos.
   ========================================================= */
let diasPortefolio = 30;

async function mostrarPortefolio(){
  marcarNavAtiva("portefolio");
  definirAcoesCabecalho("");
  const vez = navegacao;
  ecra.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">A carregar...</div>`;
  let d;
  try{
    d = await pedidoAPI(`/api/portefolio?dias=${diasPortefolio}`);
  }catch(e){
    if(vez === navegacao && e.message !== "sessao-invalida") ecra.innerHTML = `<div class="text-center text-error font-body-sm mt-xl px-md">Não consegui carregar o portefólio.</div>`;
    return;
  }
  if(vez !== navegacao) return;
  const r = d.resumo;
  if(!r.cartas){
    ecra.innerHTML = `
      <div class="px-md mt-xl text-center">
        <p class="font-body-lg text-on-surface">O teu portefólio ainda está vazio.</p>
        <button onclick="mostrarPesquisa()" class="mt-md h-12 px-lg bg-primary-container text-on-primary-container font-headline-md text-[16px] rounded-xl">Procurar a primeira carta</button>
      </div>`;
    return;
  }

  const primeiro = d.evolucao[0], temEvolucao = d.evolucao.length > 1;
  const diferenca = temEvolucao ? r.valor - primeiro.valor : null;
  const financeiras = r.categorias.filter(c => c.categoria !== "collection");
  const maximo = Math.max(...financeiras.map(c => c.valor)) || 1;
  const pct = v => v.toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
  const painel = (titulo, corpo, extra = "") => `
    <section class="glass-panel rounded-xl p-md mt-md">
      <div class="flex items-center justify-between gap-sm mb-sm"><h2 class="font-headline-md text-[18px] text-on-surface">${titulo}</h2>${extra}</div>${corpo}
    </section>`;
  const mosaico = (rotulo, valor, nota) => `
    <div><p class="font-body-sm text-on-surface-variant">${rotulo}</p><p class="font-headline-md text-[20px] leading-7 text-on-surface">${valor}</p>${nota ? `<p class="font-body-sm text-[12px] text-on-surface-variant">${nota}</p>` : ""}</div>`;
  const cartas = n => `${n} ${n === 1 ? "carta" : "cartas"}`;

  ecra.innerHTML = `
    <div class="px-md mt-md pb-md">
      <section class="glass-panel rounded-xl p-lg">
        <p class="font-body-sm text-on-surface-variant">Valor do portefólio</p>
        <p class="font-headline-lg text-[44px] leading-tight text-on-surface">${formatarEUR(r.valor)}</p>
        ${temEvolucao ? `<p class="font-body-sm text-on-surface-variant">${diferenca > 0 ? "+" : ""}${formatarEUR(diferenca)} desde ${formatarData(primeiro.dia)}, incluindo cartas adicionadas e removidas</p>` : ""}
        <div class="grid grid-cols-2 gap-md mt-md pt-md border-t border-white/10">
          ${mosaico("Cartas registadas", r.cartas)}
          ${mosaico("Disponível para venda", formatarEUR(r.venda.valor))}
          ${mosaico("Coleção pessoal", cartas(r.colecao.cartas), `${formatarEUR(r.colecao.valor)}, fora do total`)}
          ${mosaico("Concentração em Diamond", r.concentracao_diamond === null ? "—" : pct(r.concentracao_diamond))}
        </div>
      </section>

      ${r.por_avaliar + r.sem_preco ? `
      <button id="ver-atencao" class="w-full text-left glass-panel rounded-xl p-md mt-md flex items-center gap-md">
        <span class="material-symbols-outlined text-on-surface">info</span>
        <span class="font-body-sm text-on-surface flex-grow">${[
          r.por_avaliar && `${cartas(r.por_avaliar)} em estado baixo por avaliar`,
          r.sem_preco && `${cartas(r.sem_preco)} sem preço`,
        ].filter(Boolean).join(" e ")}. ${r.por_avaliar + r.sem_preco === 1 ? "Não entra" : "Não entram"} nos totais.</span>
        <span class="material-symbols-outlined text-outline">chevron_right</span>
      </button>` : ""}

      ${painel("Categorias", financeiras.map(c => `
        <button data-categoria="${c.categoria}" class="w-full grid items-center gap-sm py-sm text-left" style="grid-template-columns:72px 1fr auto">
          <span class="font-body-sm font-semibold text-on-surface">${CATEGORIAS[c.categoria].nome}</span>
          <span><span class="block" style="height:10px;border-radius:0 4px 4px 0;background:${CATEGORIAS[c.categoria].cor};width:${c.valor ? Math.max(1.5, c.valor / maximo * 100) : 0}%"></span>
          <span class="block font-body-sm text-[12px] text-on-surface-variant mt-xs">${cartas(c.cartas)}</span></span>
          <span class="font-body-sm text-on-surface text-right" style="font-variant-numeric:tabular-nums">${formatarEUR(c.valor)}</span>
        </button>`).join(""))}

      ${painel("Evolução do valor", `<div id="grafico-portefolio"></div>`, `
        <div class="flex gap-xs">${[[30, "30 d"], [90, "90 d"], [365, "1 ano"]].map(([n, t]) => `
          <button data-dias="${n}" aria-pressed="${n === diasPortefolio}" class="px-sm py-xs rounded-lg font-body-sm text-[13px] ${n === diasPortefolio ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface"}">${t}</button>`).join("")}</div>`)}

      ${painel("Por jogo", r.jogos.map(j => `
        <div class="flex justify-between gap-md py-sm font-body-sm"><span class="text-on-surface">${JOGOS[j.jogo]} <span class="text-on-surface-variant">· ${cartas(j.cartas)}</span></span>
        <span style="font-variant-numeric:tabular-nums">${formatarEUR(j.valor)} <span class="text-on-surface-variant">· ${r.valor ? pct(j.valor / r.valor * 100) : "—"}</span></span></div>`).join("") || `<p class="font-body-sm text-outline">Só tens cartas na coleção pessoal.</p>`)}

      ${painel("Cartas em movimento", `
        <p class="font-body-sm text-[12px] text-on-surface-variant mb-sm">Preço de mercado nos últimos ${diasPortefolio} dias, em cartas a partir de 1 €.</p>
        ${listaMovimentos("Mais valorizaram", d.movimentos.subidas)}
        ${listaMovimentos("Mais desvalorizaram", d.movimentos.descidas)}
        ${d.movimentos.subidas.length + d.movimentos.descidas.length ? "" : `<p class="font-body-sm text-outline">Ainda sem variações registadas. Precisa de pelo menos dois dias de preços.</p>`}`)}

      <div class="flex items-center justify-between gap-md mt-md">
        <p id="estado-precos" class="font-body-sm text-[13px] text-on-surface-variant">${d.precos_em ? `Preços de ${new Date(d.precos_em).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}` : "Preços ainda não atualizados"}</p>
        <button id="btn-atualizar" class="px-md py-sm rounded-lg bg-surface-container-high border border-white/10 font-body-sm text-on-surface whitespace-nowrap disabled:opacity-60">Atualizar preços</button>
      </div>
    </div>`;

  desenharGraficoLinha(document.getElementById("grafico-portefolio"), d.evolucao, "Valor do portefólio");
  ecra.querySelectorAll("[data-dias]").forEach(b => b.addEventListener("click", () => { diasPortefolio = Number(b.dataset.dias); mostrarPortefolio(); }));
  ecra.querySelectorAll("[data-categoria]").forEach(b => b.addEventListener("click", () =>
    mostrarInventario({ categoria: b.dataset.categoria, jogo: "todos", texto: "", atencao: false })));
  ecra.querySelectorAll("[data-exemplar]").forEach(b => b.addEventListener("click", () => mostrarFicha(b.dataset.exemplar, mostrarPortefolio)));
  document.getElementById("ver-atencao")?.addEventListener("click", () =>
    mostrarInventario({ categoria: "todas", jogo: "todos", texto: "", atencao: true }));
  document.getElementById("btn-atualizar").addEventListener("click", async e => {
    const estadoEl = document.getElementById("estado-precos");
    e.target.disabled = true;
    estadoEl.textContent = "A atualizar preços...";
    try{
      const res = await pedidoAPI("/api/atualizar", { method: "POST" });
      atualizarContadorAlertas();
      if(!estadoEl.isConnected) return; // entretanto mudou de ecrã
      if(res.falhas.length){
        estadoEl.textContent = `A fonte de ${res.falhas.map(j => JOGOS[j]).join(" e ")} não respondeu a tudo. Mantive os preços anteriores nessas cartas.`;
        e.target.disabled = false;
      }else mostrarPortefolio();
    }catch(err){
      estadoEl.textContent = "Não consegui atualizar os preços.";
      e.target.disabled = false;
    }
  });
}

function listaMovimentos(titulo, lista){
  if(!lista.length) return "";
  return `<h3 class="font-body-sm font-semibold text-on-surface mt-sm">${titulo}</h3>` + lista.map(m => `
    <button data-exemplar="${m.id}" class="w-full flex items-center justify-between gap-md py-sm text-left border-b border-white/5">
      <span class="min-w-0"><span class="block font-body-sm text-on-surface truncate">${escaparHTML(m.nome)}${m.foil ? " (foil)" : ""}</span>
      <span class="block font-body-sm text-[12px] text-on-surface-variant truncate">${formatarEUR(m.antes)} → ${formatarEUR(m.atual)}</span></span>
      ${iconeVariacao(m.variacao_pct)}
    </button>`).join("");
}
