-- ASLabel360 PRO AI 1.1.5 · SQL único · Ejecutar en el proyecto correcto.
-- AS Label360 PRO AI 1.0.3 · acceso mediante tabla y base de datos
-- Ejecutar el archivo completo en SQL Editor del mismo Supabase.
-- Conserva productos, datos, plantillas, lotes y perfiles ya registrados.

begin;

-- La cuenta de correo o Google se valida en Supabase Auth.
-- Esta tabla controla el acceso de la cuenta a AS Label360.
create table if not exists public.labelas360_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.labelas360_users enable row level security;
revoke all on table public.labelas360_users from public, anon, authenticated;
grant select on table public.labelas360_users to authenticated;

drop policy if exists labelas360_read_profile on public.labelas360_users;
create policy labelas360_read_profile on public.labelas360_users
for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.labelas360_sync_user_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $profile$
begin
  if new.email is not null and btrim(new.email) <> '' and not coalesce(new.is_anonymous, false) then
    insert into public.labelas360_users(user_id, email, display_name)
    values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name', ''), 160))
    on conflict (user_id) do update set email = excluded.email, display_name = excluded.display_name;
  end if;
  return new;
end
$profile$;

revoke all on function public.labelas360_sync_user_profile() from public, anon, authenticated;

drop trigger if exists labelas360_sync_user_profile on auth.users;
create trigger labelas360_sync_user_profile after insert or update of email, raw_user_meta_data on auth.users
for each row execute function public.labelas360_sync_user_profile();

insert into public.labelas360_users(user_id, email, display_name)
select u.id, u.email, left(coalesce(u.raw_user_meta_data ->> 'full_name',
  u.raw_user_meta_data ->> 'name', ''), 160)
from auth.users as u
where u.email is not null and btrim(u.email) <> '' and not coalesce(u.is_anonymous, false)
on conflict (user_id) do nothing;

create or replace function public.labelas360_has_access()
returns boolean
language sql stable
set search_path = ''
as $access$
  select exists (
    select 1 from public.labelas360_users
    where user_id = (select auth.uid()) and active
  )
$access$;

revoke all on function public.labelas360_has_access() from public, anon, authenticated;
grant execute on function public.labelas360_has_access() to authenticated;

create or replace function public.labelas360_design_is_valid(document jsonb)
returns boolean
language plpgsql
immutable
strict
set search_path = ''
as $fn$
declare
  item jsonb;
  kind text;
  counter_count integer := 0;
  endpoint numeric;
  field text;
begin
  if jsonb_typeof(document) is distinct from 'object'
     or jsonb_typeof(document -> 'w') is distinct from 'number'
     or jsonb_typeof(document -> 'h') is distinct from 'number'
     or jsonb_typeof(document -> 'objects') is distinct from 'array'
     or octet_length(document::text) > 3000000 then
    return false;
  end if;
  if (document ->> 'w')::numeric not between 5 and 500
     or (document ->> 'h')::numeric not between 5 and 500
     or jsonb_array_length(document -> 'objects') > 100 then
    return false;
  end if;

  for item in select value from jsonb_array_elements(document -> 'objects') loop
    kind := item ->> 'type';
    if kind is null or kind not in ('text', 'barcode', 'qr', 'logo', 'shape', 'image', 'counter') then
      return false;
    end if;
    if item ? 'codeDisplay' and coalesce(item ->> 'codeDisplay', '') not in ('symbol', 'both', 'value') then
      return false;
    end if;
    foreach field in array array['x', 'y', 'w', 'h'] loop
      if jsonb_typeof(item -> field) is distinct from 'number' then
        return false;
      end if;
    end loop;
    if (item ->> 'w')::numeric <= 0 or (item ->> 'h')::numeric <= 0 then
      return false;
    end if;
    if kind = 'counter' then
      counter_count := counter_count + 1;
      if counter_count > 1 then
        return false;
      end if;
      foreach field in array array['counterStart', 'counterEnd'] loop
        if jsonb_typeof(item -> field) is distinct from 'number' then
          return false;
        end if;
        endpoint := (item ->> field)::numeric;
        if endpoint < 0 or endpoint > 9007199254740991 or endpoint <> trunc(endpoint) then
          return false;
        end if;
      end loop;
    end if;
  end loop;
  return true;
end
$fn$;

create table if not exists public.labelas360_products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sku text not null check (sku = btrim(sku) and char_length(sku) between 1 and 128),
  name text not null check (char_length(btrim(name)) between 1 and 240),
  barcode text not null default '' check (char_length(barcode) <= 256),
  qr text not null default '' check (octet_length(qr) <= 750),
  price numeric(14,2) not null default 0 check (price between 0 and 999999999999.99),
  stock numeric(16,3) not null default 0 check (stock between 0 and 9999999999999.999),
  min numeric(16,3) not null default 0 check (min between 0 and 9999999999999.999),
  copies integer not null default 1 check (copies between 0 and 2000),
  warehouse text not null default 'Principal' check (char_length(warehouse) <= 120),
  location text not null default '' check (char_length(location) <= 120),
  lot text not null default '' check (char_length(lot) <= 120),
  expiry date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, sku),
  unique (owner_id, id)
);

create table if not exists public.labelas360_movements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null,
  request_id uuid not null,
  sku text not null,
  delta numeric(16,3) not null check (delta <> 0),
  stock_after numeric(16,3) not null check (stock_after >= 0),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (owner_id, request_id),
  foreign key (owner_id, product_id) references public.labelas360_products(owner_id, id)
);

