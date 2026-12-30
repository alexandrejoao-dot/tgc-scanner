# CLAUDE.md

Contexto para o Claude Code (e outros LLMs) que trabalharem neste repositório.

## O que é este projeto

**TCG Portfolio** (antes TCG Scanner) é uma app pessoal, sem contas, para gerir um portefólio de cartas de **Pokémon** e **Magic: The Gathering** em euros (preços da Cardmarket): o que manter, acompanhar, vender e procurar.

Fases: 1) inventário, dashboard e histórico de preços (feita); 2) watchlist com preço-alvo, data de revisão e notificações no iPhone (feita); 3) fluxo de vendas e rentabilidade; 4) assistente de IA, com sugestões sempre sujeitas a aprovação; 5) scanner por fotografia. Cyberpunk 2077 entra quando houver fonte de preços.

Nasceu a partir de 4 mockups gerados no Stitch (`~/Projects/TGC/stitch_tcg_price_scanner/`) com um tema visual "Cyber-Scanner" (glassmorphism, tema escuro, acentos neon roxo/verde/azul). O ecrã de "scan por câmara" do mock original foi substituído por pesquisa manual de texto — reconhecimento de imagem está fora de âmbito da v1.

## Decisões que não se tocam sem confirmar com o utilizador

- **A API oficial da Cardmarket está fechada a novos pedidos.** Os preços vêm de duas fontes gratuitas que já os expõem em EUR (derivados da Cardmarket): **pokemontcg.io** (`lib/pokemontcg.js`, campo `cardmarket.prices`) e **Scryfall** (`lib/scryfall.js`, campo `prices.eur`). Antes de trocar de fonte, confirma com o utilizador.
- **Só Pokémon e Magic estão ativos.** Cyberpunk 2077 aparece em Definições como "futuramente"; não ligar sem fonte de preços. O utilizador não quer Yu-Gi-Oh!.
- **A app é sempre em EUR.** Não acrescentar escolha de moeda.
- **Uso pessoal, um único PIN de acesso partilhado** (`ACCESS_PIN` no ambiente, comparado diretamente em `lib/auth.js` — não é um PIN por utilizador nem está guardado em BD). Não introduzir contas/multi-utilizador sem alinhar primeiro — é uma mudança de arquitetura, não um ajuste pequeno.
- **O visual "Cyber-Scanner"** (paleta escura, `glass-panel`, tipografia Hanken Grotesk/Inter/JetBrains Mono) foi extraído fielmente dos mocks originais — não alterar sem pedido explícito.

## Regras do portefólio

Vivem todas em `lib/portefolio.js`, com testes em `test/` (`npm test`):

- Categorias: Diamond, Hold, Watch, Sell e Collection. **A Collection não entra no valor financeiro.**
- A avaliação manual prevalece sobre o preço de mercado.
- Estado abaixo de EX sem avaliação manual fica **fora dos totais** (o preço de mercado é de cartas em bom estado).
- `foil` em Pokémon significa reverse holo.
- `precos_historico` guarda um preço por carta+acabamento e por dia; `portefolio_historico` guarda o valor diário por categoria.

Alertas (`lib/alertas.js`): um alerta fica ativo enquanto a condição se mantiver; dispensar esconde-o sem o reabrir pela mesma razão. Os preços atualizam de madrugada, mas o push sai num cron à parte, de manhã, num único resumo. O `sw.js` não faz cache, de propósito.

## Arquitetura

```
public/                frontend estático (servido pela Vercel a partir daqui)
  index.html             casca da app: cabeçalho, #ecra (conteúdo dinâmico), nav inferior
  css/style.css          classes custom extraídas dos mocks (glass-panel, scan-line, toggle switch...)
  js/sessao.js           PIN de acesso, sessão em localStorage, helper pedidoAPI()
  js/app.js              navegação, pesquisa, detalhe da carta, definições
  js/portefolio.js       dashboard
  js/inventario.js       lista, ficha do exemplar e formulário partilhado
  js/alertas.js          alertas, cartas acompanhadas e notificações push
  sw.js                  service worker (só notificações)
  js/grafico.js          gráfico de linha em SVG

api/                   funções serverless (Node, Vercel Functions)
  entrar.js               POST verifica o ACCESS_PIN, emite token de sessão (JWT, 30 dias)
  pesquisar.js             GET ?jogo=pokemon|magic&q=... -> roteia para pokemontcg.io ou Scryfall
  carta.js                 GET ?jogo=...&id=... -> detalhe de uma carta
  inventario.js            GET/POST/PATCH/DELETE -> exemplares do inventário
  portefolio.js            GET ?dias=30|90|365 -> totais, evolução e movimentos
  atualizar.js             GET (cron diário, CRON_SECRET) / POST (botão) -> atualiza preços
  alertas.js               GET alertas e acompanhadas / PATCH dispensa / POST objetivo por omissão às Watch
  notificar.js             GET (cron da manhã) envia o resumo / POST e DELETE subscrição do dispositivo

lib/                   código partilhado
  supabase.js             cliente Supabase (service role — nunca exposto ao cliente)
  auth.js                 emitir/verificar token de sessão a partir do ACCESS_PIN
  pokemontcg.js            wrapper para api.pokemontcg.io/v2 — normaliza para a forma comum
  scryfall.js              wrapper para api.scryfall.com — normaliza para a mesma forma

  portefolio.js            regras de avaliação, totais e validação
  alertas.js               regras e textos dos alertas
  push.js                  envio de notificações (Web Push)
  precos.js                atualização de preços e fotografia diária

supabase/migration_portfolio.sql   tabelas atuais (exemplares, precos_historico, portefolio_historico)
supabase/migration_alertas.sql     preço-alvo, data de revisão, alertas e subscrições push
supabase/schema.sql                tabela antiga "colecao", já não usada pela app
```

Ambas as fontes de preço são normalizadas para a mesma forma (`{jogo, id, nome, set_nome, numero, raridade, imagem, preco_eur, preco_baixo_eur, preco_usd, variacao_pct}`) antes de chegarem ao frontend — o `js/app.js` não sabe (nem precisa saber) de onde veio cada carta.

## Configuração e desenvolvimento local

Ver o README para o passo a passo. Variáveis de ambiente em `.env.example`.

```bash
npm install
npx vercel dev   # corre o frontend estático + as funções serverless localmente
```
