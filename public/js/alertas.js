/* =========================================================
   ALERTAS — o que precisa de atenção, cartas acompanhadas
   (preço-alvo e data de revisão) e notificações no telemóvel.
   ========================================================= */
const ICONES_ALERTA = { alvo: "flag", revisao: "event", variacao: "swap_vert", queda: "trending_down", categoria: "sell" };

function pintarContadorAlertas(n){
  const el = document.getElementById("contador-alertas");
  el.textContent = n > 99 ? "99+" : n;
  el.classList.toggle("hidden", !n);
}

async function atualizarContadorAlertas(){
  try{ pintarContadorAlertas((await pedidoAPI("/api/alertas")).alertas.length); }catch{ /* o contador é acessório */ }
}

async function mostrarAlertas(){
  marcarNavAtiva("alertas");
  definirAcoesCabecalho("");
  const vez = navegacao;
  ecra.innerHTML = `<div class="text-center text-outline font-body-sm mt-xl">A carregar...</div>`;
  let d;
  try{
    d = await pedidoAPI("/api/alertas");
  }catch(e){
    if(vez === navegacao && e.message !== "sessao-invalida") ecra.innerHTML = `<div class="text-center text-error font-body-sm mt-xl px-md">Não consegui carregar os alertas.</div>`;
    return;
  }
  if(vez !== navegacao) return;
  pintarContadorAlertas(d.alertas.length);

  const progresso = i => {
    const base = Number(i.valor_inicial_eur ?? i.valor_unitario), alvo = Number(i.preco_alvo_eur);
    if(i.preco_alvo_eur == null || i.valor_unitario == null) return -1;
    if(i.valor_unitario >= alvo) return 1;
    return alvo > base ? Math.max(0, (i.valor_unitario - base) / (alvo - base)) : 0;
  };
  const acompanhadas = d.acompanhadas.sort((a, b) => progresso(b) - progresso(a) || a.nome.localeCompare(b.nome, "pt"));

  ecra.innerHTML = `
    <div class="px-md mt-md pb-md">
      <section id="painel-push" class="glass-panel rounded-xl p-md"></section>

      <h2 class="font-headline-md text-[18px] text-on-surface mt-lg mb-sm">Para veres${d.alertas.length ? ` (${d.alertas.length})` : ""}</h2>
      <div class="flex flex-col gap-sm">${d.alertas.map(linhaAlerta).join("") || `<p class="font-body-sm text-outline">Nada a precisar de atenção.</p>`}</div>

      <h2 class="font-headline-md text-[18px] text-on-surface mt-lg mb-sm">A acompanhar${acompanhadas.length ? ` (${acompanhadas.length})` : ""}</h2>
      ${d.sem_objetivo ? `
      <div class="glass-panel rounded-xl p-md mb-sm">
        <p class="font-body-sm text-on-surface">${d.sem_objetivo === 1 ? "1 carta Watch ainda não tem" : `${d.sem_objetivo} cartas Watch ainda não têm`} preço-alvo nem data de revisão.</p>
        <button id="btn-objetivo" class="mt-sm w-full py-sm px-md rounded-lg bg-surface-container-high border border-white/10 font-body-sm text-on-surface disabled:opacity-60">Definir +50% e revisão daqui a 6 meses</button>
        <p id="erro-objetivo" role="alert" class="font-body-sm text-error mt-sm empty:hidden"></p>
      </div>` : ""}
      <div class="flex flex-col gap-sm">${acompanhadas.map(i => linhaAcompanhada(i, progresso(i))).join("")}</div>
      ${acompanhadas.length || d.sem_objetivo ? "" : `<p class="font-body-sm text-outline">Abre uma carta no Inventário e define um preço-alvo ou uma data de revisão.</p>`}

      <details class="mt-lg">
        <summary class="font-body-sm text-outline cursor-pointer">Quando é que recebo um alerta?</summary>
        <ul class="font-body-sm text-on-surface-variant mt-sm list-disc pl-md">
          <li>A carta chega ao preço-alvo ou à data de revisão.</li>
          <li>O preço muda 15% ou mais entre atualizações.</li>
          <li>A carta perde 20% ou mais face ao valor inicial.</li>
          <li>Uma carta em Sell valoriza 20% ou mais face ao valor inicial.</li>
        </ul>
        <p class="font-body-sm text-on-surface-variant mt-sm">Nas três últimas, só com diferenças de pelo menos 1 €. Cartas da Collection ou com avaliação manual só avisam pelo preço-alvo e pela data.</p>
      </details>
    </div>`;

  ecra.querySelectorAll("[data-exemplar]").forEach(b => b.addEventListener("click", () => mostrarFicha(b.dataset.exemplar, mostrarAlertas)));
  ecra.querySelectorAll("[data-dispensar]").forEach(b => b.addEventListener("click", async () => {
    b.disabled = true;
    try{
      await pedidoAPI("/api/alertas", { method: "PATCH", body: JSON.stringify({ id: b.dataset.dispensar }) });
      if(b.isConnected) mostrarAlertas();
    }catch{ b.disabled = false; }
  }));
  document.getElementById("btn-objetivo")?.addEventListener("click", async e => {
    e.target.disabled = true;
    try{
      await pedidoAPI("/api/alertas", { method: "POST" });
      if(e.target.isConnected) mostrarAlertas();
    }catch(err){
      e.target.disabled = false;
      if(err.message !== "sessao-invalida") document.getElementById("erro-objetivo").textContent = err.message;
    }
  });
  pintarPainelPush(d.chave_push);
}