create table if not exists public.labelas360_designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  is_template boolean not null default false,
  design jsonb not null check (public.labelas360_design_is_valid(design)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.labelas360_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  kind text not null default 'manual' check (
    kind in ('manual', 'xlsx', 'csv', 'tsv', 'json', 'sqlite', 'rest', 'supabase', 'inventory')
  ),
  revision integer not null default 0 check (revision >= 0),
  row_count integer not null default 0 check (row_count between 0 and 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id)
);

create table if not exists public.labelas360_source_rows (
  owner_id uuid not null,
  source_id uuid not null,
  ordinal integer not null check (ordinal between 1 and 50000),
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  primary key (source_id, ordinal),
  foreign key (owner_id, source_id) references public.labelas360_sources(owner_id, id) on delete cascade
);

create table if not exists public.labelas360_print_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  request_hash bytea not null check (octet_length(request_hash) = 32),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  design jsonb not null check (public.labelas360_design_is_valid(design)),
  paper jsonb not null default '{}' check (jsonb_typeof(paper) = 'object' and octet_length(paper::text) <= 10000),
  total_labels integer not null check (total_labels between 1 and 2000),
  counter_start bigint,
  counter_end bigint,
  status text not null default 'prepared' check (status in ('prepared', 'sent_to_print', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, request_id),
  unique (owner_id, id),
  check (case when counter_start is null or counter_end is null
       then counter_start is null and counter_end is null
       else counter_start >= 0 and counter_end - counter_start + 1 = total_labels end)
);

create table if not exists public.labelas360_print_labels (
  owner_id uuid not null,
  job_id uuid not null,
  ordinal integer not null check (ordinal between 1 and 2000),
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  counter_value bigint,
  counter_text text,
  primary key (job_id, ordinal),
  foreign key (owner_id, job_id) references public.labelas360_print_jobs(owner_id, id) on delete cascade
);

create index if not exists labelas360_movements_owner_date_idx
  on public.labelas360_movements(owner_id, created_at desc, id);
create index if not exists labelas360_movements_product_idx
  on public.labelas360_movements(owner_id, product_id, created_at desc, id);
create index if not exists labelas360_designs_owner_date_idx
  on public.labelas360_designs(owner_id, updated_at desc, id);
create index if not exists labelas360_jobs_owner_date_idx
  on public.labelas360_print_jobs(owner_id, created_at desc, id);

create or replace view public.labelas360_print_records
with (security_invoker = true)
as
select
  p.sku as "SKU",
  p.name as "Nombre",
  coalesce(nullif(p.barcode, ''), p.sku) as "Barras",
  coalesce(nullif(p.qr, ''), p.sku) as "QR",
  p.copies as "Copias",
  p.price as "Precio",
  p.stock as "Stock",
  p.min as "StockMinimo",
  p.warehouse as "Bodega",
  p.location as "Ubicacion",
  p.lot as "Lote",
  p.expiry as "Vencimiento",
  p.id
from public.labelas360_products as p
where p.active;

create or replace function public.labelas360_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  new.updated_at := now();
  return new;
end
$fn$;

-- Todas las filas quedan bajo el usuario de Supabase Auth que las creó.
do $block$
declare
  relation text;
begin
  foreach relation in array array[
    'labelas360_products', 'labelas360_movements', 'labelas360_designs',
    'labelas360_sources', 'labelas360_source_rows', 'labelas360_print_jobs', 'labelas360_print_labels'
  ] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated', relation);
    execute format('grant select on table public.%I to authenticated', relation);
    execute format('drop policy if exists labelas360_active_account on public.%I', relation);
    execute format(
      'create policy labelas360_active_account on public.%I as restrictive for all to authenticated using ((select public.labelas360_has_access())) with check ((select public.labelas360_has_access()))',
      relation
    );
    execute format('drop policy if exists labelas360_read_own on public.%I', relation);
    execute format(
      'create policy labelas360_read_own on public.%I for select to authenticated using (owner_id = (select auth.uid()))',
      relation
    );
  end loop;
  foreach relation in array array['labelas360_products', 'labelas360_designs', 'labelas360_sources'] loop
    execute format('drop policy if exists labelas360_insert_own on public.%I', relation);
    execute format(
      'create policy labelas360_insert_own on public.%I for insert to authenticated with check (owner_id = (select auth.uid()))',
      relation
    );
    execute format('drop policy if exists labelas360_update_own on public.%I', relation);
    execute format(
      'create policy labelas360_update_own on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))',
      relation
    );
  end loop;
  foreach relation in array array['labelas360_designs', 'labelas360_sources'] loop
    execute format('drop policy if exists labelas360_delete_own on public.%I', relation);
    execute format(
      'create policy labelas360_delete_own on public.%I for delete to authenticated using (owner_id = (select auth.uid()))',
      relation
    );
  end loop;
  foreach relation in array array['labelas360_products', 'labelas360_designs', 'labelas360_sources', 'labelas360_print_jobs'] loop
    execute format('drop trigger if exists labelas360_touch on public.%I', relation);
    execute format(
      'create trigger labelas360_touch before update on public.%I for each row execute function public.labelas360_touch_updated_at()',
      relation
    );
  end loop;
end
$block$;

revoke all on table public.labelas360_print_records from public, anon, authenticated;
grant select on table public.labelas360_print_records to authenticated;

