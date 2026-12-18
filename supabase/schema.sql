-- Mi despensa: estructura de la base de datos en Supabase.
-- Se ejecuta una sola vez (SQL Editor o conector de Supabase).

create extension if not exists pgcrypto;

-- Secciones: refrigerador, congeladoras, despensa, etc.
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  zones text[] not null default '{}',        -- cajones o lugares
  alerts int[] not null default '{30,7}',    -- avisar cuando falten N días
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- Productos
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  section_id uuid references public.sections(id) on delete set null,
  zone text not null default '',
  qty numeric not null default 1,
  unit text not null default 'unid.',
  made date,                 -- elaboración
  exp date,                  -- vencimiento
  stored date,               -- fecha en que se congeló / guardó
  life int,                  -- duración aproximada
  life_unit text not null default 'a' check (life_unit in ('d','m','a')),
  alerts int[],              -- null = usar los de la sección
  photo text,                -- ruta en el bucket "fotos"
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);
create index if not exists items_section_idx on public.items(section_id);

-- Celulares suscritos a los avisos push
create table if not exists public.push_subs (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device text,
  created_at timestamptz not null default now()
);

-- Acceso: solo personas con cuenta en este proyecto (la familia).
alter table public.sections enable row level security;
alter table public.items enable row level security;
alter table public.push_subs enable row level security;

drop policy if exists "familia_sections" on public.sections;
create policy "familia_sections" on public.sections for all to authenticated using (true) with check (true);
drop policy if exists "familia_items" on public.items;
create policy "familia_items" on public.items for all to authenticated using (true) with check (true);
drop policy if exists "mis_subs" on public.push_subs;
create policy "mis_subs" on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Cambios en vivo entre celulares
do $$ begin
  begin alter publication supabase_realtime add table public.sections; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.items; exception when duplicate_object then null; end;
end $$;

-- Fotos (bucket privado, solo la familia)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;

drop policy if exists "fotos_familia_leer" on storage.objects;
create policy "fotos_familia_leer" on storage.objects for select to authenticated using (bucket_id = 'fotos');
drop policy if exists "fotos_familia_subir" on storage.objects;
create policy "fotos_familia_subir" on storage.objects for insert to authenticated with check (bucket_id = 'fotos');
drop policy if exists "fotos_familia_borrar" on storage.objects;
create policy "fotos_familia_borrar" on storage.objects for delete to authenticated using (bucket_id = 'fotos');