function linhaAlerta(a){
  return `
    <div class="glass-panel rounded-xl flex items-center">
      <button data-exemplar="${a.exemplar_id}" class="flex-grow min-w-0 p-md flex items-center gap-md text-left">
        <span class="material-symbols-outlined text-primary" aria-hidden="true">${ICONES_ALERTA[a.tipo]}</span>
        <span class="min-w-0">
          <span class="block font-body-sm font-semibold text-on-surface truncate">${escaparHTML(a.carta.nome)}${a.carta.foil ? ` (${nomeFoil(a.carta.jogo).toLowerCase()})` : ""}</span>
          <span class="block font-body-sm text-[13px] text-on-surface-variant">${escaparHTML(a.texto)}</span>
        </span>
      </button>
      <button data-dispensar="${a.id}" aria-label="Dispensar alerta de ${escaparHTML(a.carta.nome)}" class="material-symbols-outlined text-outline p-md flex-shrink-0 disabled:opacity-60">close</button>
    </div>`;
}

function linhaAcompanhada(i, p){
  const falta = i.preco_alvo_eur != null && i.valor_unitario > 0 ? (i.preco_alvo_eur / i.valor_unitario - 1) * 100 : null;
  return `
    <button data-exemplar="${i.id}" class="glass-panel rounded-xl p-md text-left w-full">
      <span class="flex items-center justify-between gap-sm">
        <span class="font-body-sm font-semibold text-on-surface truncate">${escaparHTML(i.nome)}${i.foil ? ` (${nomeFoil(i.jogo).toLowerCase()})` : ""}</span>${etiquetaCategoria(i.categoria)}
      </span>
      ${i.preco_alvo_eur != null ? `
      <span class="flex justify-between gap-sm font-body-sm text-[13px] mt-xs" style="font-variant-numeric:tabular-nums">
        <span class="text-on-surface">${formatarEUR(i.valor_unitario)}</span><span class="text-on-surface-variant">alvo ${formatarEUR(i.preco_alvo_eur)}</span>
      </span>
      <span class="block bg-surface-container-highest mt-xs" style="height:6px;border-radius:3px"><span class="block bg-primary" style="height:6px;border-radius:3px;width:${Math.max(0, p) * 100}%"></span></span>` : ""}
      <span class="block font-body-sm text-[12px] text-on-surface-variant mt-xs">${[
        falta !== null && (falta > 0 ? `Faltam ${falta.toFixed(1).replace(".", ",")}%` : "Alvo atingido"),
        i.data_revisao && `Rever a ${formatarData(i.data_revisao)}`,
      ].filter(Boolean).join(" · ")}</span>
    </button>`;
}

