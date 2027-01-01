-- 小满账本 · Supabase 建表脚本
-- 用法：Supabase 控制台左侧 SQL Editor → New query → 粘贴本文件全部内容 → Run

create table if not exists public.ledger_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.ledger_state enable row level security;

-- 新版 Supabase 项目需要显式授权匿名角色读写 public 表
grant usage on schema public to anon;
grant select, insert, update on table public.ledger_state to anon;

drop policy if exists "ledger_state_select" on public.ledger_state;
create policy "ledger_state_select" on public.ledger_state
  for select using (true);

drop policy if exists "ledger_state_insert" on public.ledger_state;
create policy "ledger_state_insert" on public.ledger_state
  for insert with check (true);

drop policy if exists "ledger_state_update" on public.ledger_state;
create policy "ledger_state_update" on public.ledger_state
  for update using (true) with check (true);