grant insert (sku, name, barcode, qr, price, min, copies, warehouse, location, lot, expiry, active),
      update (sku, name, barcode, qr, price, min, copies, warehouse, location, lot, expiry, active)
on table public.labelas360_products to authenticated;
grant insert (name, is_template, design), update (name, is_template, design), delete
on table public.labelas360_designs to authenticated;
grant insert (name, kind), update (name, kind), delete
on table public.labelas360_sources to authenticated;

create or replace function public.labelas360_record_movement(
  p_request_id uuid, p_product_id uuid, p_delta numeric, p_note text default ''
)
returns public.labelas360_movements
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  caller uuid := auth.uid();
  moved public.labelas360_movements;
  product public.labelas360_products;
  movement_note text := coalesce(p_note, '');
begin
  if caller is null or not public.labelas360_has_access() then
    raise exception using errcode = '42501', message = 'Tu cuenta debe estar activa en labelas360_users.';
  end if;
  if p_request_id is null or p_product_id is null or p_delta is null or p_delta = 0
     or abs(p_delta) > 9999999999999.999 or p_delta <> round(p_delta, 3)
     or char_length(movement_note) > 500 then
    raise exception using errcode = '22023', message = 'Movimiento inválido. Usa hasta tres decimales y una nota de hasta 500 caracteres.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('labelas360/movement/' || caller::text || '/' || p_request_id::text, 0));
  select m.* into moved from public.labelas360_movements as m
  where m.owner_id = caller and m.request_id = p_request_id;
  if found then
    if moved.product_id <> p_product_id or moved.delta <> p_delta or moved.note <> movement_note then
      raise exception using errcode = '23505', message = 'El request_id ya corresponde a otro movimiento.';
    end if;
    return moved;
  end if;

  select p.* into product from public.labelas360_products as p
  where p.owner_id = caller and p.id = p_product_id and p.active
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Producto activo no encontrado.';
  end if;
  if product.stock + p_delta < 0 then
    raise exception using errcode = '23514', message = 'Stock insuficiente para registrar la salida.';
  end if;
  if product.stock + p_delta > 9999999999999.999 then
    raise exception using errcode = '22023', message = 'El saldo supera el máximo del inventario.';
  end if;

  update public.labelas360_products set stock = stock + p_delta
  where owner_id = caller and id = p_product_id
  returning * into product;
  insert into public.labelas360_movements(owner_id, product_id, request_id, sku, delta, stock_after, note)
  values (caller, p_product_id, p_request_id, product.sku, p_delta, product.stock, movement_note)
  returning * into moved;
  return moved;
end
$fn$;

create or replace function public.labelas360_replace_source_rows(
  p_source_id uuid, p_expected_revision integer, p_records jsonb
)
returns public.labelas360_sources
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  caller uuid := auth.uid();
  source public.labelas360_sources;
begin
  if caller is null or not public.labelas360_has_access() then
    raise exception using errcode = '42501', message = 'Tu cuenta debe estar activa en labelas360_users.';
  end if;
  if p_expected_revision is null or p_expected_revision < 0
     or jsonb_typeof(p_records) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Indica la revisión de la fuente y un arreglo de registros.';
  end if;
  if jsonb_array_length(p_records) > 50000 or octet_length(p_records::text) > 4700000
     or exists (select 1 from jsonb_array_elements(p_records) as r(value) where jsonb_typeof(r.value) <> 'object') then
    raise exception using errcode = '22023', message = 'La importación admite hasta 50.000 registros con columnas.';
  end if;

  select s.* into source from public.labelas360_sources as s
  where s.owner_id = caller and s.id = p_source_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Base de datos no encontrada.';
  end if;
  if source.revision <> p_expected_revision then
    raise exception using errcode = '23505', message = 'La base cambió. Consulta su revisión actual y vuelve a importar si corresponde.';
  end if;

  delete from public.labelas360_source_rows where owner_id = caller and source_id = p_source_id;
  insert into public.labelas360_source_rows(owner_id, source_id, ordinal, record)
  select caller, p_source_id, r.ordinality::integer, r.value
  from jsonb_array_elements(p_records) with ordinality as r(value, ordinality);

  update public.labelas360_sources set revision = revision + 1, row_count = jsonb_array_length(p_records)
  where owner_id = caller and id = p_source_id returning * into source;
  return source;
end
$fn$;

