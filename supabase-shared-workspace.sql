create table if not exists public.bambino_workspace_members (
  member_id uuid primary key references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint bambino_workspace_members_not_owner check (member_id <> owner_id)
);

alter table public.bambino_workspace_members enable row level security;
revoke all on public.bambino_workspace_members from anon, authenticated;

create or replace function public.bambino_workspace_owner_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select workspace_member.owner_id
      from public.bambino_workspace_members as workspace_member
      join public.bambino_public_store_owner as store
        on store.singleton = true
        and store.owner_id = workspace_member.owner_id
      where workspace_member.member_id = auth.uid()
    ),
    auth.uid()
  );
$$;

revoke all on function public.bambino_workspace_owner_id() from public, anon;
grant execute on function public.bambino_workspace_owner_id() to authenticated;

create or replace function public.bambino_can_manage_store_images()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.bambino_public_store_owner as store
      where store.singleton = true
        and store.owner_id = public.bambino_workspace_owner_id()
    );
$$;

revoke all on function public.bambino_can_manage_store_images() from public, anon;
grant execute on function public.bambino_can_manage_store_images() to authenticated;

drop policy if exists "Users can read their own workspace" on public.bambino_workspace;
drop policy if exists "Users can create their own workspace" on public.bambino_workspace;
drop policy if exists "Users can update their own workspace" on public.bambino_workspace;
drop policy if exists "Workspace members can read the shared workspace" on public.bambino_workspace;
drop policy if exists "Workspace members can create the shared workspace" on public.bambino_workspace;
drop policy if exists "Workspace members can update the shared workspace" on public.bambino_workspace;

create policy "Workspace members can read the shared workspace"
  on public.bambino_workspace
  for select
  to authenticated
  using (user_id = public.bambino_workspace_owner_id());

create policy "Workspace members can create the shared workspace"
  on public.bambino_workspace
  for insert
  to authenticated
  with check (user_id = public.bambino_workspace_owner_id());

create policy "Workspace members can update the shared workspace"
  on public.bambino_workspace
  for update
  to authenticated
  using (user_id = public.bambino_workspace_owner_id())
  with check (user_id = public.bambino_workspace_owner_id());

drop policy if exists "Users can read their own project files" on storage.objects;
drop policy if exists "Users can upload their own project files" on storage.objects;
drop policy if exists "Users can delete their own project files" on storage.objects;
drop policy if exists "Workspace members can read shared project files" on storage.objects;
drop policy if exists "Workspace members can upload shared project files" on storage.objects;
drop policy if exists "Workspace members can delete shared project files" on storage.objects;

create policy "Workspace members can read shared project files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'bambino-project-files'
    and (storage.foldername(name))[1] = public.bambino_workspace_owner_id()::text
  );

create policy "Workspace members can upload shared project files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'bambino-project-files'
    and (storage.foldername(name))[1] = public.bambino_workspace_owner_id()::text
  );

create policy "Workspace members can delete shared project files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'bambino-project-files'
    and (storage.foldername(name))[1] = public.bambino_workspace_owner_id()::text
  );

drop policy if exists "Store owner uploads Bambino website images" on storage.objects;
drop policy if exists "Store owner deletes Bambino website images" on storage.objects;
drop policy if exists "Workspace members upload Bambino website images" on storage.objects;
drop policy if exists "Workspace members delete Bambino website images" on storage.objects;

create policy "Workspace members upload Bambino website images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'bambino-site-public'
    and (storage.foldername(name))[1] = public.bambino_workspace_owner_id()::text
    and public.bambino_can_manage_store_images()
  );

create policy "Workspace members delete Bambino website images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'bambino-site-public'
    and (storage.foldername(name))[1] = public.bambino_workspace_owner_id()::text
    and public.bambino_can_manage_store_images()
  );

notify pgrst, 'reload schema';
