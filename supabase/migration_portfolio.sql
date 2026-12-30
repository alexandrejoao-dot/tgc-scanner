-- Migração: TCG Scanner -> TCG Portfolio.
-- Só cria tabelas novas; a tabela antiga "colecao" não é alterada aqui.

-- Um registo por conjunto de exemplares iguais (mesma carta, acabamento,
-- idioma, estado, categoria...). Exemplares diferentes = registos diferentes.
create table if not exists exemplares (
  id uuid primary key default gen_random_uuid(),
  jogo text not null check (jogo in ('pokemon', 'magic', 'cyberpunk')),
  provider_id text,                 -- id na fonte de preços; null = sem fonte automática
  nome text not null,
  set_nome text not null default '',
  numero text not null default '',
  raridade text not null default '',
  variante text not null default '', -- ex.: Showcase, Borderless, 1st Edition
  ano smallint,
  imagem text not null default '',
  foil boolean not null default false, -- em Pokémon significa reverse holo
  idioma text not null default 'EN', -- '' = por confirmar
  estado text not null default 'NM' check (estado in ('', -- '' = por confirmar
    'MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO')),
  quantidade integer not null default 1 check (quantidade > 0),
  categoria text not null check (categoria in ('diamond', 'hold', 'watch', 'sell', 'collection')),
  preco_mercado_eur numeric check (preco_mercado_eur >= 0),
  preco_estimado boolean not null default false, -- convertido de USD
  preco_mercado_em timestamptz,
  avaliacao_manual_eur numeric check (avaliacao_manual_eur >= 0), -- prevalece sobre o mercado
  avaliacao_manual_em timestamptz,
  valor_inicial_eur numeric check (valor_inicial_eur >= 0),       -- referência à entrada, por unidade
  valor_inicial_em date,
  custo_aquisicao_eur numeric check (custo_aquisicao_eur >= 0),   -- por unidade
  notas text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_exemplares_carta on exemplares(jogo, provider_id, foil);

-- Preço de mercado diário por carta+acabamento (independente dos exemplares).
create table if not exists precos_historico (
  jogo text not null,
  provider_id text not null,
  foil boolean not null,
  dia date not null,
  preco_eur numeric not null check (preco_eur >= 0),
  primary key (jogo, provider_id, foil, dia)
);
create index if not exists idx_precos_historico_dia on precos_historico(dia);

-- Fotografia diária do valor de cada categoria.
create table if not exists portefolio_historico (
  dia date not null,
  categoria text not null check (categoria in ('diamond', 'hold', 'watch', 'sell', 'collection')),
  valor_eur numeric not null,
  cartas integer not null,
  primary key (dia, categoria)
);

-- Primeiro preço registado de cada carta desde uma data (base das variações).
create or replace function precos_referencia(desde date)
returns table (jogo text, provider_id text, foil boolean, dia date, preco_eur numeric)
language sql stable set search_path = public as $$
  select distinct on (h.jogo, h.provider_id, h.foil)
    h.jogo, h.provider_id, h.foil, h.dia, h.preco_eur
  from precos_historico h
  where h.dia >= desde
  order by h.jogo, h.provider_id, h.foil, h.dia;
$$;

-- Tal como em "colecao": RLS ligada e sem políticas, só o service role acede.
alter table exemplares enable row level security;
alter table precos_historico enable row level security;
alter table portefolio_historico enable row level security;
revoke all on function precos_referencia(date) from public, anon, authenticated;
grant all on exemplares, precos_historico, portefolio_historico to service_role;
grant execute on function precos_referencia(date) to service_role;