create or replace function public.labelas360_create_print_job(
  p_request_id uuid, p_name text, p_design jsonb, p_paper jsonb, p_groups jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  caller uuid := auth.uid();
  job public.labelas360_print_jobs;
  counter jsonb;
  from_number bigint;
  to_number bigint;
  total integer := 0;
  group_count integer;
  label_group jsonb;
  copies numeric;
  expanded_bytes bigint := 0;
  fingerprint bytea;
begin
  if caller is null or not public.labelas360_has_access() then
    raise exception using errcode = '42501', message = 'Tu cuenta debe estar activa en labelas360_users.';
  end if;
  if p_request_id is null or p_name is null or char_length(btrim(p_name)) not between 1 and 160
     or public.labelas360_design_is_valid(p_design) is distinct from true
     or jsonb_typeof(p_paper) is distinct from 'object' or octet_length(p_paper::text) > 10000
     or jsonb_typeof(p_groups) is distinct from 'array' or octet_length(p_groups::text) > 3500000 then
    raise exception using errcode = '22023', message = 'Revisa el nombre, el diseño, el papel y los registros del lote.';
  end if;
  group_count := jsonb_array_length(p_groups);
  if group_count not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'El lote debe contener entre 1 y 2.000 grupos de registros.';
  end if;

  select value into counter from jsonb_array_elements(p_design -> 'objects') where value ->> 'type' = 'counter';
  if found then
    from_number := (counter ->> 'counterStart')::numeric::bigint;
    to_number := (counter ->> 'counterEnd')::numeric::bigint;
    if to_number < from_number or to_number - from_number + 1 > 2000 then
      raise exception using errcode = '22023', message = 'El rango del contador debe generar de 1 a 2.000 etiquetas.';
    end if;
  end if;

  for label_group in select value from jsonb_array_elements(p_groups) loop
    if jsonb_typeof(label_group -> 'record') is distinct from 'object'
       or (label_group ? 'copies' and jsonb_typeof(label_group -> 'copies') is distinct from 'number') then
      raise exception using errcode = '22023', message = 'Cada grupo requiere un registro y una cantidad entera de copias.';
    end if;
    copies := coalesce((label_group ->> 'copies')::numeric, 1);
    if copies <> trunc(copies) or copies not between 0 and 2000 then
      raise exception using errcode = '22023', message = 'Las copias del registro deben ser un entero de 0 a 2.000.';
    end if;
    total := total + copies::integer;
    expanded_bytes := expanded_bytes + octet_length((label_group -> 'record')::text)::bigint *
      case when from_number is not null and group_count = 1 then to_number - from_number + 1 else copies::integer end;
  end loop;

  if from_number is not null and group_count = 1 then
    total := (to_number - from_number + 1)::integer;
  end if;
  if total not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'El lote debe generar entre 1 y 2.000 etiquetas.';
  end if;
  if expanded_bytes > 8000000 then
    raise exception using errcode = '22023', message = 'Los registros del lote ocupan demasiado espacio. Reduce las columnas o divide el lote.';
  end if;
  if from_number is not null and total <> to_number - from_number + 1 then
    raise exception using errcode = '22023', message = format('El contador requiere %s etiquetas y el lote tiene %s.', to_number - from_number + 1, total);
  end if;

  fingerprint := sha256(convert_to(jsonb_build_array(btrim(p_name), p_design, p_paper, p_groups)::text, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('labelas360/print/' || caller::text || '/' || p_request_id::text, 0));
  select j.* into job from public.labelas360_print_jobs as j
  where j.owner_id = caller and j.request_id = p_request_id;
  if found then
    if job.request_hash <> fingerprint then
      raise exception using errcode = '23505', message = 'El request_id ya corresponde a otro lote.';
    end if;
  else
    insert into public.labelas360_print_jobs(
      owner_id, request_id, request_hash, name, design, paper, total_labels, counter_start, counter_end
    ) values (caller, p_request_id, fingerprint, btrim(p_name), p_design, p_paper, total, from_number, to_number)
    returning * into job;

    insert into public.labelas360_print_labels(owner_id, job_id, ordinal, record, counter_value, counter_text)
    select caller, job.id, expanded.ordinal::integer, expanded.record, from_number + expanded.ordinal - 1,
           case when from_number is not null then (from_number + expanded.ordinal - 1)::text || ' de ' || to_number::text end
    from (
      select row_number() over (order by grp.position, copy.number) as ordinal, grp.value -> 'record' as record
      from jsonb_array_elements(p_groups) with ordinality as grp(value, position)
      cross join lateral generate_series(1, case
        when from_number is not null and group_count = 1 then total
        else coalesce((grp.value ->> 'copies')::numeric::integer, 1)
      end) as copy(number)
    ) as expanded;
  end if;

  return to_jsonb(job) - 'owner_id' - 'request_hash';
end
$fn$;

create or replace function public.labelas360_set_print_status(p_job_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  caller uuid := auth.uid();
  job public.labelas360_print_jobs;
begin
  if caller is null or not public.labelas360_has_access() then
    raise exception using errcode = '42501', message = 'Tu cuenta debe estar activa en labelas360_users.';
  end if;
  if p_status is null or p_status not in ('sent_to_print', 'cancelled') then
    raise exception using errcode = '22023', message = 'Usa sent_to_print o cancelled.';
  end if;
  select j.* into job from public.labelas360_print_jobs as j
  where j.owner_id = caller and j.id = p_job_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Lote no encontrado.';
  end if;
  if job.status = p_status then
    return to_jsonb(job) - 'owner_id' - 'request_hash';
  end if;
  if job.status <> 'prepared' then
    raise exception using errcode = '23505', message = 'Este lote ya tiene un estado final.';
  end if;
  update public.labelas360_print_jobs set status = p_status
  where owner_id = caller and id = p_job_id returning * into job;
  return to_jsonb(job) - 'owner_id' - 'request_hash';
end
$fn$;

revoke all on function public.labelas360_design_is_valid(jsonb),
  public.labelas360_touch_updated_at(),
  public.labelas360_record_movement(uuid, uuid, numeric, text),
  public.labelas360_replace_source_rows(uuid, integer, jsonb),
  public.labelas360_create_print_job(uuid, text, jsonb, jsonb, jsonb),
  public.labelas360_set_print_status(uuid, text)
from public, anon, authenticated;
grant execute on function public.labelas360_design_is_valid(jsonb),
  public.labelas360_record_movement(uuid, uuid, numeric, text),
  public.labelas360_replace_source_rows(uuid, integer, jsonb),
  public.labelas360_create_print_job(uuid, text, jsonb, jsonb, jsonb),
  public.labelas360_set_print_status(uuid, text)
to authenticated;

notify pgrst, 'reload schema';


-- Licencias, propietario y roles. No elimina datos existentes.
create table if not exists public.asl_administradores(email text primary key check(email=lower(trim(email))), activo boolean not null default true, creado timestamptz not null default now());
alter table public.asl_administradores enable row level security;
revoke all on public.asl_administradores from public, anon, authenticated;
insert into public.asl_administradores(email,activo) values ('aslabelpro@gmail.com',true) on conflict(email) do nothing;
create or replace function public.asl_is_admin(p_email text) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.asl_administradores where email=lower(trim(p_email)) and activo); $$;
revoke all on function public.asl_is_admin(text) from public,anon,authenticated;
grant execute on function public.asl_is_admin(text) to service_role;

create table if not exists public.asl_empresas(id uuid primary key default gen_random_uuid(), identificador text unique not null, nombre text not null, estado text not null default 'activa', creado timestamptz default now());
create table if not exists public.asl_usuarios(id uuid primary key references auth.users(id) on delete cascade, email text unique not null, nombre text not null, tipo text not null check(tipo in ('persona','empresa')), empresa_id uuid references public.asl_empresas(id), estado text not null default 'activo', creado timestamptz default now());
create table if not exists public.asl_planes(id uuid primary key default gen_random_uuid(), nombre text not null, dias int not null check(dias between 1 and 3650), usuarios int not null check(usuarios between 1 and 10000), dispositivos int not null check(dispositivos between 1 and 10000), estado text not null default 'activo');
create table if not exists public.asl_claves(id uuid primary key default gen_random_uuid(), huella text unique not null, plan text not null, emails text[] not null, empresa_id uuid references public.asl_empresas(id), dias int not null, usuarios int not null, dispositivos int not null, estado text not null default 'activa', inicio timestamptz, vence timestamptz, creado timestamptz default now());
create table if not exists public.asl_activaciones(id uuid primary key default gen_random_uuid(), licencia uuid not null references public.asl_claves(id), usuario uuid not null references public.asl_usuarios(id) on delete cascade, dispositivo text not null, estado text not null default 'activa', creado timestamptz default now());
create unique index if not exists asl_active_device on public.asl_activaciones(licencia,usuario,dispositivo) where estado='activa';
create table if not exists public.asl_auditoria(id bigint generated always as identity primary key, fecha timestamptz default now(), actor text not null, accion text not null, detalle text not null default '');
do $$ declare n text; begin foreach n in array array['asl_empresas','asl_usuarios','asl_planes','asl_claves','asl_activaciones','asl_auditoria'] loop execute format('alter table public.%I enable row level security',n); execute format('revoke all on public.%I from public, anon, authenticated',n); end loop; end $$;
-- Roles y autorizaciones de acceso. Solo el propietario puede otorgarlas o modificarlas.
create table if not exists public.asl_roles (
  id text primary key check(id ~ '^[a-z][a-z0-9_]{1,47}$'), nombre text not null,
  permisos text[] not null default '{}', sin_licencia boolean not null default false,
  sistema boolean not null default false, creado timestamptz not null default now(),
  check(permisos <@ array['usuarios','licencias','auditoria']::text[])
);
create table if not exists public.asl_roles_usuarios (
  email text primary key check(email=lower(trim(email))), rol text not null references public.asl_roles(id),
  activo boolean not null default true, creado timestamptz not null default now()
);
alter table public.asl_roles enable row level security;
alter table public.asl_roles_usuarios enable row level security;
revoke all on public.asl_roles,public.asl_roles_usuarios from public,anon,authenticated;
insert into public.asl_roles(id,nombre,permisos,sin_licencia,sistema) values
 ('propietario','Administrador general',array['usuarios','licencias','auditoria'],true,true),
 ('administrador','Administrador',array['usuarios','licencias','auditoria'],true,true),
 ('empresa','Empresa','{}',false,true),('usuario','Usuario','{}',false,true)
on conflict(id) do update set nombre=excluded.nombre,permisos=excluded.permisos,sin_licencia=excluded.sin_licencia,sistema=true;
insert into public.asl_roles_usuarios(email,rol,activo) values('aslabelpro@gmail.com','propietario',true)
on conflict(email) do update set rol='propietario',activo=true;
create or replace function public.asl_access_role(p_email text) returns jsonb language sql stable security definer set search_path='' as $$
select case when lower(trim(p_email))='aslabelpro@gmail.com' then jsonb_build_object('id','propietario','nombre','Administrador general','permisos',array['usuarios','licencias','auditoria'],'sin_licencia',true,'activo',true,'owner',true,'admin',true)
else jsonb_build_object('id',coalesce(r.id,case when u.tipo='empresa' then 'empresa' else 'usuario' end),'nombre',coalesce(r.nombre,case when u.tipo='empresa' then 'Empresa' else 'Usuario' end),'permisos',coalesce(r.permisos,'{}'::text[]),'sin_licencia',coalesce(r.sin_licencia,false),'activo',coalesce(g.activo,true) and coalesce(u.estado='activo',true) and (u.empresa_id is null or exists(select 1 from public.asl_empresas e where e.id=u.empresa_id and e.estado='activa')),'owner',false,'admin',coalesce(cardinality(r.permisos)>0,false)) end
from (select lower(trim(p_email)) email) x left join public.asl_roles_usuarios g on g.email=x.email left join public.asl_roles r on r.id=g.rol and r.id<>'propietario' left join public.asl_usuarios u on u.email=x.email;
$$;
revoke all on function public.asl_access_role(text) from public,anon,authenticated;
grant execute on function public.asl_access_role(text) to service_role;
create or replace function public.asl_is_admin(p_email text) returns boolean language sql stable security definer set search_path='' as $$ select coalesce((public.asl_access_role(p_email)->>'admin')::boolean and (public.asl_access_role(p_email)->>'activo')::boolean,false); $$;
create or replace function public.asl_license_status(p_uid uuid,p_device text) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('registered',u.id is not null,'email',u.email,'user',to_jsonb(u),'active',l.id is not null,'license',case when l.id is not null then jsonb_build_object('id',l.id,'plan',l.plan,'vence',l.vence,'usuarios',l.usuarios,'dispositivos',l.dispositivos) else null end)
from (select p_uid as id) x left join public.asl_usuarios u on u.id=x.id
left join lateral (select k.* from public.asl_claves k join public.asl_activaciones a on a.licencia=k.id where a.usuario=u.id and (p_device is null or a.dispositivo=p_device) and a.estado='activa' and k.estado='activa' and k.vence>now() and u.estado='activo' and u.email=any(k.emails) and u.empresa_id is not distinct from k.empresa_id and (u.empresa_id is null or exists(select 1 from public.asl_empresas e where e.id=u.empresa_id and e.estado='activa')) order by k.vence desc limit 1) l on true;
$$;
revoke all on function public.asl_license_status(uuid,text) from public,anon,authenticated;
-- Mantiene RLS de datos del diseñador y exige una licencia vigente.
create or replace function public.labelas360_has_access() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u cross join lateral (select public.asl_access_role(u.email) r) a
 where u.id=auth.uid() and u.email_confirmed_at is not null
 and (u.raw_app_meta_data->>'provider'='google' or coalesce(u.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')
 and (a.r->>'activo')::boolean and ((a.r->>'sin_licencia')::boolean or
 (coalesce((public.asl_license_status(u.id,null)->>'active')::boolean,false) and exists(select 1 from public.labelas360_users where user_id=u.id and active) and exists(select 1 from public.asl_usuarios where id=u.id and email=lower(u.email)))));
$$;
revoke all on function public.labelas360_has_access() from public,anon,authenticated;
grant execute on function public.labelas360_has_access() to authenticated;
create or replace function public.asl_license_rpc(p_uid uuid,p_email text,p_admin boolean,p_action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.asl_usuarios%rowtype; e public.asl_empresas%rowtype; pl public.asl_planes%rowtype; k public.asl_claves%rowtype; a public.asl_activaciones%rowtype; em text[]; v_id uuid; v_company uuid; v_device text:=p->>'device'; v_type text; v_name text; v_tax text; v_state text; v_table text; n int; result jsonb; rr jsonb; v_owner boolean; v_permission text; v_email text; v_role text; v_perms text[];
begin
 if p_uid is null or coalesce(p_email,'')='' then raise exception 'Sesión no válida'; end if;
 -- El email procede de una identidad Google validada por la Edge Function.
 if not exists(select 1 from auth.users au where au.id=p_uid and lower(au.email)=p_email and au.email_confirmed_at is not null and (au.raw_app_meta_data->>'provider'='google' or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) then raise exception 'Identidad no válida'; end if;
 perform pg_advisory_xact_lock(360115);
 rr:=public.asl_access_role(p_email); v_owner:=(rr->>'owner')::boolean; p_admin:=(rr->>'admin')::boolean;
 if not (rr->>'activo')::boolean then raise exception 'Cuenta o autorización bloqueada'; end if;
 if p_action='status' then
   if v_owner then insert into public.asl_usuarios(id,email,nombre,tipo) values(p_uid,p_email,'Administrador general','persona') on conflict do nothing; end if;
   if (rr->>'sin_licencia')::boolean then return jsonb_build_object('registered',true,'email',p_email,'admin',p_admin,'role',rr,'active',true,'license',jsonb_build_object('plan',rr->>'nombre','vence','2099-12-31T23:59:59Z','exenta',true)); end if;
   if coalesce(v_device,'') !~ '^[a-f0-9]{48}$' then raise exception 'Dispositivo inválido'; end if;
   return public.asl_license_status(p_uid,v_device)||jsonb_build_object('email',p_email,'admin',p_admin,'role',rr);
 end if;
 if left(p_action,5)='admin' then
   if not p_admin then raise exception 'Acceso reservado al administrador'; end if;
   if not (rr->>'sin_licencia')::boolean and (coalesce(v_device,'') !~ '^[a-f0-9]{48}$' or not coalesce((public.asl_license_status(p_uid,v_device)->>'active')::boolean,false)) then raise exception 'El rol requiere licencia vigente'; end if;
   v_permission:=case when p_action in ('adminRole','adminAssign') then 'owner' when p_action in ('adminPlan','adminIssue','adminRenew') then 'licencias' when p_action='adminState' then case when p->>'table' in ('Usuarios','Empresas') then 'usuarios' else 'licencias' end else null end;
   if not v_owner and (v_permission='owner' or (v_permission is not null and not (rr->'permisos' ? v_permission))) then raise exception 'No tienes permiso para esta operación'; end if;
 end if;
 if p_action='adminList' then return jsonb_build_object(
 'Usuarios',case when v_owner or (rr->'permisos' ? 'usuarios') or (rr->'permisos' ? 'licencias') then coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('rol',public.asl_access_role(t.email)->>'id')) from public.asl_usuarios t),'[]'::jsonb) else '[]'::jsonb end,
 'Empresas',case when v_owner or (rr->'permisos' ? 'usuarios') or (rr->'permisos' ? 'licencias') then coalesce((select jsonb_agg(to_jsonb(t)) from public.asl_empresas t),'[]'::jsonb) else '[]'::jsonb end,
 'Planes',case when v_owner or (rr->'permisos' ? 'licencias') then coalesce((select jsonb_agg(to_jsonb(t)) from public.asl_planes t),'[]'::jsonb) else '[]'::jsonb end,
 'Claves_Activacion',case when v_owner or (rr->'permisos' ? 'licencias') then coalesce((select jsonb_agg(to_jsonb(t)-'huella') from public.asl_claves t),'[]'::jsonb) else '[]'::jsonb end,
 'Activaciones',case when v_owner or (rr->'permisos' ? 'licencias') then coalesce((select jsonb_agg(to_jsonb(t)) from public.asl_activaciones t),'[]'::jsonb) else '[]'::jsonb end,
 'Auditoria',case when v_owner or (rr->'permisos' ? 'auditoria') then coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.asl_auditoria order by id desc limit 100)t),'[]'::jsonb) else '[]'::jsonb end,
 'Roles',case when v_owner then coalesce((select jsonb_agg(to_jsonb(t)) from public.asl_roles t),'[]'::jsonb) else '[]'::jsonb end,
 'Accesos',case when v_owner then coalesce((select jsonb_agg(to_jsonb(t)) from public.asl_roles_usuarios t),'[]'::jsonb) else '[]'::jsonb end,'miRol',rr); end if;
 if p_action='adminRole' then
   v_role:=lower(trim(coalesce(p->>'id','')));v_name:=left(trim(coalesce(p->>'nombre','')),120);
   if v_role !~ '^[a-z][a-z0-9_]{1,47}$' or v_name='' or exists(select 1 from public.asl_roles where id=v_role and sistema) then raise exception 'Rol inválido o reservado';end if;
   select coalesce(array_agg(distinct x),'{}'::text[]) into v_perms from jsonb_array_elements_text(coalesce(p->'permisos','[]'::jsonb)) x;
   if not (v_perms <@ array['usuarios','licencias','auditoria']::text[]) then raise exception 'Permisos inválidos';end if;
   insert into public.asl_roles(id,nombre,permisos,sin_licencia) values(v_role,v_name,v_perms,coalesce((p->>'sin_licencia')::boolean,false)) on conflict(id) do update set nombre=excluded.nombre,permisos=excluded.permisos,sin_licencia=excluded.sin_licencia;
   result:=jsonb_build_object('rol',v_role); 
 elsif p_action='adminAssign' then
   v_email:=lower(trim(coalesce(p->>'email','')));v_role:=p->>'rol';
   if length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or v_email='aslabelpro@gmail.com' or v_role is null or v_role='propietario' or not exists(select 1 from public.asl_roles where id=v_role) then raise exception 'Correo o rol inválido; el propietario está protegido'; end if;
   insert into public.asl_roles_usuarios(email,rol,activo) values(v_email,v_role,coalesce((p->>'activo')::boolean,true)) on conflict(email) do update set rol=excluded.rol,activo=excluded.activo;
   result:=jsonb_build_object('email',v_email,'rol',v_role);
 elsif p_action='register' then
   v_type:=p->>'tipo';v_name:=left(trim(coalesce(p->>'nombre','')),120);
   if v_type is null or v_type not in ('persona','empresa') or v_name='' then raise exception 'Completa los datos del titular';end if;
   if exists(select 1 from public.asl_usuarios where id=p_uid or email=p_email) then raise exception 'Cuenta ya registrada';end if;
   if v_type='empresa' then v_tax:=upper(regexp_replace(left(coalesce(p->>'identificador',''),60),'[.[:space:]-]','','g')); if v_tax='' or trim(coalesce(p->>'empresa',''))='' then raise exception 'Completa identificación fiscal y razón social';end if;
   insert into public.asl_empresas(identificador,nombre) values(v_tax,left(trim(p->>'empresa'),120)) on conflict(identificador) do nothing;
   select * into e from public.asl_empresas where identificador=v_tax; v_company:=e.id;
   end if;
   insert into public.asl_usuarios(id,email,nombre,tipo,empresa_id) values(p_uid,p_email,v_name,v_type,v_company) returning * into u; result:=to_jsonb(u);
 elsif p_action='activate' then
   if coalesce(v_device,'') !~ '^[a-f0-9]{48}$' then raise exception 'Dispositivo inválido';end if;
   select * into u from public.asl_usuarios where id=p_uid and email=p_email;
   select * into k from public.asl_claves where huella=p->>'huella';
   if u.id is null or u.estado<>'activo' or k.id is null or k.estado<>'activa' or not (p_email=any(k.emails)) or u.empresa_id is distinct from k.empresa_id or (k.vence is not null and k.vence<=now()) or (u.empresa_id is not null and not exists(select 1 from public.asl_empresas where id=u.empresa_id and estado='activa')) then raise exception 'Código inválido, vencido, bloqueado o no asignado a esta cuenta';end if;
   if not exists(select 1 from public.asl_activaciones where licencia=k.id and usuario=p_uid and dispositivo=v_device and estado='activa') then
     if (select count(*) from public.asl_activaciones where licencia=k.id and estado='activa')>=k.dispositivos or (not exists(select 1 from public.asl_activaciones where licencia=k.id and usuario=p_uid and estado='activa') and (select count(distinct usuario) from public.asl_activaciones where licencia=k.id and estado='activa')>=k.usuarios) then raise exception 'Límite contratado alcanzado';end if;
     update public.asl_claves set inicio=now(),vence=now()+make_interval(days=>k.dias) where id=k.id and inicio is null;
     insert into public.asl_activaciones(licencia,usuario,dispositivo) values(k.id,p_uid,v_device);
   end if; result:=public.asl_license_status(p_uid,v_device);
 elsif p_action='adminPlan' then
   v_name:=left(trim(coalesce(p->>'nombre','')),120);if v_name='' then raise exception 'Nombre requerido';end if;
   v_id:=coalesce(nullif(p->>'id','')::uuid,gen_random_uuid());
   insert into public.asl_planes(id,nombre,dias,usuarios,dispositivos) values(v_id,v_name,(p->>'dias')::int,(p->>'usuarios')::int,(p->>'dispositivos')::int) on conflict(id) do update set nombre=excluded.nombre,dias=excluded.dias,usuarios=excluded.usuarios,dispositivos=excluded.dispositivos returning * into pl;result:=to_jsonb(pl);
 elsif p_action='adminIssue' then
   select * into pl from public.asl_planes where id=(p->>'plan')::uuid and estado='activo';if pl.id is null then raise exception 'Plan no disponible';end if;
   select array_agg(distinct lower(trim(x))) into em from unnest(string_to_array(coalesce(p->>'email',''),',')) x where trim(x)<>'';
   if coalesce(cardinality(em),0)=0 or cardinality(em)>pl.usuarios then raise exception 'Cantidad de usuarios inválida';end if;
   if (select count(*) from public.asl_usuarios where email=any(em) and estado='activo')<>cardinality(em) then raise exception 'Todos los correos deben estar registrados y activos';end if;
   select * into u from public.asl_usuarios where email=em[1];v_company:=u.empresa_id;
   if exists(select 1 from public.asl_usuarios where email=any(em) and empresa_id is distinct from v_company) or (v_company is null and cardinality(em)>1) then raise exception 'Los usuarios de una licencia compartida deben pertenecer a la misma empresa';end if;
   if v_company is not null and not exists(select 1 from public.asl_empresas where id=v_company and estado='activa') then raise exception 'Empresa bloqueada';end if;
   insert into public.asl_claves(huella,plan,emails,empresa_id,dias,usuarios,dispositivos) values(p->>'huella',pl.nombre,em,v_company,pl.dias,pl.usuarios,pl.dispositivos) returning * into k;result:=to_jsonb(k)-'huella';v_id:=k.id;
 elsif p_action='adminState' then
   v_id:=(p->>'id')::uuid;v_state:=p->>'estado';v_table:=p->>'table';
   case v_table when 'Usuarios' then if exists(select 1 from public.asl_usuarios x where x.id=v_id and (x.email='aslabelpro@gmail.com' or (not v_owner and (public.asl_access_role(x.email)->>'admin')::boolean))) then raise exception 'Cuenta protegida';end if; if v_state not in ('activo','bloqueado') then raise exception 'Estado inválido';end if;update public.asl_usuarios set estado=v_state where id=v_id;
   when 'Empresas' then if not v_owner and exists(select 1 from public.asl_usuarios x where x.empresa_id=v_id and (public.asl_access_role(x.email)->>'admin')::boolean) then raise exception 'Empresa con cuenta administrativa protegida';end if; if v_state not in ('activa','bloqueada') then raise exception 'Estado inválido';end if;update public.asl_empresas set estado=v_state where id=v_id;
   when 'Planes' then if v_state not in ('activo','inactivo') then raise exception 'Estado inválido';end if;update public.asl_planes set estado=v_state where id=v_id;
   when 'Claves_Activacion' then if v_state not in ('activa','bloqueada','revocada') then raise exception 'Estado inválido';end if;update public.asl_claves set estado=v_state where id=v_id and estado<>'revocada';
   when 'Activaciones' then if v_state<>'revocada' then raise exception 'Estado inválido';end if;update public.asl_activaciones set estado=v_state where id=v_id;
   else raise exception 'Tabla inválida';end case; result:=jsonb_build_object('id',v_id);
 elsif p_action='adminRenew' then
   v_id:=(p->>'id')::uuid;n:=(p->>'dias')::int;if n is null or n not between 1 and 3650 then raise exception 'Días inválidos';end if;
   update public.asl_claves set dias=case when inicio is null then dias+n else dias end,vence=case when inicio is null then null else greatest(now(),vence)+make_interval(days=>n) end where id=v_id and estado<>'revocada' returning * into k;if k.id is null then raise exception 'Licencia no disponible';end if;result:=to_jsonb(k)-'huella';
 else raise exception 'Acción no disponible';end if;
 insert into public.asl_auditoria(actor,accion,detalle) values(p_email,p_action,coalesce(v_id::text,v_email,v_role,''));return result;
end $$;
revoke all on function public.asl_license_rpc(uuid,text,boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.asl_license_rpc(uuid,text,boolean,text,jsonb) to service_role;
commit;
