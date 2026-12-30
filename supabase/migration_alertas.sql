-- Watchlist: preço-alvo e data de revisão por exemplar, alertas e
-- subscrições de notificações push. Só acrescenta; pode correr mais de uma vez.
alter table exemplares
  add column if not exists preco_alvo_eur numeric check (preco_alvo_eur > 0),
  add column if not exists data_revisao date;

-- Um alerta fica ativo enquanto a condição se mantiver. Dispensar esconde-o
-- sem o desativar, para não voltar a disparar pela mesma razão.
create table if not exists alertas (
  id uuid primary key default gen_random_uuid(),
  exemplar_id uuid not null references exemplares(id) on delete cascade,
  tipo text not null check (tipo in ('alvo', 'revisao', 'variacao', 'queda', 'categoria')),
  dados jsonb not null default '{}',
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  notificado_em timestamptz,
  dispensado_em timestamptz
);
create unique index if not exists idx_alertas_ativo on alertas(exemplar_id, tipo) where ativo;

create table if not exists subscricoes_push (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now()
);

alter table alertas enable row level security;
alter table subscricoes_push enable row level security;
grant all on alertas, subscricoes_push to service_role;
