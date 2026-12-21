  create table if not exists public.bambino_public_store_owner (
    singleton boolean primary key default true check (singleton),
    owner_id uuid not null references auth.users (id) on delete cascade
  );

  alter table public.bambino_public_store_owner enable row level security;
  revoke all on public.bambino_public_store_owner from anon, authenticated;

  insert into public.bambino_public_store_owner (singleton, owner_id)
  select true, workspace.user_id
  from public.bambino_workspace as workspace
  order by workspace.updated_at desc
  limit 1
  on conflict (singleton) do nothing;

  create or replace function public.bambino_is_store_owner()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select auth.uid() is not null
      and exists (
        select 1
        from public.bambino_public_store_owner
        where singleton = true
          and owner_id = auth.uid()
      );
  $$;

  create table if not exists public.bambino_public_portfolio (
    id uuid primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    title text not null,
    category text not null,
    description text not null default '',
    price text not null default '',
    photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
    published boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create index if not exists bambino_public_portfolio_published_idx
    on public.bambino_public_portfolio (user_id, published, created_at desc);

  alter table public.bambino_public_portfolio enable row level security;
  grant select, insert, update, delete on public.bambino_public_portfolio to authenticated;

  drop policy if exists "Store owner manages portfolio" on public.bambino_public_portfolio;
  create policy "Store owner manages portfolio"
    on public.bambino_public_portfolio
    for all
    to authenticated
    using (public.bambino_is_store_owner() and auth.uid() = user_id)
    with check (public.bambino_is_store_owner() and auth.uid() = user_id);

  create or replace function public.bambino_public_products()
  returns jsonb
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', product_rows.item ->> 'id',
          'code', product_rows.item ->> 'code',
          'name', product_rows.item ->> 'name',
          'category', product_rows.item ->> 'category',
          'brand', product_rows.item ->> 'brand',
          'unit', product_rows.item ->> 'unit',
          'description', product_rows.item ->> 'description',
          'price', case
            when jsonb_typeof(product_rows.item -> 'price') = 'number' then product_rows.item -> 'price'
            else '0'::jsonb
          end,
          'stock', case
            when jsonb_typeof(product_rows.item -> 'stock') = 'number'
              then (product_rows.item ->> 'stock')::numeric
            else 0
          end,
          'minimumStock', case
            when jsonb_typeof(product_rows.item -> 'minimumStock') = 'number'
              then (product_rows.item ->> 'minimumStock')::numeric
            else null
          end,
          'available', case
            when jsonb_typeof(product_rows.item -> 'stock') = 'number'
              then (product_rows.item ->> 'stock')::numeric > 0
            else false
          end,
          'photos', case
            when jsonb_typeof(product_rows.item -> 'storePhotos') = 'array' then product_rows.item -> 'storePhotos'
            else '[]'::jsonb
          end
        )
        order by lower(coalesce(product_rows.item ->> 'name', ''))
      ),
      '[]'::jsonb
    )
    from public.bambino_workspace as workspace
    join public.bambino_public_store_owner as store
      on store.singleton = true
      and store.owner_id = workspace.user_id
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(workspace.state -> 'products') = 'array' then workspace.state -> 'products'
        else '[]'::jsonb
      end
    ) as product_rows(item)
    where product_rows.item ->> 'published' = 'true';
  $$;

  create or replace function public.bambino_public_portfolio_items()
  returns jsonb
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', work.id,
          'title', work.title,
          'category', work.category,
          'description', work.description,
          'price', work.price,
          'photos', work.photos
        )
        order by work.created_at desc
      ),
      '[]'::jsonb
    )
    from public.bambino_public_portfolio as work
    join public.bambino_public_store_owner as store
      on store.singleton = true
      and store.owner_id = work.user_id
    where work.published = true;
  $$;

  revoke all on function public.bambino_is_store_owner() from public, anon;
  revoke all on function public.bambino_public_products() from public;
  revoke all on function public.bambino_public_portfolio_items() from public;
  grant execute on function public.bambino_is_store_owner() to authenticated;
  grant execute on function public.bambino_public_products() to anon, authenticated;
  grant execute on function public.bambino_public_portfolio_items() to anon, authenticated;

  insert into storage.buckets (id, name, public, file_size_limit)
  values ('bambino-site-public', 'bambino-site-public', true, 5242880)
  on conflict (id) do update
    set public = true,
        file_size_limit = excluded.file_size_limit;

  drop policy if exists "Public can read Bambino website images" on storage.objects;
  create policy "Public can read Bambino website images"
    on storage.objects
    for select
    to anon, authenticated
    using (bucket_id = 'bambino-site-public');

  drop policy if exists "Store owner uploads Bambino website images" on storage.objects;
  create policy "Store owner uploads Bambino website images"
    on storage.objects
    for insert
    to authenticated
    with check (
      bucket_id = 'bambino-site-public'
      and (storage.foldername(name))[1] = auth.uid()::text
      and public.bambino_is_store_owner()
    );

  drop policy if exists "Store owner deletes Bambino website images" on storage.objects;
  create policy "Store owner deletes Bambino website images"
    on storage.objects
    for delete
    to authenticated
    using (
      bucket_id = 'bambino-site-public'
      and (storage.foldername(name))[1] = auth.uid()::text
      and public.bambino_is_store_owner()
    );