/* ---------- notificações push ---------- */
const suportaPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function chaveEmBytes(base64url){
  const b = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, c => c.charCodeAt(0));
}

const guardarSubscricao = s => pedidoAPI("/api/notificar", { method: "POST", body: JSON.stringify({ subscricao: s.toJSON() }) });

async function pintarPainelPush(chave, mensagem = ""){
  const el = document.getElementById("painel-push");
  if(!el) return;
  const pintar = (texto, botoes = "") => {
    el.innerHTML = `
      <div class="flex gap-md"><span class="material-symbols-outlined text-primary" aria-hidden="true">notifications</span>
      <div class="min-w-0 flex-grow"><h2 class="font-body-sm font-semibold text-on-surface">Notificações</h2>
      <p class="font-body-sm text-[13px] text-on-surface-variant">${texto}</p>
      <p id="push-estado" role="status" class="font-body-sm text-[13px] text-on-surface mt-xs empty:hidden">${escaparHTML(mensagem)}</p>
      ${botoes ? `<div class="flex flex-wrap gap-sm mt-sm">${botoes}</div>` : ""}</div></div>`;
  };
  const botao = (id, texto, principal) => `<button id="${id}" class="px-md py-sm rounded-lg font-body-sm disabled:opacity-60 ${principal ? "bg-primary text-on-primary" : "bg-surface-container-high border border-white/10 text-on-surface"}">${texto}</button>`;

  if(!suportaPush()) return pintar("No iPhone, só funcionam com a app no ecrã principal: no Safari, toca em Partilhar e depois em \"Adicionar ao ecrã principal\". Abre a app por esse ícone e volta aqui.");
  if(!chave) return pintar("Ainda não estão configuradas nesta versão da app.");
  if(Notification.permission === "denied") return pintar("Estão bloqueadas. Ativa-as nas Definições do iPhone, em Notificações, TCG Portfolio.");

  const registo = await navigator.serviceWorker.register("/sw.js").catch(() => null);
  const atual = await registo?.pushManager.getSubscription();
  if(!el.isConnected) return;
  // O telemóvel pode trocar de subscrição sozinho: guarda sempre a atual.
  if(atual) guardarSubscricao(atual).catch(() => {});

  const aoTocar = (id, acao) => document.getElementById(id).addEventListener("click", async e => {
    const estadoEl = document.getElementById("push-estado");
    e.target.disabled = true;
    try{ await acao(estadoEl); }
    catch(err){ if(err.message !== "sessao-invalida") estadoEl.textContent = err.message || "Não consegui."; }
    e.target.disabled = false;
  });

  if(!atual){
    pintar("Recebe um resumo de manhã, só quando houver alertas novos.", botao("push-ativar", "Ativar notificações", true));
    aoTocar("push-ativar", async estadoEl => {
      if(await Notification.requestPermission() !== "granted"){ estadoEl.textContent = "Sem autorização, não posso avisar-te."; return; }
      const r = await navigator.serviceWorker.ready;
      const nova = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chave) });
      await guardarSubscricao(nova);
      await pintarPainelPush(chave, "Notificações ativas.");
    });
    return;
  }
  pintar("Ativas neste dispositivo. Recebes um resumo de manhã, só quando houver alertas novos.", botao("push-teste", "Enviar teste") + botao("push-desativar", "Desativar"));
  aoTocar("push-teste", async estadoEl => {
    await guardarSubscricao(atual);
    await pedidoAPI("/api/notificar", { method: "POST", body: JSON.stringify({ teste: true }) });
    estadoEl.textContent = "Teste enviado. Deve chegar em segundos.";
  });
  aoTocar("push-desativar", async () => {
    await pedidoAPI("/api/notificar", { method: "DELETE", body: JSON.stringify({ endpoint: atual.endpoint }) });
    await atual.unsubscribe();
    await pintarPainelPush(chave, "Notificações desativadas.");
  });
}

navigator.serviceWorker?.addEventListener("message", e => {
  if(e.data === "abrir-alertas" && obterSessao()?.token) mostrarAlertas();
});
