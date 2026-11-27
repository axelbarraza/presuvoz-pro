-- ============================================================================
-- PresuVoz Pro — Esquema Multi-Tenant para Supabase (PostgreSQL + RLS)
-- Ejecutar en SQL Editor de Supabase antes de habilitar sb_url / sb_key.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Tabla de Talleres / Tenants
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  city text default '',
  whatsapp text default '',
  alias_pago text default '',
  currency text not null default 'ARS' check (currency in ('ARS', 'CLP', 'USD')),
  license_token text default '',
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Tabla de Presupuestos
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  tenant_slug text not null references public.tenants(slug) on update cascade on delete cascade,
  quote_number text not null,
  client_name text not null default 'Cliente',
  client_phone text default '',
  template text not null,
  params jsonb not null default '{}'::jsonb,
  bom_summary jsonb not null default '{}'::jsonb,
  total_amount numeric(14,2) not null default 0,
  currency text not null default 'ARS' check (currency in ('ARS', 'CLP', 'USD')),
  status text not null default 'borrador' check (status in ('borrador', 'enviado', 'aprobado', 'perdido')),
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Catálogo de Materiales y Costos por Tenant
create table if not exists public.materials_catalog (
  id uuid primary key default gen_random_uuid(),
  tenant_slug text not null references public.tenants(slug) on update cascade on delete cascade,
  key text not null,
  label text not null,
  unit text not null default 'unidad',
  unit_price numeric(14,2) not null default 0,
  currency text not null default 'ARS' check (currency in ('ARS', 'CLP', 'USD')),
  updated_at timestamptz not null default now(),
  unique (tenant_slug, key)
);

-- Índices de consulta rápida
create index if not exists idx_quotes_tenant_created on public.quotes (tenant_slug, created_at desc);
create index if not exists idx_quotes_tenant_status on public.quotes (tenant_slug, status);
create index if not exists idx_materials_tenant on public.materials_catalog (tenant_slug);

-- Función de actualización automática de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_tenants_updated_at on public.tenants;
create trigger trg_tenants_updated_at
  before update on public.tenants
  for each row execute function public.set_updated_at();

drop trigger if exists trg_quotes_updated_at on public.quotes;
create trigger trg_quotes_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_materials_updated_at on public.materials_catalog;
create trigger trg_materials_updated_at
  before update on public.materials_catalog
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Row Level Security (RLS)
-- Nota: PresuVoz Pro puede operar con autenticación JWT o en modo link de taller
-- usando filtro explícito por tenant_slug. Ajusta estas políticas si agregás Supabase Auth.
-- ============================================================================
alter table public.tenants enable row level security;
alter table public.quotes enable row level security;
alter table public.materials_catalog enable row level security;

-- Políticas para tenants
drop policy if exists "tenants_select_by_slug" on public.tenants;
create policy "tenants_select_by_slug"
  on public.tenants for select
  using (true);

drop policy if exists "tenants_upsert_self" on public.tenants;
create policy "tenants_upsert_self"
  on public.tenants for insert
  with check (char_length(slug) > 0);

drop policy if exists "tenants_update_self" on public.tenants;
create policy "tenants_update_self"
  on public.tenants for update
  using (char_length(slug) > 0)
  with check (char_length(slug) > 0);

-- Políticas para quotes (requiere tenant_slug no vacío y existente en tenants)
drop policy if exists "quotes_select_tenant" on public.quotes;
create policy "quotes_select_tenant"
  on public.quotes for select
  using (char_length(tenant_slug) > 0);

drop policy if exists "quotes_insert_tenant" on public.quotes;
create policy "quotes_insert_tenant"
  on public.quotes for insert
  with check (
    exists (select 1 from public.tenants t where t.slug = tenant_slug)
  );

drop policy if exists "quotes_update_tenant" on public.quotes;
create policy "quotes_update_tenant"
  on public.quotes for update
  using (char_length(tenant_slug) > 0)
  with check (
    exists (select 1 from public.tenants t where t.slug = tenant_slug)
  );

drop policy if exists "quotes_delete_tenant" on public.quotes;
create policy "quotes_delete_tenant"
  on public.quotes for delete
  using (char_length(tenant_slug) > 0);

-- Políticas para materials_catalog
drop policy if exists "materials_select_tenant" on public.materials_catalog;
create policy "materials_select_tenant"
  on public.materials_catalog for select
  using (char_length(tenant_slug) > 0);

drop policy if exists "materials_write_tenant" on public.materials_catalog;
create policy "materials_write_tenant"
  on public.materials_catalog for all
  using (char_length(tenant_slug) > 0)
  with check (
    exists (select 1 from public.tenants t where t.slug = tenant_slug)
  );

-- 4. Tabla de Usuarios y Equipo del Taller
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  tenant_slug text not null references public.tenants(slug) on update cascade on delete cascade,
  email text not null,
  name text not null,
  role text not null default 'Vendedor' check (role in ('Admin', 'Vendedor', 'Taller')),
  password_hash text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_slug, email)
);

create index if not exists idx_app_users_tenant on public.app_users (tenant_slug);
create index if not exists idx_app_users_email on public.app_users (lower(email));

drop trigger if exists trg_app_users_updated_at on public.app_users;
create trigger trg_app_users_updated_at
  before update on public.app_users
  for each row execute function public.set_updated_at();

alter table public.app_users enable row level security;

drop policy if exists "app_users_select_tenant" on public.app_users;
create policy "app_users_select_tenant"
  on public.app_users for select
  using (char_length(tenant_slug) > 0);

drop policy if exists "app_users_insert_tenant" on public.app_users;
create policy "app_users_insert_tenant"
  on public.app_users for insert
  with check (
    exists (select 1 from public.tenants t where t.slug = tenant_slug)
  );

drop policy if exists "app_users_update_tenant" on public.app_users;
create policy "app_users_update_tenant"
  on public.app_users for update
  using (char_length(tenant_slug) > 0)
  with check (
    exists (select 1 from public.tenants t where t.slug = tenant_slug)
  );

drop policy if exists "app_users_delete_tenant" on public.app_users;
create policy "app_users_delete_tenant"
  on public.app_users for delete
  using (char_length(tenant_slug) > 0);
