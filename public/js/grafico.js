/* =========================================================
   GRÁFICO DE LINHA — uma série de valores em euros ao longo do tempo,
   com cursor (toque/rato/teclado) e tabela equivalente.
   pontos: [{ dia: "AAAA-MM-DD", valor: number }]
   ========================================================= */
function passoLimpo(intervalo, divisoes){
  const bruto = intervalo / divisoes;
  const base = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map(m => m * base).find(p => p >= bruto);
}

function desenharGraficoLinha(el, pontos, rotulo){
  if(pontos.length < 2){
    el.innerHTML = `<p class="font-body-sm text-outline py-md">${pontos.length
      ? `O histórico começou a ${formatarData(pontos[0].dia)}. O gráfico aparece a partir do segundo dia.`
      : "Ainda não há histórico."}</p>`;
    return;
  }

  const L = 340, A = 180, margem = { cima: 22, baixo: 24, esq: 52, dir: 10 };
  const valores = pontos.map(p => p.valor);
  let min = Math.min(...valores), max = Math.max(...valores);
  // Série quase plana: abre a escala para não transformar cêntimos em montanhas.
  const folga = Math.max((max - min) * 0.1, max * 0.02, 0.05);
  min = Math.max(0, min - folga); max += folga;
  const passo = passoLimpo(max - min, 3);
  min = Math.floor(min / passo) * passo; max = Math.ceil(max / passo) * passo;
  const marcas = [];
  for(let i = 0; min + i * passo <= max + passo / 2; i++) marcas.push(min + i * passo);

  const t = pontos.map(p => Date.parse(p.dia));
  const x = i => margem.esq + (t[i] - t[0]) / (t.at(-1) - t[0]) * (L - margem.esq - margem.dir);
  const y = v => margem.cima + (max - v) / (max - min) * (A - margem.cima - margem.baixo);
  const casas = passo < 1 ? 2 : 0;
  const eixo = v => v.toLocaleString("pt-PT", { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: "always" }) + " €";
  const diaCurto = dia => new Date(dia + "T12:00:00").toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
  const linha = pontos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join("");
  const ultimo = pontos.length - 1;

  el.innerHTML = `
    <div class="relative">
      <svg viewBox="0 0 ${L} ${A}" class="w-full block grafico" style="touch-action:pan-y" tabindex="0" role="img"
        aria-label="${escaparHTML(rotulo)}: de ${formatarEUR(valores[0])} em ${formatarData(pontos[0].dia)} para ${formatarEUR(valores[ultimo])} em ${formatarData(pontos[ultimo].dia)}">
        ${marcas.map(v => `
          <line x1="${margem.esq}" x2="${L - margem.dir}" y1="${y(v)}" y2="${y(v)}" stroke="#2d3449" stroke-width="1"/>
          <text x="${margem.esq - 6}" y="${y(v) + 3}" text-anchor="end" class="grafico-eixo">${eixo(v)}</text>`).join("")}
        <text x="${margem.esq}" y="${A - 6}" class="grafico-eixo">${diaCurto(pontos[0].dia)}</text>
        <text x="${L - margem.dir}" y="${A - 6}" text-anchor="end" class="grafico-eixo">${diaCurto(pontos[ultimo].dia)}</text>
        <path d="${linha}L${x(ultimo)},${y(min)}L${x(0)},${y(min)}Z" fill="#8b7cf6" opacity="0.1"/>
        <path d="${linha}" fill="none" stroke="#8b7cf6" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        <line class="cursor-linha" y1="${margem.cima}" y2="${A - margem.baixo}" stroke="#958da1" stroke-width="1" visibility="hidden"/>
        <circle class="cursor-ponto" r="4" cx="${x(ultimo)}" cy="${y(valores[ultimo])}" fill="#8b7cf6" stroke="#131b2e" stroke-width="2"/>
      </svg>
      <div class="cursor-caixa hidden absolute top-0 pointer-events-none bg-surface-container-highest rounded-lg px-sm py-xs font-body-sm text-[12px] whitespace-nowrap"></div>
    </div>
    <details class="mt-sm">
      <summary class="font-body-sm text-outline cursor-pointer">Ver valores</summary>
      <div class="max-h-48 overflow-y-auto mt-xs custom-scrollbar">
        <table class="w-full font-body-sm" style="font-variant-numeric:tabular-nums">
          ${[...pontos].reverse().map(p => `<tr class="border-t border-white/5"><td class="py-xs text-on-surface-variant">${formatarData(p.dia)}</td><td class="py-xs text-right">${formatarEUR(p.valor)}</td></tr>`).join("")}
        </table>
      </div>
    </details>
  `;

  const svg = el.querySelector("svg"), cursor = el.querySelector(".cursor-linha"),
        ponto = el.querySelector(".cursor-ponto"), caixa = el.querySelector(".cursor-caixa");
  let atual = ultimo;
  const mostrar = i => {
    atual = i;
    cursor.setAttribute("x1", x(i)); cursor.setAttribute("x2", x(i));
    cursor.setAttribute("visibility", "visible");
    ponto.setAttribute("cx", x(i)); ponto.setAttribute("cy", y(valores[i]));
    caixa.textContent = `${formatarData(pontos[i].dia)} · ${formatarEUR(valores[i])}`;
    caixa.classList.remove("hidden");
    const largura = svg.clientWidth, metade = caixa.offsetWidth / 2;
    const centro = x(i) / L * largura;
    caixa.style.left = Math.max(0, Math.min(largura - 2 * metade, centro - metade)) + "px";
  };
  const esconder = () => {
    atual = ultimo;
    cursor.setAttribute("visibility", "hidden");
    ponto.setAttribute("cx", x(ultimo)); ponto.setAttribute("cy", y(valores[ultimo]));
    caixa.classList.add("hidden");
  };
  const seguir = e => {
    const r = svg.getBoundingClientRect();
    const alvo = (e.clientX - r.left) / r.width * L;
    let melhor = 0;
    pontos.forEach((_, i) => { if(Math.abs(x(i) - alvo) < Math.abs(x(melhor) - alvo)) melhor = i; });
    mostrar(melhor);
  };
  svg.addEventListener("pointerdown", seguir);
  svg.addEventListener("pointermove", seguir);
  svg.addEventListener("pointerleave", esconder);
  svg.addEventListener("focus", () => mostrar(atual));
  svg.addEventListener("blur", esconder);
  svg.addEventListener("keydown", e => {
    if(e.key === "ArrowLeft") mostrar(Math.max(0, atual - 1));
    else if(e.key === "ArrowRight") mostrar(Math.min(ultimo, atual + 1));
    else return;
    e.preventDefault();
  });
}
