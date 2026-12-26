-- =====================================================================
-- চিন্তাঙ্গন / Chintangan — ধাপ ২: নিরাপত্তা (RLS), অনুমতি, স্টোরেজ
-- নিরাপদে একাধিকবার চালানো যায়।
-- নীতি: ডেটাবেজই চূড়ান্ত পাহারাদার। ব্রাউজার যা-ই বলুক, ভূমিকা এখানেই যাচাই হয়।
-- =====================================================================

-- সহায়ক: একজন ব্যবহারকারী কোন আর্টিকেল সম্পাদনা করতে পারবেন
create or replace function public.can_edit_article(p_article uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.can_publish() then true
    when public.is_staff() then exists (
      select 1 from public.articles a
      where a.id = p_article and a.author_id = auth.uid()
        and a.status in ('draft','submitted','revision_requested')
        and a.deleted_at is null)
    else false end
$$;

-- সহায়ক: পাঠকের কাছে দৃশ্যমান আর্টিকেল?
create or replace function public.article_is_public(p_article uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.articles a
    where a.id = p_article and a.deleted_at is null
      and a.status in ('published','scheduled') and a.published_at <= now())
$$;

-- নির্ধারিত (scheduled) আর্টিকেলের published_at = scheduled_at
create or replace function public.articles_before_write()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  if new.status = 'scheduled' then
    if new.scheduled_at is null then
      raise exception 'scheduled_at is required for scheduled status';
    end if;
    new.published_at := new.scheduled_at;
  end if;
  return new;
end $$;

-- পাঠকের জন্য লেখক তালিকা (শুধু নাম, ছবি, পরিচিতি — ইমেইল নয়)
create or replace view public.authors as
  select id, full_name, avatar_url, bio
  from public.profiles
  where role <> 'reader' and status = 'active';

-- ---------------------------------------------------------------------
-- সব টেবিলে RLS চালু
-- ---------------------------------------------------------------------
alter table public.languages               enable row level security;
alter table public.app_owner               enable row level security;
alter table public.profiles                enable row level security;
alter table public.categories              enable row level security;
alter table public.category_translations   enable row level security;
alter table public.articles                enable row level security;
alter table public.article_translations    enable row level security;
alter table public.article_revisions       enable row level security;
alter table public.pages                   enable row level security;
alter table public.page_translations       enable row level security;
alter table public.media                   enable row level security;
alter table public.site_settings           enable row level security;
alter table public.newsletter_subscribers  enable row level security;
alter table public.contact_messages        enable row level security;
alter table public.activity_logs           enable row level security;
alter table public.app_migrations          enable row level security;

-- ---------------------------------------------------------------------
-- গ্র্যান্ট: আগে সব তুলে নিয়ে শুধু যা দরকার তা দেওয়া
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.languages, public.categories, public.category_translations,
               public.articles, public.article_translations, public.pages,
               public.page_translations, public.site_settings, public.authors to anon;

grant select, insert, update, delete on
  public.languages, public.profiles, public.categories, public.category_translations,
  public.articles, public.article_translations, public.article_revisions, public.pages,
  public.page_translations, public.media, public.site_settings, public.newsletter_subscribers,
  public.contact_messages, public.activity_logs to authenticated;
grant select on public.app_migrations, public.authors to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.subscribe_newsletter(text,text) to anon, authenticated;
grant execute on function public.send_contact_message(text,text,text,text) to anon, authenticated;
grant execute on function public.increment_article_view(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- নীতি (policies) — পুরোনো থাকলে মুছে নতুন করে বসানো হয়
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- languages
create policy languages_read  on public.languages for select using (true);
create policy languages_write on public.languages for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- profiles
create policy profiles_read_self on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_manager());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_super_admin())
  with check (id = auth.uid() or public.is_super_admin());
-- (role/status পরিবর্তন ট্রিগার protect_profile_columns আটকায়)

-- categories
create policy categories_read on public.categories for select
  using (is_active or public.is_staff());
create policy categories_write on public.categories for all to authenticated
  using (public.is_manager()) with check (public.is_manager());
create policy cat_tr_read on public.category_translations for select
  using (exists (select 1 from public.categories c where c.id = category_id and (c.is_active or public.is_staff())));
