-- =====================================================================
-- চিন্তাঙ্গন — ধাপ ৬: ক্যাটাগরি অ্যাডমিন, ড্যাশবোর্ডের ভাষা, ভিডিও
-- নিরাপদে একাধিকবার চালানো যায়। আগের ডেটা মোছে না।
--  • নতুন ভূমিকা category_admin: শুধু সুপার অ্যাডমিনের দেওয়া ক্যাটাগরিতে লিখতে ও
--    প্রকাশ করতে পারে; শুধু নিজের লেখা দেখে, মিডিয়াও শুধু নিজের।
--  • profiles.ui_lang: প্রত্যেক অ্যাডমিনের নিজের ড্যাশবোর্ড-ভাষা
--  • videos স্টোরেজ বাকেট (সর্বোচ্চ ৫০ MB)
-- =====================================================================

-- ১. ভূমিকা ও ভাষা ------------------------------------------------------
-- (ধাপ ১১-এর পরে ভূমিকার তালিকা roles টেবিলে থাকে; তখন এই স্থির তালিকা আর বসে না, নইলে নতুন পদের ব্যবহারকারীতে ভুল হয়)
do $$ begin
  if to_regclass('public.roles') is null then
    alter table public.profiles drop constraint if exists profiles_role_check;
    alter table public.profiles add constraint profiles_role_check
      check (role in ('super_admin','managing_editor','editor','section_editor','category_admin',
                      'reporter','writer','contributor','photographer','video_editor','seo_editor','reader')) not valid;
  end if;
end $$;

alter table public.profiles add column if not exists ui_lang text not null default 'bn';
alter table public.profiles drop constraint if exists profiles_ui_lang_check;
alter table public.profiles add constraint profiles_ui_lang_check check (ui_lang in ('bn','en','ar','ur'));

-- ২. ক্যাটাগরি অ্যাডমিনের নির্ধারিত ক্যাটাগরি ---------------------------------
create table if not exists public.staff_categories (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, category_id)
);
alter table public.staff_categories enable row level security;
revoke all on public.staff_categories from anon;
grant select, insert, update, delete on public.staff_categories to authenticated;

drop policy if exists staff_cat_read  on public.staff_categories;
drop policy if exists staff_cat_write on public.staff_categories;
create policy staff_cat_read on public.staff_categories for select to authenticated
  using (user_id = auth.uid() or public.is_manager());
create policy staff_cat_write on public.staff_categories for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ৩. সহায়ক ফাংশন -------------------------------------------------------
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() in
    ('super_admin','managing_editor','editor','section_editor','category_admin','reporter','writer',
     'contributor','photographer','video_editor','seo_editor'), false)
$$;

create or replace function public.is_category_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() = 'category_admin', false)
$$;

-- এই ক্যাটাগরিতে আমি প্রকাশ করতে পারি? (সাধারণ প্রকাশকারী, অথবা নির্ধারিত ক্যাটাগরির অ্যাডমিন)
create or replace function public.can_publish_in(p_category uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_publish() or (
    public.is_category_admin() and p_category is not null and exists (
      select 1 from public.staff_categories s where s.user_id = auth.uid() and s.category_id = p_category))
$$;

create or replace function public.can_edit_article(p_article uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.can_publish() then true
    when public.is_category_admin() then exists (
      select 1 from public.articles a
      where a.id = p_article and a.author_id = auth.uid() and a.deleted_at is null
        and (a.status in ('draft','submitted','revision_requested') or public.can_publish_in(a.category_id)))
    when public.is_staff() then exists (
      select 1 from public.articles a
      where a.id = p_article and a.author_id = auth.uid()
        and a.status in ('draft','submitted','revision_requested')
        and a.deleted_at is null)
    else false end
$$;

-- ৪. আর্টিকেলের নীতি (নিজের লেখা + নির্ধারিত ক্যাটাগরি) ------------------------
drop policy if exists articles_insert on public.articles;
create policy articles_insert on public.articles for insert to authenticated
  with check (
    public.is_staff() and author_id = auth.uid()
    and (public.can_publish() or status in ('draft','submitted')
         or (public.is_category_admin() and public.can_publish_in(category_id)))
  );

drop policy if exists articles_update on public.articles;
create policy articles_update on public.articles for update to authenticated
  using (public.can_publish()
         or (public.is_staff() and author_id = auth.uid()
             and status in ('draft','submitted','revision_requested') and deleted_at is null)
         or (public.is_category_admin() and author_id = auth.uid() and public.can_publish_in(category_id)))
  with check (public.can_publish()
         or (author_id = auth.uid() and status in ('draft','submitted'))
         or (public.is_category_admin() and author_id = auth.uid() and public.can_publish_in(category_id)));

-- ৫. "শুধু নিজের কাজ দেখবে": মিডিয়া, সেটিংস, পেজ ------------------------------
drop policy if exists media_read on public.media;
create policy media_read on public.media for select to authenticated
  using (public.is_staff() and (public.can_publish() or uploaded_by = auth.uid()));

drop policy if exists settings_read on public.site_settings;
create policy settings_read on public.site_settings for select
  using (is_public or public.is_manager());

drop policy if exists pages_read on public.pages;
create policy pages_read on public.pages for select using (is_published or public.is_manager());
drop policy if exists page_tr_read on public.page_translations;
create policy page_tr_read on public.page_translations for select
  using (exists (select 1 from public.pages p where p.id = page_id and (p.is_published or public.is_manager())));

-- ৬. ভিডিও বাকেট (৫০ MB; Supabase ফ্রি প্ল্যানের সর্বোচ্চ সীমা) ----------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800, array['video/mp4','video/webm'])
on conflict (id) do update
  set public = true, file_size_limit = 52428800, allowed_mime_types = array['video/mp4','video/webm'];

drop policy if exists videos_objects_read   on storage.objects;
drop policy if exists videos_objects_insert on storage.objects;
drop policy if exists videos_objects_delete on storage.objects;
create policy videos_objects_read on storage.objects for select using (bucket_id = 'videos');
create policy videos_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.is_staff());
create policy videos_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (public.is_manager() or owner = auth.uid()));

insert into public.app_migrations (name) values ('20261219000004_category_admin_video_ui_lang') on conflict do nothing;
