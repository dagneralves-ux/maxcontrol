-- Max Control: rode UMA vez no SQL Editor do Supabase (o mesmo projeto do DS Gestão)
create table if not exists public.maxcontrol_dados (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table public.maxcontrol_dados enable row level security;
drop policy if exists "mc_select" on public.maxcontrol_dados;
drop policy if exists "mc_insert" on public.maxcontrol_dados;
drop policy if exists "mc_update" on public.maxcontrol_dados;
drop policy if exists "mc_delete" on public.maxcontrol_dados;
create policy "mc_select" on public.maxcontrol_dados for select using (auth.uid() = user_id);
create policy "mc_insert" on public.maxcontrol_dados for insert with check (auth.uid() = user_id);
create policy "mc_update" on public.maxcontrol_dados for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "mc_delete" on public.maxcontrol_dados for delete using (auth.uid() = user_id);