create policy cat_tr_write on public.category_translations for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- articles
create policy articles_read_public on public.articles for select
  using (deleted_at is null and status in ('published','scheduled') and published_at <= now());
create policy articles_read_staff on public.articles for select to authenticated
  using (public.can_publish() or (public.is_staff() and author_id = auth.uid()));
create policy articles_insert on public.articles for insert to authenticated
  with check (
    public.is_staff() and author_id = auth.uid()
    and (public.can_publish() or status in ('draft','submitted'))
  );
create policy articles_update on public.articles for update to authenticated
  using (public.can_publish() or (public.is_staff() and author_id = auth.uid()
         and status in ('draft','submitted','revision_requested') and deleted_at is null))
  with check (public.can_publish() or (author_id = auth.uid() and status in ('draft','submitted')));
create policy articles_delete on public.articles for delete to authenticated
  using (public.is_manager());

-- article_translations
create policy art_tr_read_public on public.article_translations for select
  using (public.article_is_public(article_id));
create policy art_tr_read_staff on public.article_translations for select to authenticated
  using (public.can_edit_article(article_id) or exists (
    select 1 from public.articles a where a.id = article_id and a.author_id = auth.uid()) or public.can_publish());
create policy art_tr_write on public.article_translations for all to authenticated
  using (public.can_edit_article(article_id)) with check (public.can_edit_article(article_id));

-- revisions
create policy rev_read on public.article_revisions for select to authenticated
  using (public.can_publish() or public.can_edit_article(article_id));
create policy rev_insert on public.article_revisions for insert to authenticated
  with check (public.is_staff() and editor_id = auth.uid());

-- pages
create policy pages_read on public.pages for select using (is_published or public.is_staff());
create policy pages_write on public.pages for all to authenticated
  using (public.is_manager()) with check (public.is_manager());
create policy page_tr_read on public.page_translations for select
  using (exists (select 1 from public.pages p where p.id = page_id and (p.is_published or public.is_staff())));
create policy page_tr_write on public.page_translations for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- media
create policy media_read on public.media for select to authenticated using (public.is_staff());
create policy media_insert on public.media for insert to authenticated
  with check (public.is_staff() and uploaded_by = auth.uid());
create policy media_update on public.media for update to authenticated
  using (public.is_manager() or uploaded_by = auth.uid())
  with check (public.is_manager() or uploaded_by = auth.uid());
create policy media_delete on public.media for delete to authenticated
  using (public.is_manager());

-- site_settings
create policy settings_read on public.site_settings for select
  using (is_public or public.is_staff());
create policy settings_write on public.site_settings for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- newsletter / contact (পাঠক শুধু ফাংশন দিয়ে যোগ করে; দেখা ও সম্পাদনা ম্যানেজারের)
create policy newsletter_manage on public.newsletter_subscribers for all to authenticated
  using (public.is_manager()) with check (public.is_manager());
create policy contact_manage on public.contact_messages for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- activity logs
create policy logs_read on public.activity_logs for select to authenticated using (public.is_manager());
create policy logs_insert on public.activity_logs for insert to authenticated
  with check (public.is_staff() and actor_id = auth.uid());

-- migrations register
create policy migrations_read on public.app_migrations for select to authenticated using (public.is_staff());

-- app_owner: কোনো policy নেই = API থেকে কেউ দেখতে/বদলাতে পারবে না

-- ---------------------------------------------------------------------
-- স্টোরেজ বাকেট "media" (ছবি)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 8388608, array['image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do update
  set public = true, file_size_limit = 8388608,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif'];

drop policy if exists media_objects_read   on storage.objects;
drop policy if exists media_objects_insert on storage.objects;
drop policy if exists media_objects_update on storage.objects;
drop policy if exists media_objects_delete on storage.objects;

create policy media_objects_read on storage.objects for select
  using (bucket_id = 'media');
create policy media_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_staff());
create policy media_objects_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and (public.is_manager() or owner = auth.uid()));
create policy media_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_manager());

insert into public.app_migrations (name) values ('20261218000001_security_rls_storage') on conflict do nothing;
