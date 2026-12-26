-- =====================================================================
-- চিন্তাঙ্গন — ধাপ ৮: পাঠক অ্যাকাউন্ট (সংরক্ষিত সংবাদ)
-- নিরাপদে একাধিকবার চালানো যায়। কিছু মোছে না।
--  • bookmarks: প্রত্যেক পাঠক শুধু নিজের সংরক্ষিত সংবাদ দেখে/যোগ করে/সরায়
--  • ভিজিটররা (সাইন-ইন ছাড়া) bookmarks-এ কিছুই করতে পারে না
-- =====================================================================
create table if not exists public.bookmarks (
  user_id    uuid not null references auth.users(id) on delete cascade,
  article_id uuid not null references public.articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);
create index if not exists bookmarks_user_idx on public.bookmarks (user_id, created_at desc);

alter table public.bookmarks enable row level security;
revoke all on public.bookmarks from anon;
grant select, insert, delete on public.bookmarks to authenticated;

drop policy if exists bookmarks_read   on public.bookmarks;
drop policy if exists bookmarks_insert on public.bookmarks;
drop policy if exists bookmarks_delete on public.bookmarks;
create policy bookmarks_read on public.bookmarks for select to authenticated
  using (user_id = auth.uid());
create policy bookmarks_insert on public.bookmarks for insert to authenticated
  with check (user_id = auth.uid() and public.article_is_public(article_id));
create policy bookmarks_delete on public.bookmarks for delete to authenticated
  using (user_id = auth.uid());

insert into public.app_migrations (name) values ('20261220000006_reader_accounts') on conflict do nothing;
