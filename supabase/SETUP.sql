-- চিন্তাঙ্গন — নতুন Supabase প্রজেক্টের জন্য সম্পূর্ণ সেটআপ। SQL Editor-এ পুরোটা একবার Run করুন। (আবার চালালেও নিরাপদ)

-- ===== 20261218000000_core_schema.sql =====
-- =====================================================================
-- চিন্তাঙ্গন / Chintangan — ধাপ ১: মূল ডেটাবেজ কাঠামো
-- এই ফাইলটি নিরাপদে একাধিকবার চালানো যায় (idempotent)। কিছু মুছে ফেলে না।
-- =====================================================================


-- ---------------------------------------------------------------------
-- ১. ভাষা (ড্যাশবোর্ড থেকে চালু/বন্ধ করা যায়)
-- ---------------------------------------------------------------------
create table if not exists public.languages (
  code        text primary key check (code ~ '^[a-z]{2,3}$'),
  name        text not null,
  native_name text not null,
  dir         text not null default 'ltr' check (dir in ('ltr','rtl')),
  enabled     boolean not null default true,
  is_default  boolean not null default false,
  sort_order  int not null default 0
);

insert into public.languages (code, name, native_name, dir, enabled, is_default, sort_order) values
  ('bn','Bengali','বাংলা','ltr',true,true,1),
  ('en','English','English','ltr',true,false,2),
  ('ar','Arabic','العربية','rtl',true,false,3),
  ('ur','Urdu','اردو','rtl',true,false,4)
on conflict (code) do nothing;

-- একটিই ডিফল্ট ভাষা
create unique index if not exists languages_one_default on public.languages (is_default) where is_default;

-- ---------------------------------------------------------------------
-- ২. মালিকের ইমেইল (এই ইমেইল দিয়ে প্রথম সাইন-আপ করলে সুপার অ্যাডমিন হবে)
-- ---------------------------------------------------------------------
create table if not exists public.app_owner (
  id    boolean primary key default true check (id),
  email text not null
);
insert into public.app_owner (id, email) values (true, 'officialchintangan@gmail.com')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- ৩. ব্যবহারকারী প্রোফাইল ও ভূমিকা
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  bio         text,
  role        text not null default 'reader'
              check (role in ('super_admin','managing_editor','editor','section_editor',
                              'reporter','writer','contributor','photographer','video_editor','seo_editor','reader')),
  status      text not null default 'active' check (status in ('active','suspended')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- সর্বোচ্চ একজন সুপার অ্যাডমিন
create unique index if not exists profiles_one_super_admin on public.profiles (role) where role = 'super_admin';

-- নতুন ইউজার সাইন-আপ করলে প্রোফাইল তৈরি; মালিকের ইমেইল হলে সুপার অ্যাডমিন
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner_mail text;
  has_super  boolean;
  new_role   text := 'reader';
begin
  select email into owner_mail from public.app_owner where id;
  select exists(select 1 from public.profiles where role = 'super_admin') into has_super;
  if not has_super and owner_mail is not null and lower(new.email) = lower(owner_mail) then
    new_role := 'super_admin';
  end if;
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new_role)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- ৪. সহায়ক ফাংশন (RLS এগুলো ব্যবহার করে — ব্রাউজারের কোনো তথ্য বিশ্বাস করা হয় না)
-- ---------------------------------------------------------------------
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'active'
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() in
    ('super_admin','managing_editor','editor','section_editor','reporter','writer',
     'contributor','photographer','video_editor','seo_editor'), false)
$$;

-- প্রকাশ করার ক্ষমতা
create or replace function public.can_publish()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() in ('super_admin','managing_editor','editor','section_editor'), false)
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() = 'super_admin', false)
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() in ('super_admin','managing_editor'), false)
$$;

-- নিজের role/status নিজে বদলানো যাবে না (privilege escalation বন্ধ)
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.role is distinct from old.role or new.status is distinct from old.status
       or new.email is distinct from old.email then
      raise exception 'role/status/email only super admin can change';
    end if;
  end if;
  if old.role = 'super_admin' and new.role <> 'super_admin' and auth.uid() is not null then
    raise exception 'super admin role cannot be removed from the dashboard';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------
-- ৫. ক্যাটাগরি (+ ৪ ভাষায় অনুবাদ)
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  parent_id   uuid references public.categories(id) on delete set null,
  image_url   text,
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  show_in_nav boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.category_translations (
  category_id uuid not null references public.categories(id) on delete cascade,
  lang        text not null references public.languages(code) on update cascade,
  name        text not null,
  description text,
  primary key (category_id, lang)
);

-- ---------------------------------------------------------------------
-- ৬. সংবাদ / কনটেন্ট (একটি গল্প = একটি মূল রেকর্ড + ভাষাভিত্তিক অনুবাদ)
-- ---------------------------------------------------------------------
create table if not exists public.articles (
  id            uuid primary key default gen_random_uuid(),
  content_type  text not null default 'article'
                check (content_type in ('article','short','editorial','opinion','explainer','interview',
                                        'feature','photo_story','video_story','gallery','infographic',
                                        'special_report','announcement','sponsored')),
  status        text not null default 'draft'
                check (status in ('draft','submitted','under_review','revision_requested','approved',
                                  'scheduled','published','archived','rejected','trashed')),
  category_id   uuid references public.categories(id) on delete set null,
  author_id     uuid references public.profiles(id) on delete set null,
  cover_image_url text,
  cover_image_alt text,
  cover_image_credit text,
  video_url     text,
  tags          text[] not null default '{}',
  sources       text,
  is_featured   boolean not null default false,
  is_breaking   boolean not null default false,
  is_sponsored  boolean not null default false,
  scheduled_at  timestamptz,
  published_at  timestamptz,
  review_note   text,
  view_count    bigint not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create index if not exists articles_status_idx on public.articles (status, published_at desc);
create index if not exists articles_category_idx on public.articles (category_id);
create index if not exists articles_author_idx on public.articles (author_id);

create table if not exists public.article_translations (
  article_id  uuid not null references public.articles(id) on delete cascade,
  lang        text not null references public.languages(code) on update cascade,
  slug        text not null,
  title       text not null,
  subtitle    text,
  summary     text,
  body        text not null default '',
  seo_title   text,
  seo_description text,
  primary key (article_id, lang),
  unique (lang, slug)
);
create index if not exists article_tr_lang_idx on public.article_translations (lang);

-- সংশোধন/সংস্করণের ইতিহাস
create table if not exists public.article_revisions (
  id          bigint generated always as identity primary key,
  article_id  uuid not null references public.articles(id) on delete cascade,
  editor_id   uuid references public.profiles(id) on delete set null,
  reason      text,
  snapshot    jsonb not null,
  created_at  timestamptz not null default now()
);
create index if not exists article_rev_idx on public.article_revisions (article_id, created_at desc);

-- আর্টিকেল আপডেটে updated_at, এবং প্রকাশের সময় নির্ধারণ
create or replace function public.articles_before_write()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  if new.status <> 'published' and new.status <> 'scheduled' and new.status <> 'archived' then
    -- ড্রাফট ইত্যাদিতে published_at অপরিবর্তিত থাকে
    null;
  end if;
  return new;
end $$;
drop trigger if exists articles_bw on public.articles;
create trigger articles_bw before insert or update on public.articles
  for each row execute function public.articles_before_write();

-- ---------------------------------------------------------------------
-- ৭. স্ট্যাটিক পেজ (About, Privacy ইত্যাদি) — ড্যাশবোর্ড থেকে সম্পাদনাযোগ্য
-- ---------------------------------------------------------------------
create table if not exists public.pages (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  kind        text not null default 'company' check (kind in ('company','policy')),
  sort_order  int not null default 0,
  is_published boolean not null default true,
  show_in_footer boolean not null default true,
  updated_at  timestamptz not null default now()
);
create table if not exists public.page_translations (
  page_id     uuid not null references public.pages(id) on delete cascade,
  lang        text not null references public.languages(code) on update cascade,
  title       text not null,
  description text,
  body        text not null default '',
  primary key (page_id, lang)
);

-- ---------------------------------------------------------------------
-- ৮. মিডিয়া লাইব্রেরি
-- ---------------------------------------------------------------------
create table if not exists public.media (
  id          uuid primary key default gen_random_uuid(),
  path        text not null unique,
  url         text not null,
  mime_type   text,
  size_bytes  bigint,
  width       int,
  height      int,
  alt_text    text,
  caption     text,
  credit      text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ৯. সাইট সেটিংস (key/value) — public = true হলে পাঠকেরা দেখতে পারে
-- ---------------------------------------------------------------------
create table if not exists public.site_settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  is_public  boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ১০. নিউজলেটার
-- ---------------------------------------------------------------------
create table if not exists public.newsletter_subscribers (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  lang        text not null default 'bn' references public.languages(code) on update cascade,
  status      text not null default 'pending' check (status in ('pending','active','unsubscribed')),
  token       uuid not null default gen_random_uuid(),
  created_at  timestamptz not null default now()
);
create unique index if not exists newsletter_email_uq on public.newsletter_subscribers (lower(email));

-- পাঠকের জন্য: নিরাপদ ফাংশনের মাধ্যমে সাবস্ক্রিপশন (টেবিল সরাসরি খোলা নয়)
create or replace function public.subscribe_newsletter(p_email text, p_lang text default 'bn')
returns text language plpgsql security definer set search_path = public as $$
declare
  mail text := lower(trim(p_email));
  lg   text := coalesce(nullif(p_lang,''),'bn');
begin
  if mail is null or mail !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(mail) > 254 then
    return 'invalid';
  end if;
  if not exists (select 1 from public.languages where code = lg) then lg := 'bn'; end if;
  insert into public.newsletter_subscribers (email, lang) values (mail, lg)
  on conflict (lower(email)) do nothing;
  if found then return 'ok'; else return 'exists'; end if;
end $$;

-- ---------------------------------------------------------------------
-- ১১. যোগাযোগ বার্তা
-- ---------------------------------------------------------------------
create table if not exists public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 120),
  email      text not null check (length(email) <= 254),
  subject    text check (length(subject) <= 200),
  message    text not null check (length(message) between 1 and 5000),
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.send_contact_message(p_name text, p_email text, p_subject text, p_message text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_name),'') = '' or coalesce(trim(p_message),'') = ''
     or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return 'invalid';
  end if;
  insert into public.contact_messages (name, email, subject, message)
  values (left(trim(p_name),120), left(trim(p_email),254), left(trim(coalesce(p_subject,'')),200), left(trim(p_message),5000));
  return 'ok';
end $$;

-- ---------------------------------------------------------------------
-- ১২. অ্যাক্টিভিটি লগ
-- ---------------------------------------------------------------------
create table if not exists public.activity_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  entity      text,
  entity_id   text,
  detail      jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists activity_logs_idx on public.activity_logs (created_at desc);

-- ---------------------------------------------------------------------
-- ১৩. ভিউ কাউন্ট (পাঠক শুধু এই ফাংশনের মাধ্যমে বাড়াতে পারে)
-- ---------------------------------------------------------------------
create or replace function public.increment_article_view(p_article uuid)
returns void language sql security definer set search_path = public as $$
  update public.articles set view_count = view_count + 1
  where id = p_article and status = 'published' and deleted_at is null;
$$;

-- ---------------------------------------------------------------------
-- ১৪. মাইগ্রেশন রেজিস্টার (ড্যাশবোর্ডের "সিস্টেম স্বাস্থ্য" পেজ এটি পড়ে)
-- ---------------------------------------------------------------------
create table if not exists public.app_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
insert into public.app_migrations (name) values ('20261218000000_core_schema') on conflict do nothing;

-- ===== 20261218000001_security_rls_storage.sql =====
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

-- ===== 20261218000002_seed_defaults.sql =====
-- =====================================================================
-- চিন্তাঙ্গন / Chintangan — ধাপ ৩: শুরুর ডেটা (ক্যাটাগরি, পেজ, সেটিংস)
-- "on conflict do nothing" — ড্যাশবোর্ডে আপনার করা পরিবর্তন কখনো মুছবে না।
-- সব কিছুই পরে ড্যাশবোর্ড থেকে বদলানো যাবে।
-- =====================================================================

-- ক্যাটাগরি --------------------------------------------------------------
insert into public.categories (slug, sort_order) values
  ('world',1),('bangladesh',2),('politics',3),('business',4),('technology',5),
  ('science',6),('education',7),('sports',8),('opinion',9),('videos',10)
on conflict (slug) do nothing;

create or replace function pg_temp.cat(p_slug text, p_lang text, p_name text, p_desc text) returns void
language sql as $$
  insert into public.category_translations (category_id, lang, name, description)
  select id, p_lang, p_name, p_desc from public.categories where slug = p_slug
  on conflict (category_id, lang) do nothing
$$;

select pg_temp.cat('world','bn','বিশ্ব','বিশ্বজুড়ে গুরুত্বপূর্ণ ঘটনা ও বিশ্লেষণ।');
select pg_temp.cat('world','en','World','Important events and analysis from around the world.');
select pg_temp.cat('world','ar','العالم','أحداث وتحليلات مهمة من حول العالم.');
select pg_temp.cat('world','ur','دنیا','دنیا بھر کے اہم واقعات اور تجزیے۔');
select pg_temp.cat('bangladesh','bn','বাংলাদেশ','বাংলাদেশের সংবাদ, সমাজ ও অর্থনীতি।');
select pg_temp.cat('bangladesh','en','Bangladesh','News, society and economy from Bangladesh.');
select pg_temp.cat('bangladesh','ar','بنغلاديش','أخبار بنغلاديش ومجتمعها واقتصادها.');
select pg_temp.cat('bangladesh','ur','بنگلہ دیش','بنگلہ دیش کی خبریں، معاشرہ اور معیشت۔');
select pg_temp.cat('politics','bn','রাজনীতি','রাজনীতি ও নীতি-সংক্রান্ত প্রতিবেদন।');
select pg_temp.cat('politics','en','Politics','Reporting on politics and policy.');
select pg_temp.cat('politics','ar','سياسة','تقارير عن السياسة والسياسات العامة.');
select pg_temp.cat('politics','ur','سیاست','سیاست اور پالیسی سے متعلق رپورٹیں۔');
select pg_temp.cat('business','bn','ব্যবসা','ব্যবসা, বাজার ও অর্থনীতির খবর।');
select pg_temp.cat('business','en','Business','Business, markets and the economy.');
select pg_temp.cat('business','ar','أعمال','أخبار الأعمال والأسواق والاقتصاد.');
select pg_temp.cat('business','ur','کاروبار','کاروبار، منڈیوں اور معیشت کی خبریں۔');
select pg_temp.cat('technology','bn','প্রযুক্তি','প্রযুক্তি ও উদ্ভাবনের খবর ও ব্যাখ্যা।');
select pg_temp.cat('technology','en','Technology','Technology and innovation news and explainers.');
select pg_temp.cat('technology','ar','تكنولوجيا','أخبار وشروحات التكنولوجيا والابتكار.');
select pg_temp.cat('technology','ur','ٹیکنالوجی','ٹیکنالوجی اور جدت کی خبریں اور وضاحتیں۔');
select pg_temp.cat('science','bn','বিজ্ঞান','বিজ্ঞান ও গবেষণার প্রতিবেদন।');
select pg_temp.cat('science','en','Science','Science and research reporting.');
select pg_temp.cat('science','ar','علوم','تقارير العلوم والبحوث.');
select pg_temp.cat('science','ur','سائنس','سائنس اور تحقیق کی رپورٹیں۔');
select pg_temp.cat('education','bn','শিক্ষা','শিক্ষা ও শিক্ষাব্যবস্থার খবর।');
select pg_temp.cat('education','en','Education','Education news and perspectives.');
select pg_temp.cat('education','ar','تعليم','أخبار التعليم ووجهات النظر.');
select pg_temp.cat('education','ur','تعلیم','تعلیم کی خبریں اور نقطۂ نظر۔');
select pg_temp.cat('sports','bn','খেলাধুলা','খেলাধুলার সর্বশেষ খবর।');
select pg_temp.cat('sports','en','Sports','Latest sports coverage.');
select pg_temp.cat('sports','ar','رياضة','أحدث التغطيات الرياضية.');
select pg_temp.cat('sports','ur','کھیل','کھیلوں کی تازہ ترین خبریں۔');
select pg_temp.cat('opinion','bn','মতামত','বিশ্লেষণ ও মতামতধর্মী লেখা।');
select pg_temp.cat('opinion','en','Opinion','Analysis and opinion pieces.');
select pg_temp.cat('opinion','ar','رأي','مقالات التحليل والرأي.');
select pg_temp.cat('opinion','ur','رائے','تجزیہ اور رائے پر مبنی تحریریں۔');
select pg_temp.cat('videos','bn','ভিডিও','ভিডিও প্রতিবেদন ও মাল্টিমিডিয়া।');
select pg_temp.cat('videos','en','Videos','Video reports and multimedia.');
select pg_temp.cat('videos','ar','فيديو','تقارير مصورة ووسائط متعددة.');
select pg_temp.cat('videos','ur','ویڈیوز','ویڈیو رپورٹیں اور ملٹی میڈیا۔');

-- সাইট সেটিংস ------------------------------------------------------------
insert into public.site_settings (key, value, is_public) values
  ('site_name', '{"bn":"চিন্তাঙ্গন","en":"Chintangan","ar":"Chintangan","ur":"Chintangan"}', true),
  ('tagline', '{"bn":"শিরোনামের বাইরে। উপলব্ধির পথে।","en":"Beyond Headlines. Towards Understanding.","ar":"ما وراء العناوين.. نحو الفهم","ur":"سرخیوں سے آگے۔ فہم کی جانب۔"}', true),
  ('about_short', '{"bn":"চিন্তাঙ্গন একটি স্বাধীন ডিজিটাল মিডিয়া প্ল্যাটফর্ম। বিশ্বজুড়ে গুরুত্বপূর্ণ ঘটনা, সংবাদ ও বিশ্লেষণ পাঠকের কাছে নির্ভরযোগ্যভাবে তুলে ধরাই আমাদের লক্ষ্য।","en":"Chintangan is an independent digital media platform. Our mission is to bring important events, news, and perspectives to readers around the world.","ar":"تشينتانغان منصة إعلامية رقمية مستقلة. مهمتنا إيصال الأحداث والأخبار ووجهات النظر المهمة إلى القراء حول العالم.","ur":"چنتنگن ایک آزاد ڈیجیٹل میڈیا پلیٹ فارم ہے۔ ہمارا مقصد دنیا بھر کے قارئین تک اہم واقعات، خبریں اور نقطۂ نظر پہنچانا ہے۔"}', true),
  ('social', '{"facebook":"https://www.facebook.com/chintangan.page/","youtube":"https://www.youtube.com/@chintaangan","instagram":"https://www.instagram.com/official.chintangan/","x":"https://x.com/chintaangan"}', true),
  ('contact', '{"email":"officialchintangan@gmail.com","address":"ONLINE","founder":"MD. TAHFIJUL ISLAM"}', true),
  ('features', '{"newsletter":true,"comments":false,"reader_accounts":false,"ads":false}', true),
  ('editorial', '{"auto_publish_for_editors":true,"reading_speed_wpm":200}', false)
on conflict (key) do nothing;

-- পেজ (ড্যাশবোর্ডের "পেজ" থেকে সম্পাদনা করুন) ------------------------------
insert into public.pages (slug, kind, sort_order) values
  ('about','company',1),('contact','company',2),('advertising','company',3),('team','company',4),
  ('editorial-policy','policy',1),('corrections-policy','policy',2),('privacy-policy','policy',3),
  ('terms','policy',4),('cookie-policy','policy',5),('advertisement-policy','policy',6),('copyright-policy','policy',7)
on conflict (slug) do nothing;

create or replace function pg_temp.pg(p_slug text, p_lang text, p_title text, p_desc text, p_body text) returns void
language sql as $$
  insert into public.page_translations (page_id, lang, title, description, body)
  select id, p_lang, p_title, p_desc, p_body from public.pages where slug = p_slug
  on conflict (page_id, lang) do nothing
$$;

-- শিরোনাম ও বর্ণনা: ৪ ভাষা (অনুচ্ছেদ: বাংলা ও ইংরেজি; আরবি/উর্দু অনুচ্ছেদ পরে ড্যাশবোর্ড থেকে যোগ হবে)
select pg_temp.pg('about','ar','من نحن','تعرّف على تشينتانغان.','');
select pg_temp.pg('about','ur','ہمارے بارے میں','چنتنگن کے بارے میں جانیں۔','');
select pg_temp.pg('contact','ar','اتصل بنا','طرق التواصل معنا.','');
select pg_temp.pg('contact','ur','رابطہ کریں','ہم سے رابطے کے طریقے۔','');
select pg_temp.pg('advertising','ar','الإعلان','الإعلان مع تشينتانغان.','');
select pg_temp.pg('advertising','ur','اشتہارات','چنتنگن کے ساتھ اشتہار۔','');
select pg_temp.pg('team','ar','فريقنا','الفريق التحريري.','');
select pg_temp.pg('team','ur','ہماری ٹیم','ادارتی ٹیم۔','');
select pg_temp.pg('editorial-policy','ar','السياسة التحريرية','كيف نُعدّ الأخبار ونتحقق منها.','');
select pg_temp.pg('editorial-policy','ur','ادارتی پالیسی','ہم خبر کیسے تیار اور تصدیق کرتے ہیں۔','');
select pg_temp.pg('corrections-policy','ar','سياسة التصحيحات','كيف نتعامل مع الأخطاء.','');
select pg_temp.pg('corrections-policy','ur','اصلاح کی پالیسی','غلطیوں کی درستی کا طریقہ۔','');
select pg_temp.pg('privacy-policy','ar','سياسة الخصوصية','كيف نحمي معلوماتك.','');
select pg_temp.pg('privacy-policy','ur','رازداری کی پالیسی','ہم آپ کی معلومات کا تحفظ کیسے کرتے ہیں۔','');
select pg_temp.pg('terms','ar','الشروط والأحكام','شروط استخدام الموقع.','');
select pg_temp.pg('terms','ur','شرائط و ضوابط','سائٹ کے استعمال کی شرائط۔','');
select pg_temp.pg('cookie-policy','ar','سياسة ملفات تعريف الارتباط','كيف نستخدم ملفات تعريف الارتباط.','');
select pg_temp.pg('cookie-policy','ur','کوکی پالیسی','ہم کوکیز کیسے استعمال کرتے ہیں۔','');
select pg_temp.pg('advertisement-policy','ar','سياسة الإعلانات','قواعد الإعلانات والمحتوى الممول.','');
select pg_temp.pg('advertisement-policy','ur','اشتہاری پالیسی','اشتہارات اور اسپانسرڈ مواد کے اصول۔','');
select pg_temp.pg('copyright-policy','ar','حقوق النشر والترخيص','حقوق النشر وترخيص المحتوى.','');
select pg_temp.pg('copyright-policy','ur','کاپی رائٹ اور لائسنسنگ','کاپی رائٹ اور مواد کی لائسنسنگ۔','');

-- ইংরেজি ------------------------------------------------------------------
select pg_temp.pg('about','en','About Us','Learn about Chintangan.',
$b$<p>Chintangan is an independent, bilingual digital publishing and media platform founded by MD. TAHFIJUL ISLAM. We publish in Bengali and English, with more languages added over time.</p>
<h2>Our mission</h2><p>Beyond Headlines. Towards Understanding. We aim to bring important events, explainers, interviews, opinion and multimedia stories to readers in Bangladesh and around the world, clearly labelled and responsibly sourced.</p>
<h2>What we publish</h2><ul><li>News and special reports</li><li>Explainers and research-based articles</li><li>Interviews and features</li><li>Opinion and analysis, always labelled as such</li><li>Photo and video stories</li></ul>
<h2>Our promise</h2><p>We separate news from opinion and sponsored content, credit our sources, and correct mistakes openly. Read our Editorial Policy and Corrections Policy for details.</p>$b$);

select pg_temp.pg('contact','en','Contact Us','How to get in touch with us.',
$b$<p>We welcome tips, feedback, correction requests and partnership enquiries.</p>
<ul><li>Email: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a></li><li>Address: Online (Chintangan operates as a digital-only publication)</li></ul>
<h2>Report an error</h2><p>If you believe a story contains a factual error, write to us with the link and the correction you suggest. See our Corrections Policy.</p>
<h2>Complaints</h2><p>If you have a complaint about our content, email us with the subject "Complaint". We aim to acknowledge complaints within 3 working days.</p>$b$);

select pg_temp.pg('advertising','en','Advertising','Advertising with Chintangan.',
$b$<p>Chintangan offers direct advertising and clearly labelled sponsored content. All paid content is marked, and advertising never influences our editorial decisions.</p>
<h2>Opportunities</h2><ul><li>Display advertising on selected pages</li><li>Sponsored articles, labelled "Sponsored"</li><li>Newsletter and video sponsorship (when available)</li></ul>
<p>To enquire, email <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a>. Please also read our Advertisement Policy.</p>$b$);

select pg_temp.pg('team','en','Our Team','The Chintangan editorial team.',
$b$<p>Chintangan is led by its founder, MD. TAHFIJUL ISLAM. As our editorial team grows, profiles of our editors, reporters and contributors will be published here.</p>$b$);

select pg_temp.pg('editorial-policy','en','Editorial Policy','How we report and verify.',
$b$<h2>Accuracy and verification</h2><p>We aim to publish only information we have reason to believe is true. We verify claims with reliable primary sources where possible, and we do not present unverified claims as established fact.</p>
<h2>Sources</h2><p>We credit sources and link to them where we can. When a source must remain anonymous for safety reasons, an editor must know the identity and approve the use.</p>
<h2>Independence</h2><p>Our editorial decisions are independent of advertisers, sponsors and political or commercial interests.</p>
<h2>News, opinion and sponsored content</h2><p>News reports, analysis, opinion and sponsored content are clearly labelled and kept distinct.</p>
<h2>Originality</h2><p>We do not copy other publishers' articles, photographs or videos. Images and media are used only with proper rights or licence, and credited.</p>
<h2>Fairness and dignity</h2><p>We seek comment from people criticised in our reporting, and we take particular care with children, victims of crime and vulnerable people. We do not publish content that incites hatred or violence.</p>
<h2>Review</h2><p>Stories pass from author to editor before publication. We keep an audit trail of changes.</p>$b$);

select pg_temp.pg('corrections-policy','en','Corrections Policy','How we handle corrections.',
$b$<p>We correct errors promptly and openly.</p><ul><li>Significant factual errors are corrected in the story with a visible correction note stating what changed and when.</li><li>Minor typographical fixes may be made without a note.</li><li>We keep a record of the earlier version, the editor, the time and the reason for each correction.</li><li>If a story is found to be seriously flawed, it may be withdrawn with an explanation.</li></ul>
<p>To request a correction, email <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> with the link and the details.</p>$b$);

select pg_temp.pg('privacy-policy','en','Privacy Policy','How we protect your information.',
$b$<p><em>Last updated: 18 December 2026.</em></p>
<h2>Who we are</h2><p>Chintangan (chintangan.com) is operated by its founder, MD. TAHFIJUL ISLAM. Contact: officialchintangan@gmail.com.</p>
<h2>What we collect</h2><ul><li><strong>Newsletter:</strong> your email address and language preference, only if you subscribe.</li><li><strong>Contact forms:</strong> the name, email and message you send.</li><li><strong>Staff accounts:</strong> name, email and role, for team members.</li><li><strong>Technical data:</strong> basic, aggregated usage information needed to run and secure the site.</li></ul>
<h2>How we use it</h2><p>To send the newsletters you requested, to reply to your messages, to operate and secure the site, and to understand which content is useful. We do not sell personal data.</p>
<h2>Your choices and rights</h2><p>You can unsubscribe at any time, and you may ask us to access, correct or delete your personal data by emailing us. We handle such requests in line with the data-protection and cyber-related laws in force in Bangladesh and, for readers in other regions, the laws that apply to them (for example the GDPR for readers in the European Union).</p>
<h2>Storage and security</h2><p>Data is stored with our infrastructure providers using access controls and encryption in transit. No system is perfectly secure, and we work to limit the data we hold.</p>
<h2>Children</h2><p>Our services are not directed at children under 13, and we do not knowingly collect their data.</p>
<h2>Changes</h2><p>We will update this page when our practices change.</p>$b$);

select pg_temp.pg('terms','en','Terms & Conditions','Terms of using this site.',
$b$<p><em>Last updated: 18 December 2026.</em></p>
<h2>Use of the site</h2><p>By using chintangan.com you agree to use it lawfully and not to attempt to disrupt, scrape at harmful volume, or gain unauthorised access to the site or its data.</p>
<h2>Our content</h2><p>Unless stated otherwise, text, graphics and media on Chintangan are owned by or licensed to us. You may quote short extracts with attribution and a link back; other reuse needs our written permission. See our Copyright Policy.</p>
<h2>Accuracy</h2><p>We work to be accurate but provide content "as is". Opinion pieces express the authors' views, not necessarily ours.</p>
<h2>External links</h2><p>We are not responsible for the content of other websites we link to.</p>
<h2>Limitation of liability</h2><p>To the extent permitted by law, we are not liable for losses arising from use of the site.</p>
<h2>Governing law</h2><p>These terms are governed by the laws of the People's Republic of Bangladesh.</p>
<h2>Changes</h2><p>We may update these terms; continued use means you accept the updated terms.</p>$b$);

select pg_temp.pg('cookie-policy','en','Cookie Policy','How we use cookies.',
$b$<p>Cookies are small files stored in your browser.</p>
<ul><li><strong>Essential:</strong> remember your language (NEXT_LOCALE), your light/dark theme, and keep staff signed in.</li><li><strong>Analytics and advertising:</strong> not used at this time. If we introduce them, we will ask for your consent where required and update this page.</li></ul>
<p>You can clear or block cookies in your browser settings; some features such as remembering your language may then not work.</p>$b$);

select pg_temp.pg('advertisement-policy','en','Advertisement Policy','Rules for advertising and sponsored content.',
$b$<ul><li>All advertisements and sponsored content are clearly labelled and distinguishable from editorial content.</li><li>Advertisers have no influence over our reporting, headlines or coverage.</li><li>We do not accept advertising that is unlawful, misleading, hateful, sexually explicit, or that promotes gambling, tobacco, illegal drugs or weapons.</li><li>We may refuse or remove any advertisement at our discretion.</li><li>Where third-party ad networks are used, we will disclose this in our Privacy and Cookie policies and request consent where required.</li></ul>$b$);

select pg_temp.pg('copyright-policy','en','Copyright & Licensing','Copyright and content licensing.',
$b$<h2>Our content</h2><p>© Chintangan. All rights reserved. You may share links to our stories freely. Short quotations with credit and a link are welcome.</p>
<h2>Third-party material</h2><p>We publish photographs, videos and text only when we own them, hold a licence, or have permission. Credits and licence details are shown where applicable.</p>
<h2>Report an infringement</h2><p>If you believe your copyrighted work appears on Chintangan without permission, email <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> with the link, proof of ownership and your contact details. We will review it promptly and remove infringing material. We respect the copyright law in force in Bangladesh, including the Copyright Act 2023.</p>$b$);

-- বাংলা -------------------------------------------------------------------
select pg_temp.pg('about','bn','আমাদের সম্পর্কে','চিন্তাঙ্গন সম্পর্কে জানুন।',
$b$<p>চিন্তাঙ্গন একটি স্বাধীন, দ্বিভাষিক ডিজিটাল প্রকাশনা ও মিডিয়া প্ল্যাটফর্ম, যার প্রতিষ্ঠাতা মোঃ তাহফিজুল ইসলাম। আমরা বাংলা ও ইংরেজিতে প্রকাশ করি, সময়ের সঙ্গে আরও ভাষা যুক্ত হবে।</p>
<h2>আমাদের লক্ষ্য</h2><p>শিরোনামের বাইরে। উপলব্ধির পথে। বাংলাদেশ ও বিশ্বজুড়ে পাঠকের কাছে গুরুত্বপূর্ণ ঘটনা, ব্যাখ্যামূলক লেখা, সাক্ষাৎকার, মতামত ও মাল্টিমিডিয়া প্রতিবেদন স্পষ্ট পরিচয়সহ এবং দায়িত্বশীলভাবে সূত্র উল্লেখ করে তুলে ধরাই আমাদের উদ্দেশ্য।</p>
<h2>আমরা কী প্রকাশ করি</h2><ul><li>সংবাদ ও বিশেষ প্রতিবেদন</li><li>ব্যাখ্যামূলক ও গবেষণাভিত্তিক লেখা</li><li>সাক্ষাৎকার ও ফিচার</li><li>মতামত ও বিশ্লেষণ (সবসময় আলাদাভাবে চিহ্নিত)</li><li>ছবি ও ভিডিও প্রতিবেদন</li></ul>
<h2>আমাদের অঙ্গীকার</h2><p>আমরা সংবাদ, মতামত ও স্পনসর্ড কনটেন্ট আলাদা রাখি, সূত্র উল্লেখ করি এবং ভুল হলে প্রকাশ্যে সংশোধন করি। বিস্তারিত জানতে আমাদের সম্পাদকীয় নীতিমালা ও সংশোধনী নীতিমালা পড়ুন।</p>$b$);

select pg_temp.pg('contact','bn','যোগাযোগ','আমাদের সঙ্গে যোগাযোগের মাধ্যম।',
$b$<p>আপনার তথ্য, মতামত, সংশোধনের অনুরোধ ও অংশীদারিত্বের প্রস্তাব আমরা স্বাগত জানাই।</p>
<ul><li>ইমেইল: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a></li><li>ঠিকানা: অনলাইন (চিন্তাঙ্গন শুধুমাত্র ডিজিটাল প্রকাশনা)</li></ul>
<h2>ভুল জানান</h2><p>কোনো প্রতিবেদনে তথ্যগত ভুল দেখলে লিংক ও আপনার প্রস্তাবিত সংশোধনসহ আমাদের লিখুন। আমাদের সংশোধনী নীতিমালা দেখুন।</p>
<h2>অভিযোগ</h2><p>আমাদের কনটেন্ট নিয়ে অভিযোগ থাকলে বিষয়ে "অভিযোগ" লিখে ইমেইল করুন। আমরা ৩ কর্মদিবসের মধ্যে প্রাপ্তিস্বীকার করার চেষ্টা করি।</p>$b$);

select pg_temp.pg('advertising','bn','বিজ্ঞাপন','চিন্তাঙ্গনে বিজ্ঞাপনের তথ্য।',
$b$<p>চিন্তাঙ্গনে সরাসরি বিজ্ঞাপন ও স্পষ্টভাবে চিহ্নিত স্পনসর্ড কনটেন্টের সুযোগ আছে। সব পেইড কনটেন্টে লেবেল থাকে এবং বিজ্ঞাপন কখনো আমাদের সম্পাদকীয় সিদ্ধান্তকে প্রভাবিত করে না।</p>
<h2>সুযোগ</h2><ul><li>নির্বাচিত পেজে ডিসপ্লে বিজ্ঞাপন</li><li>"স্পনসর্ড" লেবেলযুক্ত স্পনসর্ড প্রবন্ধ</li><li>নিউজলেটার ও ভিডিও স্পনসরশিপ (চালু হলে)</li></ul>
<p>যোগাযোগ: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a>। অনুগ্রহ করে আমাদের বিজ্ঞাপন নীতিমালাও পড়ুন।</p>$b$);

select pg_temp.pg('team','bn','আমাদের দল','চিন্তাঙ্গনের সম্পাদকীয় দল।',
$b$<p>চিন্তাঙ্গনের নেতৃত্বে আছেন প্রতিষ্ঠাতা মোঃ তাহফিজুল ইসলাম। সম্পাদকীয় দল বড় হলে সম্পাদক, প্রতিবেদক ও লেখকদের পরিচিতি এখানে প্রকাশ করা হবে।</p>$b$);

select pg_temp.pg('editorial-policy','bn','সম্পাদকীয় নীতিমালা','আমরা কীভাবে সংবাদ তৈরি ও যাচাই করি।',
$b$<h2>সঠিকতা ও যাচাই</h2><p>যে তথ্য সত্য বলে বিশ্বাস করার কারণ আছে, আমরা কেবল তা-ই প্রকাশ করতে চাই। সম্ভব হলে নির্ভরযোগ্য প্রাথমিক সূত্রে তথ্য যাচাই করি এবং অযাচাইকৃত দাবিকে প্রতিষ্ঠিত তথ্য হিসেবে উপস্থাপন করি না।</p>
<h2>সূত্র</h2><p>যেখানে সম্ভব সূত্রের উল্লেখ ও লিংক দিই। নিরাপত্তার কারণে সূত্র গোপন রাখতে হলে সম্পাদককে অবশ্যই পরিচয় জানতে ও ব্যবহারের অনুমোদন দিতে হবে।</p>
<h2>স্বাধীনতা</h2><p>আমাদের সম্পাদকীয় সিদ্ধান্ত বিজ্ঞাপনদাতা, স্পনসর এবং রাজনৈতিক বা বাণিজ্যিক স্বার্থ থেকে স্বাধীন।</p>
<h2>সংবাদ, মতামত ও স্পনসর্ড কনটেন্ট</h2><p>সংবাদ প্রতিবেদন, বিশ্লেষণ, মতামত ও স্পনসর্ড কনটেন্ট স্পষ্টভাবে চিহ্নিত ও আলাদা রাখা হয়।</p>
<h2>মৌলিকত্ব</h2><p>আমরা অন্য প্রকাশকের লেখা, ছবি বা ভিডিও নকল করি না। ছবি ও মিডিয়া কেবল যথাযথ অধিকার বা লাইসেন্স থাকলে এবং কৃতজ্ঞতা স্বীকারসহ ব্যবহার করা হয়।</p>
<h2>ন্যায্যতা ও মর্যাদা</h2><p>প্রতিবেদনে সমালোচিত ব্যক্তির বক্তব্য নেওয়ার চেষ্টা করি এবং শিশু, অপরাধের শিকার ও ঝুঁকিপূর্ণ মানুষের ক্ষেত্রে বিশেষ সতর্কতা অবলম্বন করি। ঘৃণা বা সহিংসতা উসকে দেয় এমন কনটেন্ট প্রকাশ করি না।</p>
<h2>পর্যালোচনা</h2><p>প্রকাশের আগে লেখা লেখক থেকে সম্পাদকের কাছে যায়। পরিবর্তনের হিসাব (অডিট ট্রেইল) সংরক্ষিত থাকে।</p>$b$);

select pg_temp.pg('corrections-policy','bn','সংশোধনী নীতিমালা','ভুল সংশোধনের নীতি।',
$b$<p>আমরা ভুল দ্রুত ও প্রকাশ্যে সংশোধন করি।</p><ul><li>গুরুতর তথ্যগত ভুল প্রতিবেদনেই সংশোধন করা হয় এবং কী ও কখন বদলানো হয়েছে তা জানিয়ে দৃশ্যমান সংশোধনী-নোট থাকে।</li><li>সামান্য বানান বা টাইপের ভুল নোট ছাড়াই ঠিক করা হতে পারে।</li><li>প্রতিটি সংশোধনের আগের সংস্করণ, সম্পাদক, সময় ও কারণ সংরক্ষিত থাকে।</li><li>কোনো প্রতিবেদন মারাত্মক ত্রুটিপূর্ণ প্রমাণিত হলে ব্যাখ্যাসহ তা প্রত্যাহার করা হতে পারে।</li></ul>
<p>সংশোধনের অনুরোধ জানাতে লিংক ও বিবরণসহ <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> ঠিকানায় লিখুন।</p>$b$);

select pg_temp.pg('privacy-policy','bn','গোপনীয়তা নীতি','আপনার তথ্যের গোপনীয়তা।',
$b$<p><em>সর্বশেষ হালনাগাদ: ১৮ ডিসেম্বর ২০২৬।</em></p>
<h2>আমরা কারা</h2><p>চিন্তাঙ্গন (chintangan.com) পরিচালনা করেন প্রতিষ্ঠাতা মোঃ তাহফিজুল ইসলাম। যোগাযোগ: officialchintangan@gmail.com।</p>
<h2>আমরা কী তথ্য সংগ্রহ করি</h2><ul><li><strong>নিউজলেটার:</strong> সাবস্ক্রাইব করলে কেবল আপনার ইমেইল ও ভাষার পছন্দ।</li><li><strong>যোগাযোগ ফর্ম:</strong> আপনার পাঠানো নাম, ইমেইল ও বার্তা।</li><li><strong>স্টাফ অ্যাকাউন্ট:</strong> দলের সদস্যদের নাম, ইমেইল ও ভূমিকা।</li><li><strong>প্রযুক্তিগত তথ্য:</strong> সাইট চালানো ও সুরক্ষিত রাখতে প্রয়োজনীয় মৌলিক, সমষ্টিগত ব্যবহার-তথ্য।</li></ul>
<h2>কীভাবে ব্যবহার করি</h2><p>আপনার অনুরোধ করা নিউজলেটার পাঠাতে, বার্তার উত্তর দিতে, সাইট চালাতে ও সুরক্ষিত রাখতে এবং কোন কনটেন্ট উপকারী তা বুঝতে। আমরা ব্যক্তিগত তথ্য বিক্রি করি না।</p>
<h2>আপনার পছন্দ ও অধিকার</h2><p>যেকোনো সময় আনসাবস্ক্রাইব করতে পারেন এবং ইমেইল করে আপনার ব্যক্তিগত তথ্য দেখা, সংশোধন বা মুছে ফেলার অনুরোধ করতে পারেন। আমরা বাংলাদেশে বলবৎ তথ্য-সুরক্ষা ও সাইবার-সংক্রান্ত আইন এবং অন্য অঞ্চলের পাঠকদের ক্ষেত্রে তাদের প্রযোজ্য আইন (যেমন ইউরোপীয় ইউনিয়নের পাঠকদের জন্য GDPR) অনুসারে এসব অনুরোধ নিষ্পত্তি করি।</p>
<h2>সংরক্ষণ ও নিরাপত্তা</h2><p>তথ্য আমাদের অবকাঠামো-সেবাদাতাদের কাছে প্রবেশাধিকার-নিয়ন্ত্রণ ও ট্রানজিট-এনক্রিপশনসহ সংরক্ষিত থাকে। কোনো ব্যবস্থাই সম্পূর্ণ নিরাপদ নয়; তাই আমরা যতটা সম্ভব কম তথ্য রাখার চেষ্টা করি।</p>
<h2>শিশু</h2><p>আমাদের সেবা ১৩ বছরের কম বয়সী শিশুদের জন্য নয় এবং আমরা জেনেশুনে তাদের তথ্য সংগ্রহ করি না।</p>
<h2>পরিবর্তন</h2><p>আমাদের চর্চা বদলালে এই পেজ হালনাগাদ করা হবে।</p>$b$);

select pg_temp.pg('terms','bn','ব্যবহারের শর্তাবলি','সাইট ব্যবহারের শর্ত।',
$b$<p><em>সর্বশেষ হালনাগাদ: ১৮ ডিসেম্বর ২০২৬।</em></p>
<h2>সাইট ব্যবহার</h2><p>chintangan.com ব্যবহার করে আপনি আইনসম্মতভাবে ব্যবহার করতে এবং সাইট বা তার তথ্যে বিঘ্ন সৃষ্টি, ক্ষতিকর মাত্রায় স্ক্র্যাপিং বা অননুমোদিত প্রবেশের চেষ্টা না করতে সম্মত হচ্ছেন।</p>
<h2>আমাদের কনটেন্ট</h2><p>ভিন্নভাবে উল্লেখ না থাকলে চিন্তাঙ্গনের লেখা, গ্রাফিক্স ও মিডিয়া আমাদের মালিকানাধীন বা আমাদের জন্য লাইসেন্সকৃত। সূত্র ও লিংকসহ সংক্ষিপ্ত উদ্ধৃতি ব্যবহার করা যাবে; অন্য পুনর্ব্যবহারে আমাদের লিখিত অনুমতি লাগবে। কপিরাইট নীতিমালা দেখুন।</p>
<h2>সঠিকতা</h2><p>আমরা সঠিক হওয়ার চেষ্টা করি, তবে কনটেন্ট "যেমন আছে" ভিত্তিতে দেওয়া হয়। মতামতধর্মী লেখায় লেখকের মত প্রকাশ পায়, যা আমাদের মত নাও হতে পারে।</p>
<h2>বাহ্যিক লিংক</h2><p>আমরা যেসব ওয়েবসাইটের লিংক দিই, সেগুলোর বিষয়বস্তুর দায় আমাদের নয়।</p>
<h2>দায়ের সীমা</h2><p>আইন যতটুকু অনুমতি দেয়, সাইট ব্যবহারজনিত ক্ষতির দায় আমরা বহন করি না।</p>
<h2>প্রযোজ্য আইন</h2><p>এই শর্তাবলি গণপ্রজাতন্ত্রী বাংলাদেশের আইন দ্বারা পরিচালিত।</p>
<h2>পরিবর্তন</h2><p>আমরা শর্তাবলি হালনাগাদ করতে পারি; ব্যবহার চালিয়ে গেলে হালনাগাদকৃত শর্ত মেনে নেওয়া হবে।</p>$b$);

select pg_temp.pg('cookie-policy','bn','কুকি নীতি','কুকি ব্যবহারের তথ্য।',
$b$<p>কুকি হলো আপনার ব্রাউজারে সংরক্ষিত ছোট ফাইল।</p>
<ul><li><strong>অপরিহার্য:</strong> আপনার ভাষা (NEXT_LOCALE), লাইট/ডার্ক থিম মনে রাখা এবং স্টাফদের সাইন-ইন বজায় রাখা।</li><li><strong>অ্যানালিটিক্স ও বিজ্ঞাপন:</strong> বর্তমানে ব্যবহৃত হয় না। চালু করলে প্রয়োজনে আপনার সম্মতি নেব ও এই পেজ হালনাগাদ করব।</li></ul>
<p>ব্রাউজার সেটিংসে কুকি মুছে ফেলতে বা ব্লক করতে পারেন; তবে তখন ভাষা মনে রাখার মতো কিছু সুবিধা কাজ নাও করতে পারে।</p>$b$);

select pg_temp.pg('advertisement-policy','bn','বিজ্ঞাপন নীতিমালা','বিজ্ঞাপন ও স্পনসর্ড কনটেন্টের নিয়ম।',
$b$<ul><li>সব বিজ্ঞাপন ও স্পনসর্ড কনটেন্ট স্পষ্টভাবে চিহ্নিত এবং সম্পাদকীয় কনটেন্ট থেকে আলাদা।</li><li>আমাদের প্রতিবেদন, শিরোনাম বা কভারেজে বিজ্ঞাপনদাতার কোনো প্রভাব নেই।</li><li>বেআইনি, বিভ্রান্তিকর, ঘৃণামূলক, অশ্লীল, কিংবা জুয়া, তামাক, অবৈধ মাদক বা অস্ত্রের প্রচারমূলক বিজ্ঞাপন আমরা গ্রহণ করি না।</li><li>যেকোনো বিজ্ঞাপন প্রত্যাখ্যান বা সরিয়ে দেওয়ার অধিকার আমাদের আছে।</li><li>তৃতীয় পক্ষের বিজ্ঞাপন নেটওয়ার্ক ব্যবহার করলে গোপনীয়তা ও কুকি নীতিতে তা জানানো হবে এবং প্রয়োজনে সম্মতি নেওয়া হবে।</li></ul>$b$);

select pg_temp.pg('copyright-policy','bn','কপিরাইট ও লাইসেন্সিং','কপিরাইট ও কনটেন্ট লাইসেন্স।',
$b$<h2>আমাদের কনটেন্ট</h2><p>© চিন্তাঙ্গন। সর্বস্বত্ব সংরক্ষিত। আমাদের প্রতিবেদনের লিংক আপনি স্বাধীনভাবে শেয়ার করতে পারেন। সূত্র ও লিংকসহ সংক্ষিপ্ত উদ্ধৃতি স্বাগত।</p>
<h2>তৃতীয় পক্ষের উপাদান</h2><p>আমরা ছবি, ভিডিও ও লেখা কেবল তখনই প্রকাশ করি যখন তা আমাদের নিজস্ব, লাইসেন্সকৃত বা অনুমতিপ্রাপ্ত। প্রযোজ্য ক্ষেত্রে কৃতজ্ঞতা ও লাইসেন্সের তথ্য দেখানো হয়।</p>
<h2>লঙ্ঘনের অভিযোগ</h2><p>আপনার কপিরাইটযুক্ত কাজ অনুমতি ছাড়া চিন্তাঙ্গনে এসেছে মনে করলে লিংক, মালিকানার প্রমাণ ও যোগাযোগের তথ্যসহ <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> ঠিকানায় লিখুন। আমরা দ্রুত পর্যালোচনা করে লঙ্ঘনকারী উপাদান সরিয়ে দেব। আমরা বাংলাদেশে বলবৎ কপিরাইট আইন, কপিরাইট আইন ২০২৩ সহ, মেনে চলি।</p>$b$);

insert into public.app_migrations (name) values ('20261218000002_seed_defaults') on conflict do nothing;

-- ===== 20261219000003_ar_ur_page_bodies.sql =====
-- =====================================================================
-- চিন্তাঙ্গন — ধাপ ৪: আরবি ও উর্দু পেজের পূর্ণ লেখা
-- শুধু ফাঁকা (body = '') পেজ ভরে। ড্যাশবোর্ডে আপনার লেখা কিছু কখনো বদলায় না।
-- নোট: আইনি লেখাগুলো খসড়া; চালুর আগে আইনজীবী/অনুবাদক দিয়ে দেখিয়ে নিন।
-- =====================================================================

create or replace function pg_temp.fill(p_slug text, p_lang text, p_body text) returns void
language sql as $$
  update public.page_translations t set body = p_body
  from public.pages p
  where p.id = t.page_id and p.slug = p_slug and t.lang = p_lang and coalesce(t.body,'') = ''
$$;

-- ===================== العربية =====================
select pg_temp.fill('about','ar',
$b$<p>تشينتانغان منصة نشر رقمي وإعلام مستقلة ثنائية اللغة أسسها MD. TAHFIJUL ISLAM. ننشر بالبنغالية والإنجليزية، وستُضاف لغات أخرى مع الوقت.</p>
<h2>رسالتنا</h2><p>ما وراء العناوين. نحو الفهم. نسعى إلى إيصال الأحداث المهمة والتقارير التفسيرية والمقابلات والآراء والقصص المتعددة الوسائط إلى القرّاء في بنغلاديش وحول العالم، بتصنيف واضح ومصادر موثوقة.</p>
<h2>ماذا ننشر</h2><ul><li>الأخبار والتقارير الخاصة</li><li>المواد التفسيرية والمقالات المبنية على البحث</li><li>المقابلات والتحقيقات الصحفية المطوّلة</li><li>الرأي والتحليل، مع الإشارة إليهما دائمًا</li><li>القصص المصوّرة والمرئية</li></ul>
<h2>وعدنا</h2><p>نفصل بين الخبر والرأي والمحتوى الممول، وننسب المعلومات إلى مصادرها، ونصحح أخطاءنا علنًا. اطّلع على سياستنا التحريرية وسياسة التصحيحات لمعرفة التفاصيل.</p>$b$);

select pg_temp.fill('contact','ar',
$b$<p>نرحّب بالمعلومات والملاحظات وطلبات التصحيح واستفسارات الشراكة.</p>
<ul><li>البريد الإلكتروني: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a></li><li>العنوان: عبر الإنترنت (تشينتانغان مطبوعة رقمية فقط)</li></ul>
<h2>الإبلاغ عن خطأ</h2><p>إذا رأيت أن خبرًا يتضمن خطأً في الوقائع، فراسلنا مع رابط الخبر والتصحيح المقترح. راجع سياسة التصحيحات.</p>
<h2>الشكاوى</h2><p>إذا كانت لديك شكوى بشأن محتوانا فراسلنا بعنوان «شكوى». نسعى إلى الرد على الشكاوى خلال 3 أيام عمل.</p>$b$);

select pg_temp.fill('advertising','ar',
$b$<p>تقدّم تشينتانغان إعلانات مباشرة ومحتوى ممولًا موسومًا بوضوح. يُشار إلى كل محتوى مدفوع، ولا يؤثر الإعلان في قراراتنا التحريرية إطلاقًا.</p>
<h2>الفرص المتاحة</h2><ul><li>إعلانات عرضية في صفحات مختارة</li><li>مقالات ممولة موسومة بعبارة «ممول»</li><li>رعاية النشرة البريدية والفيديو (عند توفرها)</li></ul>
<p>للاستفسار راسل <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a>. يُرجى أيضًا قراءة سياسة الإعلانات.</p>$b$);

select pg_temp.fill('team','ar',
$b$<p>يقود تشينتانغان مؤسسها MD. TAHFIJUL ISLAM. وكلما نما فريقنا التحريري ستُنشر هنا نبذات عن المحررين والمراسلين والمساهمين.</p>$b$);

select pg_temp.fill('editorial-policy','ar',
$b$<h2>الدقة والتحقق</h2><p>نهدف إلى نشر المعلومات التي لدينا ما يدعو إلى الاعتقاد بصحتها فقط. نتحقق من الادعاءات عبر مصادر أولية موثوقة قدر الإمكان، ولا نعرض الادعاءات غير المؤكدة على أنها حقائق ثابتة.</p>
<h2>المصادر</h2><p>ننسب المعلومات إلى مصادرها ونضع الروابط حيثما أمكن. وعندما يتعين إبقاء مصدر مجهولًا لدواعي السلامة، يجب أن يعرف أحد المحررين هويته ويوافق على استخدامه.</p>
<h2>الاستقلالية</h2><p>قراراتنا التحريرية مستقلة عن المعلنين والرعاة والمصالح السياسية أو التجارية.</p>
<h2>الأخبار والرأي والمحتوى الممول</h2><p>التقارير الإخبارية والتحليل والرأي والمحتوى الممول موسومة بوضوح ومفصولة بعضها عن بعض.</p>
<h2>الأصالة</h2><p>لا ننسخ مقالات الناشرين الآخرين ولا صورهم ولا مقاطعهم المرئية. نستخدم الصور والوسائط فقط بحقوق أو ترخيص مناسب مع ذكر المصدر.</p>
<h2>الإنصاف والكرامة</h2><p>نطلب تعليق من انتُقدوا في تقاريرنا، ونتوخى عناية خاصة مع الأطفال وضحايا الجريمة والفئات الضعيفة. ولا ننشر محتوى يحرّض على الكراهية أو العنف.</p>
<h2>المراجعة</h2><p>تمرّ المواد من الكاتب إلى المحرر قبل النشر، ونحتفظ بسجل تدقيق للتعديلات.</p>$b$);

select pg_temp.fill('corrections-policy','ar',
$b$<p>نصحح الأخطاء بسرعة وعلانية.</p><ul><li>تُصحَّح الأخطاء الواقعية الجوهرية داخل الخبر مع ملاحظة تصحيح ظاهرة تبيّن ما تغيّر ومتى.</li><li>قد تُجرى التصحيحات الطباعية البسيطة دون ملاحظة.</li><li>نحتفظ بسجل للنسخة السابقة واسم المحرر والوقت وسبب كل تصحيح.</li><li>إذا تبيّن أن خبرًا معيب بشكل جسيم فقد يُسحب مع توضيح السبب.</li></ul>
<p>لطلب تصحيح راسل <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> مع الرابط والتفاصيل.</p>$b$);

select pg_temp.fill('privacy-policy','ar',
$b$<p><em>آخر تحديث: 18 ديسمبر 2026.</em></p>
<h2>من نحن</h2><p>يُدير تشينتانغان (chintangan.com) مؤسسه MD. TAHFIJUL ISLAM. للتواصل: officialchintangan@gmail.com.</p>
<h2>ما الذي نجمعه</h2><ul><li><strong>النشرة البريدية:</strong> عنوان بريدك الإلكتروني وتفضيل اللغة، فقط إذا اشتركت.</li><li><strong>نماذج الاتصال:</strong> الاسم والبريد والرسالة التي ترسلها.</li><li><strong>حسابات الفريق:</strong> الاسم والبريد والدور لأعضاء الفريق.</li><li><strong>البيانات التقنية:</strong> معلومات استخدام أساسية مجمّعة لازمة لتشغيل الموقع وتأمينه.</li></ul>
<h2>كيف نستخدمها</h2><p>لإرسال النشرات التي طلبتها، وللرد على رسائلك، ولتشغيل الموقع وتأمينه، ولمعرفة المحتوى المفيد. نحن لا نبيع البيانات الشخصية.</p>
<h2>خياراتك وحقوقك</h2><p>يمكنك إلغاء الاشتراك في أي وقت، ويمكنك أن تطلب منا الاطلاع على بياناتك الشخصية أو تصحيحها أو حذفها عبر مراسلتنا. نعالج هذه الطلبات وفق قوانين حماية البيانات والقوانين السيبرانية السارية في بنغلاديش، وبالنسبة للقرّاء في مناطق أخرى وفق القوانين المنطبقة عليهم (مثل اللائحة العامة لحماية البيانات GDPR للقرّاء في الاتحاد الأوروبي).</p>
<h2>التخزين والأمان</h2><p>تُخزَّن البيانات لدى مزوّدي البنية التحتية لدينا مع ضوابط وصول وتشفير أثناء النقل. لا يوجد نظام آمن تمامًا، ونعمل على تقليل البيانات التي نحتفظ بها.</p>
<h2>الأطفال</h2><p>خدماتنا غير موجهة للأطفال دون 13 عامًا، ولا نجمع بياناتهم عن علم.</p>
<h2>التغييرات</h2><p>سنحدّث هذه الصفحة عند تغيّر ممارساتنا.</p>$b$);

select pg_temp.fill('terms','ar',
$b$<p><em>آخر تحديث: 18 ديسمبر 2026.</em></p>
<h2>استخدام الموقع</h2><p>باستخدامك chintangan.com فإنك توافق على استخدامه بصورة قانونية، وألا تحاول تعطيله أو سحب بياناته بحجم ضار أو الوصول غير المصرّح به إلى الموقع أو بياناته.</p>
<h2>محتوانا</h2><p>ما لم يُذكر خلاف ذلك، فإن النصوص والرسومات والوسائط على تشينتانغان مملوكة لنا أو مرخّصة لنا. يجوز لك اقتباس مقتطفات قصيرة مع الإشارة إلى المصدر ورابط العودة؛ وأي إعادة استخدام أخرى تتطلب إذنًا كتابيًا منا. راجع سياسة حقوق النشر.</p>
<h2>الدقة</h2><p>نعمل على الدقة لكننا نقدّم المحتوى «كما هو». مقالات الرأي تعبّر عن آراء كاتبيها وليس بالضرورة عن رأينا.</p>
<h2>الروابط الخارجية</h2><p>لسنا مسؤولين عن محتوى المواقع الأخرى التي نربط بها.</p>
<h2>حدود المسؤولية</h2><p>في الحدود التي يسمح بها القانون، لا نتحمل مسؤولية الخسائر الناشئة عن استخدام الموقع.</p>
<h2>القانون الواجب التطبيق</h2><p>تخضع هذه الشروط لقوانين جمهورية بنغلاديش الشعبية.</p>
<h2>التغييرات</h2><p>قد نحدّث هذه الشروط، واستمرارك في الاستخدام يعني قبولك للشروط المحدّثة.</p>$b$);

select pg_temp.fill('cookie-policy','ar',
$b$<p>ملفات تعريف الارتباط (الكوكيز) ملفات صغيرة تُخزَّن في متصفحك.</p>
<ul><li><strong>الأساسية:</strong> تتذكر لغتك (NEXT_LOCALE) ومظهرك الفاتح/الداكن، وتُبقي أعضاء الفريق مسجّلي الدخول.</li><li><strong>التحليلات والإعلانات:</strong> غير مستخدمة حاليًا. وإذا أدخلناها فسنطلب موافقتك عند الاقتضاء ونحدّث هذه الصفحة.</li></ul>
<p>يمكنك حذف الكوكيز أو حظرها من إعدادات المتصفح؛ وقد لا تعمل حينها بعض الميزات مثل تذكّر لغتك.</p>$b$);

select pg_temp.fill('advertisement-policy','ar',
$b$<ul><li>جميع الإعلانات والمحتوى الممول موسومة بوضوح ويمكن تمييزها عن المحتوى التحريري.</li><li>لا يملك المعلنون أي تأثير في تقاريرنا أو عناوينا أو تغطيتنا.</li><li>لا نقبل إعلانات مخالفة للقانون أو مضللة أو تحضّ على الكراهية أو إباحية، أو تروّج للقمار أو التبغ أو المخدرات المحظورة أو الأسلحة.</li><li>يحق لنا رفض أي إعلان أو إزالته وفق تقديرنا.</li><li>عند استخدام شبكات إعلانية تابعة لجهات خارجية سنفصح عن ذلك في سياستي الخصوصية والكوكيز ونطلب الموافقة عند الاقتضاء.</li></ul>$b$);

select pg_temp.fill('copyright-policy','ar',
$b$<h2>محتوانا</h2><p>© تشينتانغان. جميع الحقوق محفوظة. يمكنك مشاركة روابط أخبارنا بحرية. ونرحّب بالاقتباسات القصيرة مع ذكر المصدر ووضع رابط.</p>
<h2>مواد الأطراف الثالثة</h2><p>ننشر الصور ومقاطع الفيديو والنصوص فقط عندما نملكها أو نحمل ترخيصًا بها أو إذنًا باستخدامها. وتُذكر النسبة وتفاصيل الترخيص حيثما انطبق ذلك.</p>
<h2>الإبلاغ عن انتهاك</h2><p>إذا رأيت أن عملًا محميًا بحقوق النشر يخصك ظهر على تشينتانغان دون إذن، فراسل <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> مع الرابط وإثبات الملكية وبيانات الاتصال بك. سنراجع الأمر سريعًا ونزيل المواد المخالفة. نحترم قانون حقوق النشر المعمول به في بنغلاديش، بما فيه قانون حقوق النشر لسنة 2023.</p>$b$);

-- ===================== اردو =====================
select pg_temp.fill('about','ur',
$b$<p>چنتنگن ایک آزاد، دو لسانی ڈیجیٹل پبلشنگ اور میڈیا پلیٹ فارم ہے جس کی بنیاد MD. TAHFIJUL ISLAM نے رکھی۔ ہم بنگلہ اور انگریزی میں شائع کرتے ہیں، اور وقت کے ساتھ مزید زبانیں شامل کی جائیں گی۔</p>
<h2>ہمارا مشن</h2><p>سرخیوں سے آگے۔ سمجھ کی طرف۔ ہم اہم واقعات، وضاحتی رپورٹیں، انٹرویوز، رائے اور ملٹی میڈیا کہانیاں بنگلہ دیش اور دنیا بھر کے قارئین تک واضح لیبل اور ذمہ دارانہ ذرائع کے ساتھ پہنچانا چاہتے ہیں۔</p>
<h2>ہم کیا شائع کرتے ہیں</h2><ul><li>خبریں اور خصوصی رپورٹیں</li><li>وضاحتی اور تحقیق پر مبنی مضامین</li><li>انٹرویوز اور فیچرز</li><li>رائے اور تجزیہ، جن پر ہمیشہ اسی کا لیبل ہوتا ہے</li><li>تصویری اور ویڈیو کہانیاں</li></ul>
<h2>ہمارا وعدہ</h2><p>ہم خبر کو رائے اور اسپانسرڈ مواد سے الگ رکھتے ہیں، ذرائع کا حوالہ دیتے ہیں اور غلطیوں کی کھلے عام اصلاح کرتے ہیں۔ تفصیل کے لیے ہماری ادارتی پالیسی اور اصلاح کی پالیسی پڑھیں۔</p>$b$);

select pg_temp.fill('contact','ur',
$b$<p>ہم اطلاعات، تاثرات، اصلاح کی درخواستوں اور شراکت داری کی پوچھ گچھ کا خیر مقدم کرتے ہیں۔</p>
<ul><li>ای میل: <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a></li><li>پتہ: آن لائن (چنتنگن صرف ڈیجیٹل اشاعت ہے)</li></ul>
<h2>غلطی کی اطلاع دیں</h2><p>اگر آپ کو لگتا ہے کہ کسی خبر میں حقائق کی غلطی ہے تو لنک اور مجوزہ اصلاح کے ساتھ ہمیں لکھیں۔ ہماری اصلاح کی پالیسی دیکھیں۔</p>
<h2>شکایات</h2><p>ہمارے مواد کے بارے میں شکایت ہو تو موضوع میں «شکایت» لکھ کر ای میل کریں۔ ہم 3 کاروباری دنوں کے اندر شکایت کی وصولی کی تصدیق کرنے کی کوشش کرتے ہیں۔</p>$b$);

select pg_temp.fill('advertising','ur',
$b$<p>چنتنگن براہِ راست اشتہارات اور واضح لیبل والا اسپانسرڈ مواد پیش کرتا ہے۔ ہر ادا شدہ مواد پر نشان لگایا جاتا ہے، اور اشتہارات ہمارے ادارتی فیصلوں پر کبھی اثر انداز نہیں ہوتے۔</p>
<h2>مواقع</h2><ul><li>منتخب صفحات پر ڈسپلے اشتہارات</li><li>«اسپانسرڈ» کے لیبل کے ساتھ اسپانسرڈ مضامین</li><li>نیوز لیٹر اور ویڈیو کی اسپانسرشپ (دستیابی پر)</li></ul>
<p>معلومات کے لیے <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> پر ای میل کریں۔ براہِ کرم ہماری اشتہاری پالیسی بھی پڑھیں۔</p>$b$);

select pg_temp.fill('team','ur',
$b$<p>چنتنگن کی قیادت اس کے بانی MD. TAHFIJUL ISLAM کر رہے ہیں۔ جیسے جیسے ہماری ادارتی ٹیم بڑھے گی، ایڈیٹرز، رپورٹرز اور معاونین کے تعارف یہاں شائع کیے جائیں گے۔</p>$b$);

select pg_temp.fill('editorial-policy','ur',
$b$<h2>درستگی اور تصدیق</h2><p>ہم صرف وہی معلومات شائع کرنے کی کوشش کرتے ہیں جن کے درست ہونے کا ہمارے پاس جواز ہو۔ جہاں ممکن ہو ہم دعووں کی تصدیق قابلِ اعتماد بنیادی ذرائع سے کرتے ہیں، اور غیر تصدیق شدہ دعووں کو مسلمہ حقیقت کے طور پر پیش نہیں کرتے۔</p>
<h2>ذرائع</h2><p>ہم ذرائع کا حوالہ دیتے ہیں اور جہاں ممکن ہو ان کا لنک دیتے ہیں۔ اگر حفاظتی وجوہ سے کسی ذریعے کو پوشیدہ رکھنا پڑے تو کسی ایڈیٹر کو اس کی شناخت معلوم ہونا اور استعمال کی منظوری دینا لازم ہے۔</p>
<h2>آزادی</h2><p>ہمارے ادارتی فیصلے اشتہار دہندگان، اسپانسرز اور سیاسی یا تجارتی مفادات سے آزاد ہیں۔</p>
<h2>خبر، رائے اور اسپانسرڈ مواد</h2><p>خبری رپورٹیں، تجزیہ، رائے اور اسپانسرڈ مواد واضح طور پر لیبل شدہ اور ایک دوسرے سے الگ رکھے جاتے ہیں۔</p>
<h2>اصلیت</h2><p>ہم دوسرے اداروں کے مضامین، تصاویر یا ویڈیوز کی نقل نہیں کرتے۔ تصاویر اور میڈیا صرف مناسب حقوق یا لائسنس کے ساتھ اور حوالے سمیت استعمال ہوتے ہیں۔</p>
<h2>انصاف اور وقار</h2><p>ہم اپنی رپورٹنگ میں جن پر تنقید ہو ان کا مؤقف لیتے ہیں، اور بچوں، جرائم کے متاثرین اور کمزور افراد کے معاملے میں خاص احتیاط برتتے ہیں۔ ہم نفرت یا تشدد پر اکسانے والا مواد شائع نہیں کرتے۔</p>
<h2>جائزہ</h2><p>اشاعت سے پہلے خبر مصنف سے ایڈیٹر تک جاتی ہے۔ ہم تبدیلیوں کا آڈٹ ریکارڈ رکھتے ہیں۔</p>$b$);

select pg_temp.fill('corrections-policy','ur',
$b$<p>ہم غلطیوں کی فوری اور کھلے عام اصلاح کرتے ہیں۔</p><ul><li>حقائق کی اہم غلطیاں خبر ہی میں درست کی جاتی ہیں اور ایک نمایاں اصلاحی نوٹ میں بتایا جاتا ہے کہ کیا اور کب بدلا گیا۔</li><li>معمولی املا کی درستیاں بغیر نوٹ کے کی جا سکتی ہیں۔</li><li>ہم ہر اصلاح کے لیے پچھلا ورژن، ایڈیٹر، وقت اور وجہ کا ریکارڈ رکھتے ہیں۔</li><li>اگر کوئی خبر سنگین طور پر ناقص ثابت ہو تو وضاحت کے ساتھ واپس لی جا سکتی ہے۔</li></ul>
<p>اصلاح کی درخواست کے لیے لنک اور تفصیلات کے ساتھ <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> پر ای میل کریں۔</p>$b$);

select pg_temp.fill('privacy-policy','ur',
$b$<p><em>آخری تازہ کاری: 18 دسمبر 2026۔</em></p>
<h2>ہم کون ہیں</h2><p>چنتنگن (chintangan.com) کو اس کے بانی MD. TAHFIJUL ISLAM چلاتے ہیں۔ رابطہ: officialchintangan@gmail.com۔</p>
<h2>ہم کیا جمع کرتے ہیں</h2><ul><li><strong>نیوز لیٹر:</strong> آپ کا ای میل پتہ اور زبان کی ترجیح، صرف اس صورت میں جب آپ سبسکرائب کریں۔</li><li><strong>رابطہ فارم:</strong> آپ کا بھیجا ہوا نام، ای میل اور پیغام۔</li><li><strong>اسٹاف اکاؤنٹس:</strong> ٹیم ارکان کا نام، ای میل اور کردار۔</li><li><strong>تکنیکی ڈیٹا:</strong> سائٹ چلانے اور محفوظ رکھنے کے لیے درکار بنیادی، مجموعی استعمال کی معلومات۔</li></ul>
<h2>ہم اسے کیسے استعمال کرتے ہیں</h2><p>آپ کے مطلوبہ نیوز لیٹر بھیجنے، آپ کے پیغامات کا جواب دینے، سائٹ چلانے اور محفوظ رکھنے، اور یہ سمجھنے کے لیے کہ کون سا مواد مفید ہے۔ ہم ذاتی ڈیٹا فروخت نہیں کرتے۔</p>
<h2>آپ کے اختیارات اور حقوق</h2><p>آپ کسی بھی وقت سبسکرپشن ختم کر سکتے ہیں، اور ہمیں ای میل کر کے اپنے ذاتی ڈیٹا تک رسائی، اس کی درستی یا حذف کرنے کی درخواست کر سکتے ہیں۔ ہم ایسی درخواستیں بنگلہ دیش میں نافذ ڈیٹا کے تحفظ اور سائبر سے متعلق قوانین کے مطابق، اور دوسرے خطوں کے قارئین کے لیے ان پر لاگو قوانین (مثلاً یورپی یونین کے قارئین کے لیے GDPR) کے مطابق نمٹاتے ہیں۔</p>
<h2>ذخیرہ اور سلامتی</h2><p>ڈیٹا ہمارے انفراسٹرکچر فراہم کنندگان کے پاس رسائی کے کنٹرول اور ترسیل کے دوران خفیہ کاری کے ساتھ محفوظ ہوتا ہے۔ کوئی نظام مکمل طور پر محفوظ نہیں ہوتا، اور ہم اپنے پاس رکھے جانے والے ڈیٹا کو محدود رکھنے کی کوشش کرتے ہیں۔</p>
<h2>بچے</h2><p>ہماری خدمات 13 سال سے کم عمر بچوں کے لیے نہیں ہیں، اور ہم جان بوجھ کر ان کا ڈیٹا جمع نہیں کرتے۔</p>
<h2>تبدیلیاں</h2><p>جب ہمارے طریقے بدلیں گے تو ہم یہ صفحہ اپ ڈیٹ کریں گے۔</p>$b$);

select pg_temp.fill('terms','ur',
$b$<p><em>آخری تازہ کاری: 18 دسمبر 2026۔</em></p>
<h2>سائٹ کا استعمال</h2><p>chintangan.com استعمال کر کے آپ اسے قانونی طور پر استعمال کرنے پر اتفاق کرتے ہیں، اور سائٹ میں خلل ڈالنے، نقصان دہ حد تک ڈیٹا اسکریپ کرنے یا سائٹ یا اس کے ڈیٹا تک غیر مجاز رسائی کی کوشش نہ کرنے پر بھی۔</p>
<h2>ہمارا مواد</h2><p>جب تک بیان نہ کیا جائے، چنتنگن پر موجود متن، گرافکس اور میڈیا ہماری ملکیت ہیں یا ہمیں لائسنس شدہ ہیں۔ آپ حوالے اور واپسی کے لنک کے ساتھ مختصر اقتباس لے سکتے ہیں؛ دوسرے استعمال کے لیے ہماری تحریری اجازت درکار ہے۔ ہماری کاپی رائٹ پالیسی دیکھیں۔</p>
<h2>درستگی</h2><p>ہم درستگی کی کوشش کرتے ہیں مگر مواد «جیسا ہے» کی بنیاد پر فراہم کرتے ہیں۔ رائے کے مضامین مصنفین کے خیالات ہیں، ضروری نہیں کہ ہمارے بھی ہوں۔</p>
<h2>بیرونی لنکس</h2><p>ہم جن دوسری ویب سائٹس کا لنک دیتے ہیں ان کے مواد کے ذمہ دار نہیں ہیں۔</p>
<h2>ذمہ داری کی حد</h2><p>قانون کی اجازت کی حد تک، ہم سائٹ کے استعمال سے پیدا ہونے والے نقصانات کے ذمہ دار نہیں ہیں۔</p>
<h2>لاگو قانون</h2><p>یہ شرائط عوامی جمہوریہ بنگلہ دیش کے قوانین کے تحت ہیں۔</p>
<h2>تبدیلیاں</h2><p>ہم ان شرائط کو اپ ڈیٹ کر سکتے ہیں؛ استعمال جاری رکھنے کا مطلب ہے کہ آپ اپ ڈیٹ شدہ شرائط قبول کرتے ہیں۔</p>$b$);

select pg_temp.fill('cookie-policy','ur',
$b$<p>کوکیز چھوٹی فائلیں ہیں جو آپ کے براؤزر میں محفوظ ہوتی ہیں۔</p>
<ul><li><strong>ضروری:</strong> آپ کی زبان (NEXT_LOCALE) اور لائٹ/ڈارک تھیم یاد رکھتی ہیں، اور اسٹاف کو سائن ان رکھتی ہیں۔</li><li><strong>تجزیات اور اشتہارات:</strong> فی الحال استعمال نہیں ہوتیں۔ اگر ہم انہیں شروع کریں گے تو جہاں ضروری ہوا آپ کی رضامندی مانگیں گے اور یہ صفحہ اپ ڈیٹ کریں گے۔</li></ul>
<p>آپ براؤزر کی سیٹنگز میں کوکیز صاف یا بلاک کر سکتے ہیں؛ تب زبان یاد رکھنے جیسی کچھ خصوصیات کام نہیں کریں گی۔</p>$b$);

select pg_temp.fill('advertisement-policy','ur',
$b$<ul><li>تمام اشتہارات اور اسپانسرڈ مواد واضح لیبل کے ساتھ ہوتے ہیں اور ادارتی مواد سے الگ پہچانے جا سکتے ہیں۔</li><li>اشتہار دہندگان کا ہماری رپورٹنگ، سرخیوں یا کوریج پر کوئی اثر نہیں ہوتا۔</li><li>ہم غیر قانونی، گمراہ کن، نفرت انگیز یا فحش اشتہارات قبول نہیں کرتے، اور نہ ہی جوا، تمباکو، غیر قانونی منشیات یا اسلحے کی تشہیر کرنے والے اشتہارات۔</li><li>ہم اپنی صوابدید پر کوئی بھی اشتہار مسترد یا ہٹا سکتے ہیں۔</li><li>جہاں تیسرے فریق کے اشتہاری نیٹ ورک استعمال ہوں گے، ہم اسے رازداری اور کوکی پالیسیوں میں ظاہر کریں گے اور جہاں ضروری ہوا رضامندی مانگیں گے۔</li></ul>$b$);

select pg_temp.fill('copyright-policy','ur',
$b$<h2>ہمارا مواد</h2><p>© چنتنگن۔ جملہ حقوق محفوظ ہیں۔ آپ ہماری خبروں کے لنک آزادی سے شیئر کر سکتے ہیں۔ حوالے اور لنک کے ساتھ مختصر اقتباسات کا خیر مقدم ہے۔</p>
<h2>تیسرے فریق کا مواد</h2><p>ہم تصاویر، ویڈیوز اور متن صرف اسی صورت شائع کرتے ہیں جب وہ ہماری ملکیت ہوں، ہمارے پاس ان کا لائسنس ہو یا اجازت حاصل ہو۔ جہاں لاگو ہو، کریڈٹ اور لائسنس کی تفصیل دی جاتی ہے۔</p>
<h2>خلاف ورزی کی اطلاع</h2><p>اگر آپ کو لگتا ہے کہ آپ کا کاپی رائٹ شدہ کام چنتنگن پر بغیر اجازت موجود ہے تو لنک، ملکیت کے ثبوت اور اپنی رابطہ تفصیلات کے ساتھ <a href="mailto:officialchintangan@gmail.com">officialchintangan@gmail.com</a> پر ای میل کریں۔ ہم فوراً جائزہ لیں گے اور خلاف ورزی والا مواد ہٹا دیں گے۔ ہم بنگلہ دیش میں نافذ کاپی رائٹ قانون، بشمول کاپی رائٹ ایکٹ 2023، کا احترام کرتے ہیں۔</p>$b$);

insert into public.app_migrations (name) values ('20261219000003_ar_ur_page_bodies') on conflict do nothing;

-- ===== 20261219000004_category_admin_video_ui_lang.sql =====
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

-- ===== 20261219000005_multi_super_admin_category_scope.sql =====

-- =====================================================================
-- ধাপ ৭ (নতুন): একাধিক সুপার অ্যাডমিন + ক্যাটাগরি অ্যাডমিনের কাজের সীমা
--  • সুপার অ্যাডমিন একাধিক হতে পারবে; সবার ক্ষমতা সমান (যোগ, বাদ, ভূমিকা বদল)
--  • শেষ সক্রিয় সুপার অ্যাডমিনকে মুছে ফেলা/নামিয়ে দেওয়া যাবে না (ডেটাবেজই আটকাবে)
--  • ক্যাটাগরি অ্যাডমিন: শুধু নিজের ক্যাটাগরির সব নিউজ দেখে, লেখে, প্রকাশ করে
-- =====================================================================

-- ১. "সর্বোচ্চ একজন সুপার অ্যাডমিন" নিয়ম তুলে দেওয়া
drop index if exists public.profiles_one_super_admin;

-- ২. প্রোফাইল সুরক্ষা: ভূমিকা শুধু সুপার অ্যাডমিন বদলাতে পারে; শেষ সুপার অ্যাডমিন অক্ষত থাকে
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.role is distinct from old.role or new.status is distinct from old.status
       or new.email is distinct from old.email then
      raise exception 'role/status/email only super admin can change';
    end if;
  end if;
  if old.role = 'super_admin' and (new.role <> 'super_admin' or new.status <> 'active') then
    if not exists (select 1 from public.profiles p
                   where p.role = 'super_admin' and p.status = 'active' and p.id <> old.id) then
      raise exception 'at least one active super admin must remain';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- শেষ সক্রিয় সুপার অ্যাডমিনের প্রোফাইল (ও অ্যাকাউন্ট) মোছা যাবে না
create or replace function public.protect_last_super_admin_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'super_admin' and old.status = 'active' then
    if not exists (select 1 from public.profiles p
                   where p.role = 'super_admin' and p.status = 'active' and p.id <> old.id) then
      raise exception 'the last active super admin cannot be deleted';
    end if;
  end if;
  return old;
end $$;

drop trigger if exists profiles_protect_delete on public.profiles;
create trigger profiles_protect_delete before delete on public.profiles
  for each row execute function public.protect_last_super_admin_delete();

-- ৩. ক্যাটাগরি অ্যাডমিন: নির্ধারিত ক্যাটাগরির *সব* নিউজ সম্পাদনা করতে পারে
create or replace function public.can_edit_article(p_article uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.can_publish() then true
    when public.is_category_admin() then exists (
      select 1 from public.articles a
      where a.id = p_article and public.can_publish_in(a.category_id))
    when public.is_staff() then exists (
      select 1 from public.articles a
      where a.id = p_article and a.author_id = auth.uid()
        and a.status in ('draft','submitted','revision_requested')
        and a.deleted_at is null)
    else false end
$$;

drop policy if exists articles_read_staff on public.articles;
create policy articles_read_staff on public.articles for select to authenticated
  using (public.can_publish()
         or (public.is_staff() and author_id = auth.uid())
         or (public.is_category_admin() and public.can_publish_in(category_id)));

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
         or (public.is_category_admin() and public.can_publish_in(category_id)))
  with check (public.can_publish()
         or (author_id = auth.uid() and status in ('draft','submitted'))
         or (public.is_category_admin() and public.can_publish_in(category_id)));

drop policy if exists art_tr_read_staff on public.article_translations;
create policy art_tr_read_staff on public.article_translations for select to authenticated
  using (public.can_edit_article(article_id) or public.can_publish() or exists (
    select 1 from public.articles a where a.id = article_id and a.author_id = auth.uid()));

-- ৪. ক্যাটাগরি অ্যাডমিন সুপার অ্যাডমিনের ক্যাটাগরি-তালিকা শুধু নিজেরটা দেখে (আগের নিয়মই; নিশ্চিত করা হলো)
drop policy if exists staff_cat_read on public.staff_categories;
create policy staff_cat_read on public.staff_categories for select to authenticated
  using (user_id = auth.uid() or public.is_manager());

insert into public.app_migrations (name) values ('20261219000005_multi_super_admin_category_scope') on conflict do nothing;

-- ===== 20261220000006_reader_accounts.sql =====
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

-- ===== 20261221000007_language_workflow_permissions.sql =====
-- =====================================================================
-- চিন্তাঙ্গন — ধাপ ১০: ভাষাভিত্তিক সম্পাদকীয় ব্যবস্থা
--  • প্রতিটি ভাষার সংস্করণের নিজস্ব স্ট্যাটাস (Draft → Submitted → Under Review → … → Published)
--  • কর্মীর ভাষা (staff_languages) ও বিভাগ (staff_categories) অনুযায়ী প্রবেশাধিকার
--  • ১৬টি আলাদা পারমিশন (role_permissions = ডিফল্ট, staff_permissions = ব্যক্তিগত বদল)
--  • রিভিশন ইতিহাস ও সম্পাদকীয় মন্তব্য
--  • "ক্যাটাগরি অ্যাডমিন" ভূমিকা বাদ: যারা ছিলেন তারা "সেকশন এডিটর" হন (কিছু মোছা হয় না)
--  • ভিডিও ফাইল আপলোড বন্ধ (YouTube/Vimeo লিংক); ভবিষ্যৎ YouTube API-র জন্য কলাম প্রস্তুত
-- নিরাপদে একাধিকবার চালানো যায়। কোনো ব্যবহারকারী বা নিউজ মোছে না।
-- =====================================================================

-- ১. ভূমিকা: category_admin → section_editor ---------------------------------
update public.profiles set role = 'section_editor' where role = 'category_admin';
do $$ begin
  -- (ধাপ ১১-এর পরে ভূমিকা তালিকা roles টেবিলে থাকে; তখন এই স্থির তালিকা আর বসে না)
  if to_regclass('public.roles') is null then
    alter table public.profiles drop constraint if exists profiles_role_check;
    alter table public.profiles add constraint profiles_role_check check (role in
      ('super_admin','managing_editor','editor','section_editor','reporter','writer','contributor',
       'photographer','video_editor','seo_editor','reader')) not valid;
  end if;
end $$;

-- ২. কর্মীর ভাষা ও পারমিশন ---------------------------------------------------
create table if not exists public.staff_languages (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lang    text not null references public.languages(code) on update cascade on delete cascade,
  primary key (user_id, lang)
);

create table if not exists public.role_permissions (
  role       text not null,
  permission text not null,
  primary key (role, permission)
);

create table if not exists public.staff_permissions (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  permission text not null,
  granted    boolean not null,
  primary key (user_id, permission)
);

-- ডিফল্ট পারমিশন (শুধু প্রথমবার বসে; পরে ড্যাশবোর্ড থেকে বদলালে আবার চালালেও মুছে যায় না)
do $$ begin
if not exists (select 1 from public.app_migrations where name = '20261221000007_language_workflow_permissions') then
delete from public.role_permissions;
insert into public.role_permissions (role, permission)
select r.role, p from (values
  ('managing_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','manage_settings']),
  ('editor',          array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','manage_media']),
  ('section_editor',  array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','manage_media']),
  ('reporter',        array['create_articles','edit_own_articles']),
  ('writer',          array['create_articles','edit_own_articles']),
  ('contributor',     array['create_articles','edit_own_articles']),
  ('photographer',    array['create_articles','edit_own_articles','manage_media']),
  ('video_editor',    array['create_articles','edit_own_articles','manage_media']),
  ('seo_editor',      array['view_articles','edit_assigned_articles'])
) as r(role, perms), unnest(r.perms) as p;
end if; end $$;

alter table public.staff_languages    enable row level security;
alter table public.role_permissions   enable row level security;
alter table public.staff_permissions  enable row level security;
revoke all on public.staff_languages, public.role_permissions, public.staff_permissions from anon;
grant select, insert, update, delete on public.staff_languages, public.staff_permissions to authenticated;
grant select on public.role_permissions to authenticated;

drop policy if exists staff_lang_read  on public.staff_languages;
drop policy if exists staff_lang_write on public.staff_languages;
create policy staff_lang_read  on public.staff_languages for select to authenticated
  using (user_id = auth.uid() or public.is_manager());
create policy staff_lang_write on public.staff_languages for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists role_perm_read on public.role_permissions;
create policy role_perm_read on public.role_permissions for select to authenticated using (public.is_manager());

drop policy if exists staff_perm_read  on public.staff_permissions;
drop policy if exists staff_perm_write on public.staff_permissions;
create policy staff_perm_read  on public.staff_permissions for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
create policy staff_perm_write on public.staff_permissions for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- যারা আগে থেকে আছেন তাদের কাজ যেন না থামে: সব সক্রিয় ভাষা দেওয়া হলো।
-- (সুপার অ্যাডমিন পরে ভাষা সীমিত করে দিতে পারবেন)
insert into public.staff_languages (user_id, lang)
select p.id, l.code from public.profiles p cross join public.languages l
where p.role in ('editor','section_editor','reporter','writer','contributor','photographer','video_editor','seo_editor')
on conflict do nothing;

-- ৩. সহায়ক ফাংশন ---------------------------------------------------------------
create or replace function public.has_perm(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when pr.role = 'super_admin' then true
      when p in ('manage_staff','manage_permissions','manage_languages') then false
      else coalesce(
        (select sp.granted from public.staff_permissions sp where sp.user_id = pr.id and sp.permission = p),
        exists (select 1 from public.role_permissions rp where rp.role = pr.role and rp.permission = p))
    end
    from public.profiles pr
    where pr.id = auth.uid() and pr.status = 'active' and pr.role <> 'reader'), false)
$$;

create or replace function public.my_permissions()
returns setof text language sql stable security definer set search_path = public as $$
  select p from unnest(array['view_articles','create_articles','edit_own_articles','edit_assigned_articles',
    'review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles',
    'manage_media','manage_categories','manage_languages','manage_staff','manage_permissions','manage_settings']) as p
  where public.has_perm(p)
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() in
    ('super_admin','managing_editor','editor','section_editor','reporter','writer',
     'contributor','photographer','video_editor','seo_editor'), false)
$$;

create or replace function public.is_category_admin()
returns boolean language sql stable as $$ select false $$;   -- ভূমিকা বাদ; পুরোনো কোড ভাঙতে না দেওয়ার জন্য রাখা

create or replace function public.can_publish()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_perm('publish_articles')
$$;

-- এই ভাষায় কাজ করতে পারি? (ম্যানেজাররা সব ভাষায়)
create or replace function public.can_lang(p_lang text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from public.staff_languages s where s.user_id = auth.uid() and s.lang = p_lang)
$$;

-- এই বিভাগে কাজ করতে পারি? বিভাগ বেঁধে দেওয়া থাকলে (বা সেকশন এডিটর হলে) শুধু সেগুলোতে।
create or replace function public.can_category(p_cat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or case
    when public.current_role_name() = 'section_editor'
         or exists (select 1 from public.staff_categories s where s.user_id = auth.uid())
    then p_cat is not null and exists (
           select 1 from public.staff_categories s where s.user_id = auth.uid() and s.category_id = p_cat)
    else public.is_staff()
  end
$$;

create or replace function public.can_publish_in(p_category uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_perm('publish_articles') and public.can_category(p_category)
$$;

create or replace function public.has_review_perm()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_perm('view_articles') or public.has_perm('edit_assigned_articles')
      or public.has_perm('review_articles') or public.has_perm('request_revision')
      or public.has_perm('approve_articles') or public.has_perm('publish_articles')
      or public.has_perm('unpublish_articles')
$$;

-- ৪. নিউজের ভাষাভিত্তিক স্ট্যাটাস ------------------------------------------------
alter table public.article_translations
  add column if not exists status text not null default 'draft',
  add column if not exists assigned_editor uuid references public.profiles(id) on delete set null,
  add column if not exists submitted_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists scheduled_at timestamptz,
  add column if not exists published_at timestamptz,
  add column if not exists review_note text,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by uuid references public.profiles(id) on delete set null;

alter table public.article_translations drop constraint if exists article_translations_status_check;
alter table public.article_translations add constraint article_translations_status_check check (status in
  ('draft','submitted','under_review','revision_requested','approved','scheduled','published','rejected','archived'));
create index if not exists article_tr_status_idx on public.article_translations (lang, status, published_at desc);

-- পুরোনো তথ্য: আগের নিউজের স্ট্যাটাস প্রতিটি ভাষায় কপি (একবারই, নতুন কলাম ফাঁকা থাকলে)
do $$
begin
  if not exists (select 1 from public.app_migrations where name = '20261221000007_language_workflow_permissions') then
    update public.article_translations t set
      status = case when a.status = 'trashed' then 'archived' else a.status end,
      published_at = case when a.status in ('published','scheduled') then a.published_at end,
      scheduled_at = case when a.status = 'scheduled' then a.scheduled_at end,
      review_note = a.review_note
    from public.articles a where a.id = t.article_id;
  end if;
end $$;

-- ভিডিও: ভবিষ্যৎ YouTube API ইন্টিগ্রেশনের জন্য তথ্য রাখার কলাম
alter table public.articles
  add column if not exists video_provider text,
  add column if not exists video_id text,
  add column if not exists video_thumbnail_url text,
  add column if not exists video_privacy text,
  add column if not exists video_uploaded_by uuid references public.profiles(id) on delete set null,
  add column if not exists video_uploaded_at timestamptz;

-- ৫. আর্টিকেলের মোট স্ট্যাটাস = ভাষাগুলোর সেরা স্ট্যাটাস (নিজে হিসাব হয়, ক্লায়েন্ট বদলাতে পারে না)
create or replace function public.compute_article_status(p_article uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select t.status from public.article_translations t where t.article_id = p_article
    order by array_position(array['published','scheduled','approved','under_review','submitted',
                                  'revision_requested','draft','rejected','archived'], t.status)
    limit 1), 'draft')
$$;

create or replace function public.sync_article_status(p_article uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s text; pub timestamptz; sch timestamptz; del timestamptz;
begin
  perform set_config('app.sync', '1', true);
  s := public.compute_article_status(p_article);
  select min(t.published_at) into pub from public.article_translations t
    where t.article_id = p_article and t.status in ('published','scheduled');
  select min(t.scheduled_at) into sch from public.article_translations t
    where t.article_id = p_article and t.status = 'scheduled';
  select deleted_at into del from public.articles where id = p_article;
  update public.articles set
    status = case when del is not null then 'trashed' else s end,
    published_at = coalesce(pub, published_at),
    scheduled_at = sch
  where id = p_article;
  perform set_config('app.sync', '', true);
end $$;

-- ৬. ভাষা-সংস্করণের কর্মপ্রবাহ ট্রিগার (সব নিয়ম ডাটাবেসেই আটকায়) --------------------
create or replace function public.tr_workflow()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  art record;
  is_author boolean;
  old_s text;
  content_changed boolean := false;
  can_edit boolean;
begin
  new.updated_at := now();
  if uid is null then   -- সার্ভিস/এসকিউএল এডিটর: নিয়ম নয়, শুধু সময় বসানো
    if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
    return new;
  end if;
  new.updated_by := uid;

  select a.author_id, a.category_id, a.deleted_at into art from public.articles a where a.id = new.article_id;
  is_author := art.author_id = uid;
  old_s := case when tg_op = 'INSERT' then null else old.status end;

  if tg_op = 'UPDATE' and new.lang <> old.lang then raise exception 'language of a version cannot change'; end if;
  if not public.can_lang(new.lang) then raise exception 'you are not assigned to this language'; end if;
  if tg_op = 'INSERT' and not public.is_manager() and
     not exists (select 1 from public.languages l where l.code = new.lang and l.enabled) then
    raise exception 'this language is disabled';
  end if;

  if tg_op = 'UPDATE' then
    content_changed := (new.title, new.subtitle, new.summary, new.body, new.seo_title, new.seo_description, new.slug)
      is distinct from (old.title, old.subtitle, old.summary, old.body, old.seo_title, old.seo_description, old.slug);
  end if;

  -- কে বিষয়বস্তু বদলাতে পারে (স্ট্যাটাস অনুযায়ী)
  if content_changed or tg_op = 'INSERT' then
    can_edit := public.is_manager()
      or (is_author and public.has_perm('edit_own_articles') and coalesce(old_s,'draft') in ('draft','revision_requested'))
      or (public.has_perm('edit_assigned_articles') and public.can_category(art.category_id)
          and coalesce(old_s,'draft') not in ('published','scheduled','approved'))
      or (public.has_perm('publish_articles') and public.can_category(art.category_id));
    if tg_op = 'INSERT' and not can_edit then
      can_edit := (is_author and public.has_perm('create_articles'));
    end if;
    -- সীমিত বিভাগে বাইরের কেউ নন
    if not can_edit then raise exception 'you cannot edit this version in its current status'; end if;
  end if;

  -- স্ট্যাটাস বদলের নিয়ম
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    case new.status
      when 'draft' then
        if old_s is null or old_s in ('draft','revision_requested') then
          if not (public.is_manager() or is_author or public.has_perm('edit_assigned_articles')) then raise exception 'not allowed'; end if;
        elsif old_s in ('published','scheduled') then
          if not (public.has_perm('unpublish_articles') and public.can_category(art.category_id)) then raise exception 'unpublish permission required'; end if;
        else
          if not (public.has_perm('review_articles') or public.has_perm('request_revision')) then raise exception 'review permission required'; end if;
        end if;
      when 'submitted' then
        if not (old_s is null or old_s in ('draft','revision_requested')) then raise exception 'cannot submit from this status'; end if;
        if not (is_author or public.has_perm('edit_assigned_articles') or public.is_manager()) then raise exception 'not allowed'; end if;
        new.submitted_at := now();
      when 'under_review' then
        if not (public.has_perm('review_articles') and public.can_category(art.category_id)) then raise exception 'review permission required'; end if;
      when 'revision_requested' then
        if not (public.has_perm('request_revision') and public.can_category(art.category_id)) then raise exception 'request_revision permission required'; end if;
      when 'rejected' then
        if not ((public.has_perm('request_revision') or public.has_perm('review_articles')) and public.can_category(art.category_id)) then raise exception 'review permission required'; end if;
      when 'approved' then
        if not (public.has_perm('approve_articles') and public.can_category(art.category_id)) then raise exception 'approve permission required'; end if;
        new.approved_at := now();
      when 'published' then
        if not (public.has_perm('publish_articles') and public.can_category(art.category_id)) then raise exception 'publish permission required'; end if;
        -- "প্রকাশিত" কখনো ভবিষ্যতের সময়ে থাকে না
        if new.published_at is null or new.published_at > now() then new.published_at := now(); end if;
        new.scheduled_at := null;
      when 'scheduled' then
        if not (public.has_perm('publish_articles') and public.can_category(art.category_id)) then raise exception 'publish permission required'; end if;
        if new.scheduled_at is null then raise exception 'scheduled_at is required'; end if;
        new.published_at := new.scheduled_at;
      when 'archived' then
        if not ((public.has_perm('unpublish_articles') or public.has_perm('publish_articles')) and public.can_category(art.category_id)) then raise exception 'unpublish permission required'; end if;
      else
        raise exception 'unknown status';
    end case;
  end if;

  -- দায়িত্বপ্রাপ্ত সম্পাদক বদলানো
  if tg_op = 'UPDATE' and new.assigned_editor is distinct from old.assigned_editor then
    if not (public.is_manager() or public.has_perm('review_articles')) then raise exception 'cannot assign editors'; end if;
  end if;
  return new;
end $$;

drop trigger if exists tr_workflow_trg on public.article_translations;
create trigger tr_workflow_trg before insert or update on public.article_translations
  for each row execute function public.tr_workflow();

create or replace function public.tr_after_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.sync_article_status(coalesce(new.article_id, old.article_id));
  return null;
end $$;
drop trigger if exists tr_after_sync_trg on public.article_translations;
create trigger tr_after_sync_trg after insert or update or delete on public.article_translations
  for each row execute function public.tr_after_sync();

-- ৭. আর্টিকেল (সাধারণ তথ্য) পাহারা ------------------------------------------------
create or replace function public.articles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.sync', true) = '1' or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'draft'; new.published_at := null; new.scheduled_at := null; new.deleted_at := null;
    new.author_id := auth.uid();
    if (new.is_featured or new.is_breaking) and not public.has_perm('publish_articles') then
      raise exception 'featured/breaking needs publish permission';
    end if;
    if not public.can_category(new.category_id) then raise exception 'category not allowed'; end if;
    return new;
  end if;
  new.status := old.status; new.published_at := old.published_at; new.scheduled_at := old.scheduled_at;
  if new.author_id is distinct from old.author_id and not public.is_manager() then new.author_id := old.author_id; end if;
  if (new.is_featured is distinct from old.is_featured or new.is_breaking is distinct from old.is_breaking)
     and not public.has_perm('publish_articles') then
    raise exception 'featured/breaking needs publish permission';
  end if;
  if new.category_id is distinct from old.category_id and not public.can_category(new.category_id) then
    raise exception 'category not allowed';
  end if;
  if new.deleted_at is distinct from old.deleted_at then
    if not (public.is_manager() or (public.has_perm('delete_articles') and public.can_category(old.category_id))) then
      raise exception 'delete permission required';
    end if;
    new.status := case when new.deleted_at is not null then 'trashed' else public.compute_article_status(old.id) end;
  end if;
  return new;
end $$;
drop trigger if exists articles_0_guard on public.articles;
create trigger articles_0_guard before insert or update on public.articles
  for each row execute function public.articles_guard();

-- ৮. দেখা/লেখার সহায়ক ফাংশন ---------------------------------------------------------
create or replace function public.can_see_article(p_article uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from public.articles a where a.id = p_article and (
      a.author_id = auth.uid()
      or (public.has_review_perm() and public.can_category(a.category_id)
          and exists (select 1 from public.article_translations t where t.article_id = a.id and public.can_lang(t.lang)))))
$$;

create or replace function public.can_edit_article(p_article uuid)   -- সাধারণ তথ্য (ক্যাটাগরি, কভার, ট্যাগ…) বদলানো
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from public.articles a where a.id = p_article and (
      (a.deleted_at is null and (
        (a.author_id = auth.uid() and public.has_perm('edit_own_articles')
           and not exists (select 1 from public.article_translations t where t.article_id = a.id
                           and t.status in ('published','scheduled','approved')))
        or ((public.has_perm('edit_assigned_articles') or public.has_perm('publish_articles'))
            and public.can_category(a.category_id)
            and exists (select 1 from public.article_translations t where t.article_id = a.id and public.can_lang(t.lang)))))
      or (public.has_perm('delete_articles') and public.can_category(a.category_id))))
$$;

create or replace function public.can_read_translation(p_article uuid, p_lang text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from public.articles a where a.id = p_article and (
      a.author_id = auth.uid()
      or (public.can_lang(p_lang) and public.can_category(a.category_id) and public.has_review_perm())))
$$;

create or replace function public.can_write_translation(p_article uuid, p_lang text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or (public.can_lang(p_lang) and exists (
    select 1 from public.articles a where a.id = p_article and a.deleted_at is null and (
      (a.author_id = auth.uid() and (public.has_perm('edit_own_articles') or public.has_perm('create_articles')))
      or (public.can_category(a.category_id) and public.has_review_perm()
          and (public.has_perm('edit_assigned_articles') or public.has_perm('review_articles')
               or public.has_perm('request_revision') or public.has_perm('approve_articles')
               or public.has_perm('publish_articles') or public.has_perm('unpublish_articles'))))))
$$;

-- ৯. নীতি (policies) ---------------------------------------------------------------
drop policy if exists articles_read_staff on public.articles;
create policy articles_read_staff on public.articles for select to authenticated
  using (public.can_see_article(id));

drop policy if exists articles_insert on public.articles;
create policy articles_insert on public.articles for insert to authenticated
  with check (public.is_staff() and author_id = auth.uid() and public.has_perm('create_articles'));

drop policy if exists articles_update on public.articles;
create policy articles_update on public.articles for update to authenticated
  using (public.can_edit_article(id)) with check (public.can_edit_article(id) or deleted_at is not null);

drop policy if exists articles_delete on public.articles;
create policy articles_delete on public.articles for delete to authenticated
  using (public.is_manager() or (public.has_perm('delete_articles') and deleted_at is not null and public.can_category(category_id)));

drop policy if exists art_tr_read_public on public.article_translations;
create policy art_tr_read_public on public.article_translations for select
  using (status in ('published','scheduled') and published_at <= now()
         and exists (select 1 from public.articles a where a.id = article_id and a.deleted_at is null));

drop policy if exists art_tr_read_staff on public.article_translations;
create policy art_tr_read_staff on public.article_translations for select to authenticated
  using (public.can_read_translation(article_id, lang));

drop policy if exists art_tr_write on public.article_translations;
drop policy if exists art_tr_insert on public.article_translations;
drop policy if exists art_tr_update on public.article_translations;
drop policy if exists art_tr_delete on public.article_translations;
create policy art_tr_insert on public.article_translations for insert to authenticated
  with check (public.can_write_translation(article_id, lang));
create policy art_tr_update on public.article_translations for update to authenticated
  using (public.can_write_translation(article_id, lang)) with check (public.can_write_translation(article_id, lang));
create policy art_tr_delete on public.article_translations for delete to authenticated
  using (public.is_manager()
         or (public.has_perm('delete_articles') and public.can_write_translation(article_id, lang))
         or (status = 'draft' and public.can_write_translation(article_id, lang)
             and exists (select 1 from public.articles a where a.id = article_id and a.author_id = auth.uid())));

-- ১০. রিভিশন ইতিহাস ও সম্পাদকীয় মন্তব্য ---------------------------------------------
alter table public.article_revisions add column if not exists lang text;
drop policy if exists rev_read on public.article_revisions;
create policy rev_read on public.article_revisions for select to authenticated
  using (public.is_manager() or (
    public.has_perm('edit_assigned_articles') and (lang is null or public.can_lang(lang))
    and exists (select 1 from public.articles a where a.id = article_id and public.can_category(a.category_id))));
drop policy if exists rev_insert on public.article_revisions;
create policy rev_insert on public.article_revisions for insert to authenticated
  with check (public.is_staff() and editor_id = auth.uid()
              and (lang is null or public.can_lang(lang)) and public.can_see_article(article_id));

create table if not exists public.editorial_comments (
  id         bigint generated always as identity primary key,
  article_id uuid not null references public.articles(id) on delete cascade,
  lang       text not null,
  author_id  uuid references public.profiles(id) on delete set null,
  kind       text not null default 'comment' check (kind in ('comment','revision_request','rejection','approval')),
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists editorial_comments_idx on public.editorial_comments (article_id, lang, created_at);
alter table public.editorial_comments enable row level security;
revoke all on public.editorial_comments from anon;
grant select, insert on public.editorial_comments to authenticated;
drop policy if exists ec_read   on public.editorial_comments;
drop policy if exists ec_insert on public.editorial_comments;
create policy ec_read on public.editorial_comments for select to authenticated
  using (public.can_read_translation(article_id, lang));
create policy ec_insert on public.editorial_comments for insert to authenticated
  with check (author_id = auth.uid() and public.is_staff() and public.can_read_translation(article_id, lang));

-- ১১. মিডিয়া ও ভিডিও ------------------------------------------------------------------
drop policy if exists media_read on public.media;
create policy media_read on public.media for select to authenticated
  using (public.is_staff() and (public.has_perm('manage_media') or public.can_publish() or uploaded_by = auth.uid()));

-- ভিডিও ফাইল আর আপলোড হবে না (YouTube/Vimeo লিংক ব্যবহার হবে)। আগের ফাইল যেমন আছে তেমনই থাকবে।
drop policy if exists videos_objects_insert on storage.objects;

-- ১২. পুরোনো ডেটার সঙ্গতি: প্রতিটি আর্টিকেলের মোট স্ট্যাটাস আবার হিসাব ---------------------
do $$
declare r record;
begin
  for r in select id from public.articles loop
    perform public.sync_article_status(r.id);
  end loop;
end $$;

insert into public.app_migrations (name) values ('20261221000007_language_workflow_permissions') on conflict do nothing;

-- ===== 20261222000008_roles_permissions_social_newsletter.sql =====
-- =====================================================================
-- ধাপ ১১: ডায়নামিক রোল ও অনুমতি, Managing Director, র‍্যাঙ্ক-ভিত্তিক নিয়োগ,
--         ক্যাটাগরি (parent + ডিলিটে স্থানান্তর), সোশ্যাল লিংক, ওয়েবসাইট পরিচিতি,
--         নিউজলেটার স্কিমা, মিডিয়া ডিলিটের নিয়ম।
-- নিরাপদে একাধিকবার চালানো যায়। কোনো ব্যবহারকারী, সংবাদ, ক্যাটাগরি, মিডিয়া বা সেটিংস মোছে না।
-- =====================================================================

-- ১. ভূমিকার তালিকা (ডায়নামিক) -------------------------------------------------
create table if not exists public.roles (
  key              text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label_bn         text not null check (length(label_bn) between 1 and 80),
  label_en         text not null check (length(label_en) between 1 and 80),
  rank             int  not null check (rank between 0 and 100),
  scope_all        boolean not null default false,   -- সব ভাষা ও সব ক্যাটাগরিতে কাজ করতে পারে
  needs_categories boolean not null default false,   -- ক্যাটাগরি না দিলে কিছুই দেখে না (বিভাগীয় সম্পাদক)
  is_staff         boolean not null default true,
  is_system        boolean not null default false,
  description      text,
  created_at       timestamptz not null default now()
);

insert into public.roles (key, label_bn, label_en, rank, scope_all, needs_categories, is_staff, is_system) values
  ('super_admin',          'সুপার অ্যাডমিন',            'Super Admin',            100, true,  false, true,  true),
  ('managing_director',    'ম্যানেজিং ডিরেক্টর (MD)',    'Managing Director',       90, true,  false, true,  true),
  ('editor_in_chief',      'প্রধান সম্পাদক',            'Editor-in-Chief',         80, true,  false, true,  true),
  ('executive_editor',     'নির্বাহী সম্পাদক',          'Executive Editor',        75, true,  false, true,  true),
  ('managing_editor',      'ব্যবস্থাপনা সম্পাদক',       'Managing Editor',         70, true,  false, true,  true),
  ('deputy_editor',        'উপ-সম্পাদক (ডেপুটি)',       'Deputy Editor',           65, false, false, true,  true),
  ('associate_editor',     'সহযোগী সম্পাদক',            'Associate Editor',        60, false, false, true,  true),
  ('editor',               'সম্পাদক',                   'Editor',                  55, false, false, true,  true),
  ('section_editor',       'বিভাগীয় সম্পাদক',          'Section Editor',          50, false, true,  true,  true),
  ('news_editor',          'বার্তা সম্পাদক',            'News Editor',             50, false, false, true,  true),
  ('language_manager',     'ভাষা ব্যবস্থাপক',           'Language Manager',        40, false, false, true,  true),
  ('sub_editor',           'সহ-সম্পাদক',                'Sub-Editor',              40, false, false, true,  true),
  ('copy_editor',          'কপি এডিটর',                 'Copy Editor',             35, false, false, true,  true),
  ('language_editor',      'ভাষা সম্পাদক',              'Language Editor',         35, false, false, true,  true),
  ('translation_editor',   'অনুবাদ সম্পাদক',            'Translation Editor',      35, false, false, true,  true),
  ('media_manager',        'মিডিয়া ম্যানেজার',         'Media Manager',           35, false, false, true,  true),
  ('photo_editor',         'ফটো এডিটর',                 'Photo Editor',            35, false, false, true,  true),
  ('social_media_manager', 'সোশ্যাল মিডিয়া ম্যানেজার',  'Social Media Manager',    35, false, false, true,  true),
  ('newsletter_manager',   'নিউজলেটার ম্যানেজার',       'Newsletter Manager',      35, false, false, true,  true),
  ('seo_manager',          'SEO ম্যানেজার',             'SEO Manager',             35, false, false, true,  true),
  ('website_content_manager','ওয়েবসাইট কনটেন্ট ম্যানেজার','Website Content Manager', 35, false, false, true,  true),
  ('seo_editor',           'SEO এডিটর',                 'SEO Editor',              30, false, false, true,  true),
  ('video_editor',         'ভিডিও এডিটর',               'Video Editor',            30, false, false, true,  true),
  ('proofreader',          'প্রুফরিডার',                'Proofreader',             25, false, false, true,  true),
  ('photographer',         'ফটোগ্রাফার',                'Photographer',            25, false, false, true,  true),
  ('correspondent',        'সংবাদদাতা',                 'Correspondent',           25, false, false, true,  true),
  ('reporter',             'প্রতিবেদক',                 'Journalist / Reporter',   20, false, false, true,  true),
  ('translator',           'অনুবাদক',                   'Translator',              20, false, false, true,  true),
  ('writer',               'লেখক',                      'Writer',                  20, false, false, true,  true),
  ('contributor',          'অবদানকারী',                 'Contributor',             15, false, false, true,  true),
  ('reader',               'পাঠক',                      'Reader',                   0, false, false, false, true)
on conflict (key) do nothing;

-- ভূমিকার তালিকা বাইরের চেক (profiles_role_check) বাদ দিয়ে roles টেবিলের সাথে বাঁধা
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles drop constraint if exists profiles_role_fk;
alter table public.profiles add constraint profiles_role_fk foreign key (role)
  references public.roles(key) on update cascade on delete restrict;

-- একজনকে অতিরিক্ত দায়িত্ব (একাধিক ভূমিকা)
create table if not exists public.staff_extra_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role    text not null references public.roles(key) on update cascade on delete restrict,
  primary key (user_id, role)
);

-- ২. সহায়ক ফাংশন -----------------------------------------------------------------
create or replace function public.role_rank(p_role text)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select rank from public.roles where key = p_role), 0)
$$;

create or replace function public.my_rank()
returns int language sql stable security definer set search_path = public as $$
  select public.role_rank(public.current_role_name())
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select r.is_staff from public.roles r where r.key = public.current_role_name()), false)
$$;

create or replace function public.is_manager()   -- = "সব ভাষা ও ক্যাটাগরিতে কাজ করতে পারে" ভূমিকা
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select r.scope_all and r.is_staff from public.roles r where r.key = public.current_role_name()), false)
$$;

create or replace function public.has_perm(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when pr.role = 'super_admin' then true
      else coalesce(
        (select sp.granted from public.staff_permissions sp where sp.user_id = pr.id and sp.permission = p),
        exists (select 1 from public.role_permissions rp
                where rp.permission = p
                  and (rp.role = pr.role
                       or rp.role in (select e.role from public.staff_extra_roles e where e.user_id = pr.id))))
    end
    from public.profiles pr
    join public.roles r on r.key = pr.role and r.is_staff
    where pr.id = auth.uid() and pr.status = 'active'), false)
$$;

create or replace function public.my_permissions()
returns setof text language sql stable security definer set search_path = public as $$
  select p from unnest(array['view_articles','create_articles','edit_own_articles','edit_assigned_articles',
    'review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles',
    'manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_languages',
    'manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions','manage_roles']) as p
  where public.has_perm(p)
$$;

-- এই ব্যবহারকারীকে (ভূমিকা/অবস্থা/অনুমতি/ভাষা) পরিচালনা করতে পারি?  নিজেকে নয়; শুধু নিজের চেয়ে নিচের র‍্যাঙ্ককে।
-- সুপার অ্যাডমিনরা সমান ক্ষমতার (একে অপরকে পরিচালনা করতে পারে; শেষজনকে নামানো আলাদা ট্রিগারে আটকানো)।
create or replace function public.can_manage_user(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_super_admin() or (
    p_user is distinct from auth.uid()
    and (public.has_perm('manage_staff') or public.has_perm('manage_permissions'))
    and public.my_rank() > public.role_rank((select role from public.profiles where id = p_user))
  ), false)
$$;

-- এই ভূমিকা কাউকে দিতে পারি?  নিজের র‍্যাঙ্কের নিচের ভূমিকা এবং শুধু কর্মী-ভূমিকা।
create or replace function public.can_assign_role(p_role text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_super_admin() or (
    public.has_perm('manage_staff')
    and exists (select 1 from public.roles r where r.key = p_role and r.is_staff and r.rank < public.my_rank())
  ), false)
$$;

create or replace function public.can_category(p_cat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or case
    when coalesce((select r.needs_categories from public.roles r where r.key = public.current_role_name()), false)
         or exists (select 1 from public.staff_categories s where s.user_id = auth.uid())
    then p_cat is not null and exists (
           select 1 from public.staff_categories s where s.user_id = auth.uid() and s.category_id = p_cat)
    else public.is_staff()
  end
$$;

-- ৩. ডিফল্ট অনুমতি (শুধু প্রথমবার বসে; ড্যাশবোর্ড থেকে বদলালে আবার চালালেও আগের বদল থাকে) ---
do $$
declare
  ed text[] := array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles'];
begin
if not exists (select 1 from public.app_migrations where name = '20261222000008_roles_permissions_social_newsletter') then
  -- আগের ১০টি ভূমিকার পুরোনো সেটের সাথে নতুন অনুমতির যোগ
  insert into public.role_permissions (role, permission)
  select r.role, p from (values
    ('managing_director',  array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_languages','manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions','manage_roles']),
    ('editor_in_chief',    ed || array['delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions']),
    ('executive_editor',   ed || array['delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_newsletter','manage_social','view_activity','manage_staff']),
    ('managing_editor',    ed || array['delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_newsletter','manage_social','view_activity','manage_staff']),
    ('deputy_editor',      ed || array['delete_articles','manage_media','manage_categories','manage_pages']),
    ('associate_editor',   ed || array['manage_media','manage_categories']),
    ('editor',             ed || array['manage_media']),
    ('section_editor',     ed || array['manage_media']),
    ('news_editor',        ed || array['manage_media']),
    ('language_manager',   array['view_articles','edit_assigned_articles','review_articles','request_revision','manage_pages','manage_languages']),
    ('sub_editor',         array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','manage_media']),
    ('copy_editor',        array['view_articles','edit_assigned_articles','request_revision']),
    ('language_editor',    array['view_articles','edit_assigned_articles','review_articles','request_revision','manage_pages']),
    ('translation_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles']),
    ('media_manager',      array['view_articles','create_articles','edit_own_articles','manage_media']),
    ('photo_editor',       array['create_articles','edit_own_articles','manage_media']),
    ('social_media_manager', array['view_articles','manage_social']),
    ('newsletter_manager', array['view_articles','manage_newsletter']),
    ('seo_manager',        array['view_articles','edit_assigned_articles']),
    ('website_content_manager', array['view_articles','manage_pages','manage_categories','manage_media']),
    ('proofreader',        array['view_articles','edit_assigned_articles']),
    ('correspondent',      array['create_articles','edit_own_articles']),
    ('translator',         array['create_articles','edit_own_articles'])
  ) as r(role, perms), unnest(r.perms) as p
  on conflict do nothing;
  -- আগে থেকে থাকা ভূমিকাগুলোর নতুন অনুমতি: আগে ম্যানেজার-স্তরের পেজে যা করতে পারত, এখন অনুমতিতে সেটাই
  insert into public.role_permissions (role, permission)
  select 'managing_editor', p from unnest(array['delete_categories','manage_pages','manage_newsletter','manage_social','view_activity','manage_staff']) p
  on conflict do nothing;
end if; end $$;

-- ৪. ভূমিকা-সংক্রান্ত টেবিলের নিরাপত্তা ------------------------------------------------
alter table public.roles             enable row level security;
alter table public.staff_extra_roles enable row level security;
revoke all on public.roles, public.staff_extra_roles from anon;
grant select, insert, update, delete on public.roles, public.staff_extra_roles to authenticated;
grant select on public.role_permissions to authenticated;
grant insert, update, delete on public.role_permissions to authenticated;

drop policy if exists roles_read on public.roles;
create policy roles_read on public.roles for select to authenticated using (public.is_staff());

drop policy if exists roles_insert on public.roles;
drop policy if exists roles_update on public.roles;
drop policy if exists roles_delete on public.roles;
create policy roles_insert on public.roles for insert to authenticated
  with check (public.is_super_admin() or (public.has_perm('manage_roles') and rank < public.my_rank() and not is_system));
create policy roles_update on public.roles for update to authenticated
  using (public.is_super_admin() or (public.has_perm('manage_roles') and rank < public.my_rank()))
  with check (public.is_super_admin() or (public.has_perm('manage_roles') and rank < public.my_rank()));
create policy roles_delete on public.roles for delete to authenticated
  using (not is_system and (public.is_super_admin() or (public.has_perm('manage_roles') and rank < public.my_rank())));

create or replace function public.roles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    if new.key is distinct from old.key or new.is_system is distinct from old.is_system then
      raise exception 'role key/system flag cannot change';
    end if;
    if old.key = 'super_admin' and (new.rank <> old.rank or new.scope_all <> old.scope_all or new.is_staff <> old.is_staff) then
      raise exception 'super admin role is fixed';
    end if;
    if new.scope_all and not old.scope_all and not public.is_super_admin() then
      raise exception 'only super admin can give a role access to all languages and categories';
    end if;
  elsif tg_op = 'INSERT' then
    if new.scope_all and not public.is_super_admin() then
      raise exception 'only super admin can create an all-access role';
    end if;
    if new.rank >= 100 then raise exception 'rank must be below super admin'; end if;
  elsif tg_op = 'DELETE' then
    if old.is_system then raise exception 'system roles cannot be deleted'; end if;
    return old;
  end if;
  return new;
end $$;
drop trigger if exists roles_guard_t on public.roles;
create trigger roles_guard_t before insert or update or delete on public.roles
  for each row execute function public.roles_guard();

-- ভূমিকার ডিফল্ট অনুমতি: শুধু নিচের র‍্যাঙ্কের ভূমিকায়, আর নিজের যা নেই তা কাউকে দেওয়া যায় না
drop policy if exists role_perm_read on public.role_permissions;
drop policy if exists role_perm_write on public.role_permissions;
create policy role_perm_read on public.role_permissions for select to authenticated using (public.is_staff());
create policy role_perm_write on public.role_permissions for all to authenticated
  using (public.is_super_admin() or (public.has_perm('manage_roles') and public.role_rank(role) < public.my_rank()))
  with check (public.is_super_admin() or (public.has_perm('manage_roles') and public.role_rank(role) < public.my_rank()
              and public.has_perm(permission)));

-- ব্যক্তিগত অনুমতি/ভাষা/ক্যাটাগরি/অতিরিক্ত ভূমিকা: শুধু নিচের র‍্যাঙ্কের কর্মীর
drop policy if exists staff_lang_read  on public.staff_languages;
drop policy if exists staff_lang_write on public.staff_languages;
create policy staff_lang_read  on public.staff_languages for select to authenticated
  using (user_id = auth.uid() or public.can_manage_user(user_id) or public.is_manager());
create policy staff_lang_write on public.staff_languages for all to authenticated
  using (public.can_manage_user(user_id)) with check (public.can_manage_user(user_id));

drop policy if exists staff_cat_read  on public.staff_categories;
drop policy if exists staff_cat_write on public.staff_categories;
create policy staff_cat_read  on public.staff_categories for select to authenticated
  using (user_id = auth.uid() or public.can_manage_user(user_id) or public.is_manager());
create policy staff_cat_write on public.staff_categories for all to authenticated
  using (public.can_manage_user(user_id)) with check (public.can_manage_user(user_id));

drop policy if exists staff_perm_read  on public.staff_permissions;
drop policy if exists staff_perm_write on public.staff_permissions;
create policy staff_perm_read  on public.staff_permissions for select to authenticated
  using (user_id = auth.uid() or public.can_manage_user(user_id));
create policy staff_perm_write on public.staff_permissions for all to authenticated
  using (public.can_manage_user(user_id) and (public.is_super_admin() or public.has_perm('manage_permissions')))
  with check (public.can_manage_user(user_id) and (public.is_super_admin() or public.has_perm('manage_permissions'))
              and (public.is_super_admin() or not granted or public.has_perm(permission)));

drop policy if exists extra_roles_read  on public.staff_extra_roles;
drop policy if exists extra_roles_write on public.staff_extra_roles;
create policy extra_roles_read on public.staff_extra_roles for select to authenticated
  using (user_id = auth.uid() or public.can_manage_user(user_id));
create policy extra_roles_write on public.staff_extra_roles for all to authenticated
  using (public.can_manage_user(user_id) and (public.is_super_admin() or public.has_perm('manage_permissions')))
  with check (public.can_manage_user(user_id) and public.can_assign_role(role)
    and (public.is_super_admin() or not exists (
          select 1 from public.role_permissions rp where rp.role = staff_extra_roles.role and not public.has_perm(rp.permission))));

-- ৫. প্রোফাইল সুরক্ষা: ভূমিকা/অবস্থা বদল ও র‍্যাঙ্ক ------------------------------------
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.role is distinct from old.role or new.status is distinct from old.status
       or new.email is distinct from old.email then
      if new.email is distinct from old.email then raise exception 'only super admin can change email'; end if;
      if not public.can_manage_user(old.id) then
        raise exception 'you cannot change this person (same or higher rank, or yourself)';
      end if;
      if new.role is distinct from old.role and not public.can_assign_role(new.role) then
        raise exception 'you cannot give this role (same or higher rank than yours)';
      end if;
    end if;
  end if;
  if old.role = 'super_admin' and (new.role <> 'super_admin' or new.status <> 'active') then
    if not exists (select 1 from public.profiles p
                   where p.role = 'super_admin' and p.status = 'active' and p.id <> old.id) then
      raise exception 'at least one active super admin must remain';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop policy if exists profiles_read_self on public.profiles;
create policy profiles_read_self on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_manager() or public.has_perm('manage_staff')
         or public.has_perm('manage_permissions') or public.has_review_perm());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.can_manage_user(id))
  with check (id = auth.uid() or public.can_manage_user(id));

-- ৬. অন্যান্য টেবিলের নিয়ম ভূমিকার নাম নয়, অনুমতিতে ----------------------------------------
drop policy if exists languages_write on public.languages;
create policy languages_write on public.languages for all to authenticated
  using (public.has_perm('manage_languages')) with check (public.has_perm('manage_languages'));

drop policy if exists categories_write on public.categories;
drop policy if exists categories_insert on public.categories;
drop policy if exists categories_update on public.categories;
drop policy if exists categories_delete on public.categories;
create policy categories_insert on public.categories for insert to authenticated with check (public.has_perm('manage_categories'));
create policy categories_update on public.categories for update to authenticated
  using (public.has_perm('manage_categories')) with check (public.has_perm('manage_categories'));
create policy categories_delete on public.categories for delete to authenticated using (public.has_perm('delete_categories'));
drop policy if exists cat_tr_write on public.category_translations;
create policy cat_tr_write on public.category_translations for all to authenticated
  using (public.has_perm('manage_categories')) with check (public.has_perm('manage_categories'));

drop policy if exists pages_read on public.pages;
create policy pages_read on public.pages for select using (is_published or public.has_perm('manage_pages'));
drop policy if exists pages_write on public.pages;
create policy pages_write on public.pages for all to authenticated
  using (public.has_perm('manage_pages')) with check (public.has_perm('manage_pages'));
drop policy if exists page_tr_read on public.page_translations;
create policy page_tr_read on public.page_translations for select
  using (exists (select 1 from public.pages p where p.id = page_id and (p.is_published or public.has_perm('manage_pages'))));
drop policy if exists page_tr_write on public.page_translations;
create policy page_tr_write on public.page_translations for all to authenticated
  using (public.has_perm('manage_pages')) with check (public.has_perm('manage_pages'));

drop policy if exists media_update on public.media;
drop policy if exists media_delete on public.media;
create policy media_update on public.media for update to authenticated
  using (public.has_perm('manage_media') or uploaded_by = auth.uid())
  with check (public.has_perm('manage_media') or uploaded_by = auth.uid());
create policy media_delete on public.media for delete to authenticated
  using (public.has_perm('manage_media') or uploaded_by = auth.uid());
drop policy if exists media_objects_update on storage.objects;
drop policy if exists media_objects_delete on storage.objects;
create policy media_objects_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and (public.has_perm('manage_media') or owner = auth.uid()));
create policy media_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (public.has_perm('manage_media') or owner = auth.uid()));

drop policy if exists settings_read on public.site_settings;
drop policy if exists settings_write on public.site_settings;
create policy settings_read on public.site_settings for select using (is_public or public.has_perm('manage_settings'));
create policy settings_write on public.site_settings for all to authenticated
  using (public.has_perm('manage_settings')) with check (public.has_perm('manage_settings'));

drop policy if exists newsletter_manage on public.newsletter_subscribers;
create policy newsletter_manage on public.newsletter_subscribers for all to authenticated
  using (public.has_perm('manage_newsletter')) with check (public.has_perm('manage_newsletter'));
drop policy if exists contact_manage on public.contact_messages;
create policy contact_manage on public.contact_messages for all to authenticated
  using (public.has_perm('manage_settings') or public.has_perm('manage_newsletter'))
  with check (public.has_perm('manage_settings') or public.has_perm('manage_newsletter'));
drop policy if exists logs_read on public.activity_logs;
create policy logs_read on public.activity_logs for select to authenticated using (public.has_perm('view_activity'));

-- ৭. ক্যাটাগরি: parent ঘুরপাক আটকানো, ব্যবহৃত ক্যাটাগরি সরাসরি মোছা বন্ধ, স্থানান্তরসহ ডিলিট -----
create or replace function public.categories_parent_guard()
returns trigger language plpgsql as $$
declare cur uuid := new.parent_id; n int := 0;
begin
  if new.parent_id is null then return new; end if;
  if new.parent_id = new.id then raise exception 'a category cannot be its own parent'; end if;
  while cur is not null and n < 12 loop
    if cur = new.id then raise exception 'category parent loop'; end if;
    select parent_id into cur from public.categories where id = cur;
    n := n + 1;
  end loop;
  return new;
end $$;
drop trigger if exists categories_parent_guard_t on public.categories;
create trigger categories_parent_guard_t before insert or update of parent_id on public.categories
  for each row execute function public.categories_parent_guard();

create or replace function public.categories_delete_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.articles where category_id = old.id) then
    raise exception 'category_in_use: move its stories first';
  end if;
  return old;
end $$;
drop trigger if exists categories_delete_guard_t on public.categories;
create trigger categories_delete_guard_t before delete on public.categories
  for each row execute function public.categories_delete_guard();

-- স্থানান্তরসহ ডিলিট: খবর ও উপ-ক্যাটাগরি নতুন ক্যাটাগরিতে যায়, তারপর ডিলিট। কিছুই অনাথ থাকে না।
create or replace function public.delete_category(p_id uuid, p_move_to uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare moved int := 0; n_art int; n_kids int;
begin
  if not public.has_perm('delete_categories') then raise exception 'not allowed'; end if;
  if not public.can_category(p_id) then raise exception 'not allowed for this category'; end if;
  select count(*) into n_art from public.articles where category_id = p_id;
  if n_art > 0 and p_move_to is null then raise exception 'category_in_use: choose a category to move the stories to'; end if;
  if p_move_to is not null then
    if p_move_to = p_id or not exists (select 1 from public.categories where id = p_move_to) then
      raise exception 'invalid target category';
    end if;
    update public.articles set category_id = p_move_to where category_id = p_id;
    get diagnostics moved = row_count;
    update public.categories set parent_id = p_move_to where parent_id = p_id and id <> p_move_to;
  end if;
  select count(*) into n_kids from public.categories where parent_id = p_id;
  -- উপ-ক্যাটাগরি থাকলে (স্থানান্তর ছাড়া) তারা সবার উপরের স্তরে উঠে আসে
  update public.categories set parent_id = null where parent_id = p_id;
  delete from public.categories where id = p_id;
  insert into public.activity_logs (actor_id, action, entity, entity_id, detail)
  values (auth.uid(), 'category.delete', 'category', p_id::text, jsonb_build_object('moved', moved, 'move_to', p_move_to, 'children', n_kids));
  return moved;
end $$;
revoke all on function public.delete_category(uuid, uuid) from public, anon;
grant execute on function public.delete_category(uuid, uuid) to authenticated;

-- ৮. সোশ্যাল লিংক (ডাটাবেস থেকে) ----------------------------------------------------------
create table if not exists public.social_links (
  id             uuid primary key default gen_random_uuid(),
  platform       text not null check (platform ~ '^[a-z][a-z0-9_-]{0,30}$'),
  name           text not null check (length(name) between 1 and 60),
  url            text not null check (url ~* '^https?://' and length(url) <= 500),
  icon_url       text,
  labels         jsonb not null default '{}'::jsonb,      -- {"bn":"ফেসবুক","en":"Facebook",...}
  sort_order     int not null default 0,
  is_active      boolean not null default true,
  show_in_footer boolean not null default true,
  created_at     timestamptz not null default now()
);
alter table public.social_links enable row level security;
revoke all on public.social_links from anon;
grant select on public.social_links to anon;
grant select, insert, update, delete on public.social_links to authenticated;
drop policy if exists social_read on public.social_links;
drop policy if exists social_write on public.social_links;
create policy social_read on public.social_links for select
  using ((is_active and show_in_footer) or public.has_perm('manage_social'));
create policy social_write on public.social_links for all to authenticated
  using (public.has_perm('manage_social')) with check (public.has_perm('manage_social'));

insert into public.social_links (platform, name, url, sort_order)
select v.platform, v.name, coalesce(s.value ->> v.platform, v.def), v.ord
from (values ('facebook','Facebook','https://www.facebook.com/chintangan.page/',1),
             ('youtube','YouTube','https://www.youtube.com/@chintaangan',2),
             ('instagram','Instagram','https://www.instagram.com/official.chintangan/',3),
             ('x','X','https://x.com/chintaangan',4)) as v(platform, name, def, ord)
left join public.site_settings s on s.key = 'social'
where not exists (select 1 from public.social_links)
  and coalesce(s.value ->> v.platform, v.def) ~* '^https?://';

-- ৯. ওয়েবসাইট পরিচিতি (প্রতিটি সক্রিয় ভাষায়): নতুন কী-গুলো ----------------------------------
insert into public.site_settings (key, value, is_public) values
  ('about_full',      '{}', true),
  ('seo_title',       '{}', true),
  ('seo_description', '{}', true),
  ('seo_keywords',    '{}', true)
on conflict (key) do nothing;

-- ১০. নিউজলেটার ------------------------------------------------------------------------
alter table public.newsletter_subscribers
  add column if not exists confirm_token uuid not null default gen_random_uuid(),
  add column if not exists verified_at timestamptz,
  add column if not exists confirm_sent_at timestamptz,
  add column if not exists unsubscribed_at timestamptz,
  add column if not exists source text;
-- যারা আগে "সক্রিয়" ছিল তাদের verified ধরা হলো
update public.newsletter_subscribers set verified_at = coalesce(verified_at, created_at) where status = 'active' and verified_at is null;

create table if not exists public.newsletter_subscriber_categories (
  subscriber_id uuid not null references public.newsletter_subscribers(id) on delete cascade,
  category_id   uuid not null references public.categories(id) on delete cascade,
  primary key (subscriber_id, category_id)
);

create table if not exists public.newsletter_templates (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 80),
  html       text not null check (length(html) <= 100000),   -- {{content}} ও {{unsubscribe_url}} বসে
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.newsletter_campaigns (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 1 and 120),
  lang         text not null references public.languages(code) on update cascade,
  subject      text not null check (length(subject) between 1 and 200),
  preheader    text check (length(preheader) <= 200),
  body_html    text not null default '' check (length(body_html) <= 200000),
  template_id  uuid references public.newsletter_templates(id) on delete set null,
  category_id  uuid references public.categories(id) on delete set null,
  article_ids  uuid[] not null default '{}',
  status       text not null default 'draft'
               check (status in ('draft','pending_approval','scheduled','sending','sent','cancelled')),
  scheduled_at timestamptz,
  started_at   timestamptz,
  sent_at      timestamptz,
  auto_source  uuid,
  created_by   uuid references public.profiles(id) on delete set null,
  approved_by  uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists newsletter_campaigns_status_idx on public.newsletter_campaigns (status, scheduled_at);

create table if not exists public.newsletter_deliveries (
  campaign_id   uuid not null references public.newsletter_campaigns(id) on delete cascade,
  subscriber_id uuid not null references public.newsletter_subscribers(id) on delete cascade,
  email         text not null,
  status        text not null default 'queued' check (status in ('queued','sent','failed')),
  error         text,
  provider_id   text,
  attempts      int not null default 0,
  sent_at       timestamptz,
  primary key (campaign_id, subscriber_id)
);
create index if not exists newsletter_deliveries_q on public.newsletter_deliveries (campaign_id, status);

create table if not exists public.newsletter_schedules (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(name) between 1 and 120),
  lang             text not null references public.languages(code) on update cascade,
  category_id      uuid references public.categories(id) on delete set null,
  frequency        text not null check (frequency in ('daily','weekly','custom')),
  weekday          int check (weekday between 0 and 6),          -- ০=রবিবার (ঢাকার সময়ে)
  hour             int not null default 8 check (hour between 0 and 23),
  every_hours      int check (every_hours between 1 and 720),    -- custom
  max_articles     int not null default 8 check (max_articles between 1 and 30),
  require_approval boolean not null default true,
  is_active        boolean not null default true,
  last_run_at      timestamptz,
  next_run_at      timestamptz,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['newsletter_subscriber_categories','newsletter_templates','newsletter_campaigns','newsletter_deliveries','newsletter_schedules'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_manage', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_perm(%L)) with check (public.has_perm(%L))',
                   t || '_manage', t, 'manage_newsletter', 'manage_newsletter');
  end loop;
end $$;

insert into public.newsletter_templates (name, html, is_default)
select 'ডিফল্ট', '<div style="max-width:640px;margin:0 auto;font-family:Arial,sans-serif;color:#060638"><div style="background:#060638;color:#fff;padding:18px 24px;font-size:20px;font-weight:bold">Chintangan</div><div style="padding:24px;line-height:1.7">{{content}}</div><div style="padding:16px 24px;font-size:12px;color:#667;border-top:1px solid #dde">আপনি এই ইমেইল পাচ্ছেন কারণ আপনি চিন্তাঙ্গনের নিউজলেটারে সাবস্ক্রাইব করেছেন। <a href="{{unsubscribe_url}}">আনসাবস্ক্রাইব করুন</a></div></div>', true
where not exists (select 1 from public.newsletter_templates);

insert into public.app_migrations (name) values ('20261222000008_roles_permissions_social_newsletter') on conflict do nothing;

-- ===== 20261224000009_role_default_powers.sql =====
-- ধাপ ১২: প্রতিটি পদের ডিফল্ট ক্ষমতা পূর্ণ করা (শুধু যোগ করে; কিছু মোছে না, কাস্টম বদল অক্ষত)।
-- একবারই চলে (app_migrations রেকর্ড দিয়ে সুরক্ষিত)।
do $$
begin
if not exists (select 1 from public.app_migrations where name = '20261224000009_role_default_powers') then
  insert into public.role_permissions (role, permission)
  select r.role, p from (values
    ('editor_in_chief',    array['manage_settings','manage_languages','manage_roles']),
    ('executive_editor',   array['manage_settings','manage_languages','manage_permissions']),
    ('managing_editor',    array['manage_languages','manage_permissions']),
    ('deputy_editor',      array['manage_newsletter','manage_social','view_activity','manage_settings']),
    ('associate_editor',   array['manage_pages','delete_categories','manage_social','manage_newsletter']),
    ('editor',             array['manage_categories','manage_pages']),
    ('news_editor',        array['manage_categories','manage_pages']),
    ('section_editor',     array['manage_pages']),
    ('language_manager',   array['create_articles','edit_own_articles','manage_settings','publish_articles','approve_articles']),
    ('sub_editor',         array['approve_articles']),
    ('copy_editor',        array['review_articles','edit_own_articles']),
    ('language_editor',    array['edit_own_articles']),
    ('translation_editor', array['unpublish_articles']),
    ('media_manager',      array['delete_articles']),
    ('photo_editor',       array['view_articles']),
    ('social_media_manager', array['manage_media']),
    ('newsletter_manager', array['manage_media','manage_pages']),
    ('seo_manager',        array['manage_settings','manage_pages','review_articles','request_revision','edit_own_articles']),
    ('seo_editor',         array['view_articles','edit_assigned_articles','review_articles','request_revision']),
    ('website_content_manager', array['manage_settings','manage_social','delete_categories','manage_newsletter','create_articles','edit_own_articles']),
    ('proofreader',        array['review_articles','request_revision']),
    ('correspondent',      array['view_articles']),
    ('translator',         array['view_articles']),
    ('video_editor',       array['view_articles','create_articles','edit_own_articles','manage_media'])
  ) as r(role, perms), unnest(r.perms) as p
  where exists (select 1 from public.roles x where x.key = r.role)
  on conflict do nothing;
  -- ম্যানেজিং ডিরেক্টর: সব অনুমতি (শুধু সুপার-অ্যাডমিন-সংরক্ষিত বিষয় ছাড়া, যা অনুমতি দিয়ে নয়, পদস্তরে আটকানো)
  insert into public.role_permissions (role, permission)
  select 'managing_director', p from unnest(array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_languages','manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions','manage_roles']) p
  where exists (select 1 from public.roles x where x.key = 'managing_director')
  on conflict do nothing;
  -- কোনো সিস্টেম-ভূমিকার যদি একটিও অনুমতি না থাকে (আগের আপডেট মাঝপথে আটকে গেলে), তাহলে অন্তত দেখার/লেখার ন্যূনতম অনুমতি
  insert into public.role_permissions (role, permission)
  select r.key, p from public.roles r, unnest(array['view_articles']) p
  where r.is_staff and r.key <> 'super_admin'
    and not exists (select 1 from public.role_permissions rp where rp.role = r.key)
  on conflict do nothing;
  insert into public.app_migrations (name) values ('20261224000009_role_default_powers') on conflict do nothing;
end if; end $$;

-- ===== 20261224000010_demo_content.sql =====
-- ডেমো কনটেন্ট (সাইট ভরা দেখাতে)। সব ডেমো ড্যাশবোর্ড > সিস্টেম > “ডেমো কনটেন্ট মুছুন” বোতামে একসাথে মোছা যায়।
-- একবারই বসে; মুছে ফেললে আবার আসে না।
do $$
declare au uuid; cid uuid; aid uuid; i int := 0; sl text;
begin
if exists (select 1 from public.app_migrations where name = '20261224000010_demo_content') then return; end if;
select id into au from public.profiles where role in ('super_admin','managing_director') order by (role='super_admin') desc, created_at limit 1;

  select id into cid from public.categories where slug='world';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/world.webp', 'ডেমো ছবি', null, array['__demo__'], true, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-world-1-bn', 'বিভিন্ন দেশের শিক্ষার্থীদের নতুন আন্তর্জাতিক বিনিময় কর্মসূচি', 'বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-world-1-en', 'International exchange programme opens for students in twelve countries', 'Events from around the world and the context behind them', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Events from around the world and the context behind them</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-world-1-ar', 'برنامج تبادل دولي جديد للطلاب في اثنتي عشرة دولة', 'أحداث من مختلف أنحاء العالم والسياق وراءها', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>أحداث من مختلف أنحاء العالم والسياق وراءها</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-world-1-ur', 'بارہ ممالک کے طلبہ کے لیے نیا بین الاقوامی تبادلہ پروگرام', 'دنیا بھر کے واقعات اور ان کا پس منظر', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>دنیا بھر کے واقعات اور ان کا پس منظر</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='world';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/world.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-world-2-bn', 'জলবায়ু সম্মেলনের আগে নগর-পরিকল্পনাবিদদের নতুন প্রস্তাব', 'বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিশ্বের নানা প্রান্তের ঘটনা ও তার পেছনের প্রেক্ষাপট</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-world-2-en', 'Urban planners publish a new proposal ahead of the climate summit', 'Events from around the world and the context behind them', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Events from around the world and the context behind them</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='bangladesh';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/bangladesh.webp', 'ডেমো ছবি', null, array['__demo__'], true, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-bangladesh-1-bn', 'গ্রামীণ গ্রন্থাগারে ডিজিটাল পাঠের নতুন উদ্যোগ', 'দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-bangladesh-1-en', 'A new digital reading drive reaches village libraries', 'Everyday life, economy and society across the country', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Everyday life, economy and society across the country</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-bangladesh-1-ar', 'مبادرة جديدة للقراءة الرقمية في مكتبات القرى', 'جوانب من الحياة اليومية والاقتصاد والمجتمع', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>جوانب من الحياة اليومية والاقتصاد والمجتمع</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-bangladesh-1-ur', 'گاؤں کی لائبریریوں میں ڈیجیٹل مطالعے کی نئی مہم', 'ملک میں روزمرہ زندگی، معیشت اور معاشرہ', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>ملک میں روزمرہ زندگی، معیشت اور معاشرہ</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='bangladesh';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/bangladesh.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-bangladesh-2-bn', 'নদীভিত্তিক পর্যটনে স্থানীয় তরুণদের উদ্যোগ', 'দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>দেশের জনজীবন, অর্থনীতি ও সমাজের বিভিন্ন দিক</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-bangladesh-2-en', 'Local youth build river-based tourism projects', 'Everyday life, economy and society across the country', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Everyday life, economy and society across the country</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='politics';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/politics.webp', 'ডেমো ছবি', null, array['__demo__'], true, true, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-politics-1-bn', 'নীতি-আলোচনায় নাগরিক অংশগ্রহণ বাড়াতে নতুন প্ল্যাটফর্ম', 'নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-politics-1-en', 'A new platform aims to widen citizen input in policy debates', 'Discussion of policy, institutions and civic responsibility', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Discussion of policy, institutions and civic responsibility</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-politics-1-ar', 'منصة جديدة لتوسيع مشاركة المواطنين في النقاشات السياسية', 'نقاش حول السياسات والمؤسسات والمسؤولية المدنية', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>نقاش حول السياسات والمؤسسات والمسؤولية المدنية</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-politics-1-ur', 'پالیسی مباحثے میں شہریوں کی شرکت بڑھانے کے لیے نیا پلیٹ فارم', 'پالیسی، اداروں اور شہری ذمہ داری پر گفتگو', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>پالیسی، اداروں اور شہری ذمہ داری پر گفتگو</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='politics';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/politics.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-politics-2-bn', 'স্থানীয় সরকারের বাজেট বোঝার সহজ গাইড', 'নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>নীতি, প্রতিষ্ঠান ও নাগরিক দায়িত্ব নিয়ে আলোচনা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-politics-2-en', 'A plain guide to understanding local government budgets', 'Discussion of policy, institutions and civic responsibility', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Discussion of policy, institutions and civic responsibility</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='business';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/business.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-business-1-bn', 'ছোট উদ্যোক্তাদের জন্য অনলাইন বিক্রির প্রশিক্ষণ শুরু', 'বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-business-1-en', 'Online selling workshops start for small entrepreneurs', 'Plain explanations of markets, enterprise and the economy', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Plain explanations of markets, enterprise and the economy</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-business-1-ar', 'ورش تدريب على البيع عبر الإنترنت لأصحاب المشاريع الصغيرة', 'شروحات مبسطة للأسواق والمشاريع والاقتصاد', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>شروحات مبسطة للأسواق والمشاريع والاقتصاد</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-business-1-ur', 'چھوٹے کاروباریوں کے لیے آن لائن فروخت کی تربیت شروع', 'منڈی، کاروبار اور معیشت کی آسان وضاحت', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>منڈی، کاروبار اور معیشت کی آسان وضاحت</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='business';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/business.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-business-2-bn', 'টেকসই প্যাকেজিংয়ে বিনিয়োগ বাড়ছে', 'বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বাজার, উদ্যোগ ও অর্থনীতির সহজ ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-business-2-en', 'Investment in sustainable packaging keeps growing', 'Plain explanations of markets, enterprise and the economy', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Plain explanations of markets, enterprise and the economy</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='technology';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/technology.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-technology-1-bn', 'স্কুলে কোডিং শেখানোর নতুন বিনামূল্যের পাঠক্রম', 'প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-technology-1-en', 'A free coding curriculum arrives for secondary schools', 'How technology is changing everyday life', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>How technology is changing everyday life</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-technology-1-ar', 'منهج مجاني جديد لتعليم البرمجة في المدارس', 'كيف تغيّر التكنولوجيا حياتنا اليومية', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>كيف تغيّر التكنولوجيا حياتنا اليومية</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-technology-1-ur', 'اسکولوں میں کوڈنگ سکھانے کا نیا مفت نصاب', 'ٹیکنالوجی روزمرہ زندگی کو کیسے بدل رہی ہے', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>ٹیکنالوجی روزمرہ زندگی کو کیسے بدل رہی ہے</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='technology';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/technology.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-technology-2-bn', 'স্মার্টফোনের ব্যাটারি দীর্ঘস্থায়ী করার সহজ কিছু উপায়', 'প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>প্রযুক্তি কীভাবে দৈনন্দিন জীবন বদলাচ্ছে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-technology-2-en', 'Simple ways to make your smartphone battery last longer', 'How technology is changing everyday life', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>How technology is changing everyday life</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='science';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/science.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-science-1-bn', 'রাতের আকাশ দেখার জন্য নাগরিক বিজ্ঞান উৎসব', 'বিজ্ঞানের নতুন আবিষ্কার ও তার মানে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিজ্ঞানের নতুন আবিষ্কার ও তার মানে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-science-1-en', 'A citizen-science festival invites everyone to watch the night sky', 'New discoveries in science and what they mean', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>New discoveries in science and what they mean</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-science-1-ar', 'مهرجان علمي للمواطنين لمراقبة سماء الليل', 'اكتشافات علمية جديدة ومعناها', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>اكتشافات علمية جديدة ومعناها</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-science-1-ur', 'رات کے آسمان کے مشاہدے کے لیے شہری سائنس میلہ', 'سائنس کی نئی دریافتیں اور ان کے معنی', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>سائنس کی نئی دریافتیں اور ان کے معنی</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='science';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/science.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-science-2-bn', 'মাটির স্বাস্থ্য পরীক্ষায় নতুন সহজ পদ্ধতি', 'বিজ্ঞানের নতুন আবিষ্কার ও তার মানে', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>বিজ্ঞানের নতুন আবিষ্কার ও তার মানে</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-science-2-en', 'A simpler method for testing soil health', 'New discoveries in science and what they mean', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>New discoveries in science and what they mean</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='education';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/education.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-education-1-bn', 'শিক্ষকদের জন্য মিশ্র-পদ্ধতির নতুন প্রশিক্ষণ', 'শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-education-1-en', 'New blended-learning training for teachers', 'News about education, learning and schools', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>News about education, learning and schools</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-education-1-ar', 'تدريب جديد للمعلمين على التعلم المدمج', 'أخبار التعليم والتعلّم والمدارس', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>أخبار التعليم والتعلّم والمدارس</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-education-1-ur', 'اساتذہ کے لیے مخلوط تدریس کی نئی تربیت', 'تعلیم، سیکھنے اور اداروں کی خبریں', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>تعلیم، سیکھنے اور اداروں کی خبریں</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='education';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/education.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-education-2-bn', 'পরীক্ষার আগে মানসিক চাপ কমানোর পাঁচটি অভ্যাস', 'শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>শিক্ষা, শেখা ও শিক্ষাপ্রতিষ্ঠানের খবর</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-education-2-en', 'Five habits that ease exam stress', 'News about education, learning and schools', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>News about education, learning and schools</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='sports';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/sports.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-sports-1-bn', 'আন্তঃস্কুল ফুটবল টুর্নামেন্টের উদ্বোধনী দিনে উৎসব', 'খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-sports-1-en', 'Opening day brings festival mood to the inter-school football tournament', 'Match reports, analysis and the people behind sport', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Match reports, analysis and the people behind sport</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-sports-1-ar', 'افتتاح بطولة كرة القدم بين المدارس بأجواء احتفالية', 'تقارير المباريات وتحليلات وقصص الناس', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>تقارير المباريات وتحليلات وقصص الناس</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-sports-1-ur', 'بین الاسکول فٹبال ٹورنامنٹ کا جشن کے ماحول میں آغاز', 'میچ رپورٹس، تجزیے اور کھلاڑیوں کی کہانیاں', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>میچ رپورٹس، تجزیے اور کھلاڑیوں کی کہانیاں</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='sports';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/sports.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-sports-2-bn', 'নতুন প্রজন্মের সাঁতারুদের জন্য উন্মুক্ত অনুশীলন', 'খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>খেলার মাঠের খবর, বিশ্লেষণ ও মানুষের গল্প</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-sports-2-en', 'Open practice sessions welcome a new generation of swimmers', 'Match reports, analysis and the people behind sport', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Match reports, analysis and the people behind sport</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='opinion';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/opinion.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-opinion-1-bn', 'পড়ার অভ্যাস ফিরিয়ে আনতে আমরা কী করতে পারি', 'লেখকের নিজস্ব মত ও যুক্তি', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>লেখকের নিজস্ব মত ও যুক্তি</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-opinion-1-en', 'What can we do to bring back the habit of reading', 'The author''s own views and reasoning', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>The author''s own views and reasoning</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-opinion-1-ar', 'ماذا نفعل لإعادة عادة القراءة', 'آراء الكاتب وحججه', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>آراء الكاتب وحججه</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-opinion-1-ur', 'مطالعے کی عادت واپس لانے کے لیے ہم کیا کر سکتے ہیں', 'مصنف کی اپنی رائے اور دلائل', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>مصنف کی اپنی رائے اور دلائل</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='opinion';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/opinion.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-opinion-2-bn', 'শহরের শব্দদূষণ নিয়ে আমাদের নীরবতা কেন', 'লেখকের নিজস্ব মত ও যুক্তি', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>লেখকের নিজস্ব মত ও যুক্তি</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-opinion-2-en', 'Why are we so quiet about noise in our cities', 'The author''s own views and reasoning', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>The author''s own views and reasoning</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='videos';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'video_story', 'published', cid, au, '/demo/videos.webp', 'ডেমো ছবি', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', array['__demo__'], false, false, now() - ((i*3 + 5) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-videos-1-bn', 'এক মিনিটে জানুন: বৃষ্টির পানি সংরক্ষণের সহজ উপায়', 'ভিডিও প্রতিবেদন ও ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>ভিডিও প্রতিবেদন ও ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-videos-1-en', 'In one minute: easy ways to store rainwater', 'Video reports and explainers', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Video reports and explainers</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ar', 'demo-videos-1-ar', 'في دقيقة: طرق سهلة لتخزين مياه الأمطار', 'تقارير وشروحات مصوّرة', '<p>يعرض هذا التقرير الخلفية والنقاط الرئيسية وما قد يحدث لاحقًا بلغة بسيطة للقارئ.</p><p>تقارير وشروحات مصوّرة</p><p>تسعى تشينتانغان إلى تجاوز العناوين نحو الفهم: الحقائق والسياق والتحليل معًا.</p><p><em>(هذا محتوى تجريبي ويمكن حذفه من لوحة التحكم.)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'ur', 'demo-videos-1-ur', 'ایک منٹ میں: بارش کا پانی محفوظ کرنے کے آسان طریقے', 'ویڈیو رپورٹس اور وضاحتیں', '<p>اس رپورٹ میں قاری کے لیے آسان زبان میں پس منظر، اہم نکات اور آئندہ امکانات بیان کیے گئے ہیں۔</p><p>ویڈیو رپورٹس اور وضاحتیں</p><p>چنتانگن سرخیوں سے آگے بڑھ کر سمجھ کی طرف جانا چاہتا ہے: حقائق، پس منظر اور تجزیہ ایک ساتھ۔</p><p><em>(یہ ڈیمو مواد ہے اور ڈیش بورڈ سے ہٹایا جا سکتا ہے۔)</em></p>', 'published', now() - ((i*3 + 5) || ' hours')::interval);
  end if;
  select id into cid from public.categories where slug='videos';
  if cid is not null then i := i + 1; aid := gen_random_uuid();
    insert into public.articles (id, content_type, status, category_id, author_id, cover_image_url, cover_image_alt, video_url, tags, is_featured, is_breaking, published_at, view_count)
    values (aid, 'article', 'published', cid, au, '/demo/videos.webp', 'ডেমো ছবি', null, array['__demo__'], false, false, now() - ((i*3 + 10) || ' hours')::interval, (random()*900+40)::int);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'bn', 'demo-videos-2-bn', 'ভিডিও: পুরোনো বইয়ের দোকানে একটি বিকেল', 'ভিডিও প্রতিবেদন ও ব্যাখ্যা', '<p>পাঠকের জন্য সহজ ভাষায় সাজানো এই প্রতিবেদনে বিষয়টির প্রেক্ষাপট, প্রধান দিকগুলো এবং সামনে কী হতে পারে তা তুলে ধরা হয়েছে।</p><p>ভিডিও প্রতিবেদন ও ব্যাখ্যা</p><p>চিন্তাঙ্গন শিরোনামের বাইরে গিয়ে উপলব্ধির পথে হাঁটতে চায়: তথ্য, প্রেক্ষাপট ও বিশ্লেষণ একসাথে।</p><p><em>(এটি ডেমো কনটেন্ট; ড্যাশবোর্ড থেকে মুছে ফেলা যাবে।)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
    insert into public.article_translations (article_id, lang, slug, title, summary, body, status, published_at)
    values (aid, 'en', 'demo-videos-2-en', 'Video: an afternoon in an old bookshop', 'Video reports and explainers', '<p>This report lays out the background, the main points and what may come next in plain language for the reader.</p><p>Video reports and explainers</p><p>Chintangan aims to go beyond headlines towards understanding: facts, context and analysis together.</p><p><em>(This is demo content and can be removed from the dashboard.)</em></p>', 'published', now() - ((i*3 + 10) || ' hours')::interval);
  end if;

  -- ডেমো সাবস্ক্রাইবার, বার্তা, ক্যাম্পেইন, মিডিয়া
  insert into public.newsletter_subscribers (email, lang, status, source, verified_at)
  select 'demo' || g || '@example.com', (array['bn','bn','en','ar','ur','bn'])[g], 'active', 'demo', now() - (g || ' days')::interval from generate_series(1,6) g
  on conflict do nothing;
  insert into public.contact_messages (name, email, subject, message)
  values ('ডেমো পাঠক', 'demo.reader@example.com', '[ডেমো] সাইট নিয়ে মতামত', 'সাইটটি খুব সুন্দর হয়েছে। (ডেমো বার্তা)'),
         ('Demo Visitor', 'demo.visitor@example.com', '[ডেমো] Partnership question', 'Hello, how can we contribute stories? (demo message)'),
         ('ডেমো লেখক', 'demo.writer@example.com', '[ডেমো] লেখা পাঠানোর নিয়ম', 'আমি কীভাবে লেখা পাঠাতে পারি? (ডেমো বার্তা)');
  insert into public.newsletter_campaigns (name, lang, subject, preheader, body_html, status, sent_at)
  values ('[ডেমো] সাপ্তাহিক সংকলন', 'bn', 'এই সপ্তাহের সেরা লেখা', 'চিন্তাঙ্গনের নির্বাচিত লেখা', '<p>এই সপ্তাহের নির্বাচিত লেখা (ডেমো)।</p>', 'draft', null);

  insert into public.media (path, url, mime_type, size_bytes, alt_text, uploaded_by) values
    ('demo/world.webp', '/demo/world.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/bangladesh.webp', '/demo/bangladesh.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/politics.webp', '/demo/politics.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/business.webp', '/demo/business.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/technology.webp', '/demo/technology.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/science.webp', '/demo/science.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/education.webp', '/demo/education.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/sports.webp', '/demo/sports.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/opinion.webp', '/demo/opinion.webp', 'image/webp', 5000, 'ডেমো ছবি', au),
    ('demo/videos.webp', '/demo/videos.webp', 'image/webp', 5000, 'ডেমো ছবি', au)
  on conflict (path) do nothing;
  insert into public.app_migrations (name) values ('20261224000010_demo_content') on conflict do nothing;
end $$;


-- ডেমো মোছার ফাংশন (শুধু সেটিংস-ব্যবস্থাপনার অনুমতি যাঁর আছে)
create or replace function public.remove_demo_content()
returns jsonb language plpgsql security definer set search_path = public as $$
declare a int; s int; m int; c int; md int;
begin
  if not public.has_perm('manage_settings') then raise exception 'not allowed'; end if;
  delete from public.articles where '__demo__' = any(tags); get diagnostics a = row_count;
  delete from public.newsletter_subscribers where source = 'demo'; get diagnostics s = row_count;
  delete from public.contact_messages where subject like '[ডেমো]%'; get diagnostics m = row_count;
  delete from public.newsletter_campaigns where name like '[ডেমো]%'; get diagnostics c = row_count;
  delete from public.media where path like 'demo/%'; get diagnostics md = row_count;
  return jsonb_build_object('articles', a, 'subscribers', s, 'messages', m, 'campaigns', c, 'media', md);
end $$;
revoke all on function public.remove_demo_content() from public, anon;
grant execute on function public.remove_demo_content() to authenticated;

create or replace function public.demo_content_count()
returns int language sql stable security definer set search_path = public as $$
  select case when public.has_perm('manage_settings') then (select count(*)::int from public.articles where '__demo__' = any(tags)) else 0 end
$$;
revoke all on function public.demo_content_count() from public, anon;
grant execute on function public.demo_content_count() to authenticated;

-- ===== 20261225000011_newsroom_tools.sql =====
-- ধাপ ১৪: নিউজরুমের কাজ (লেখক/টিম পেজ, সংশোধনী, কাজ বণ্টন, অ্যানালিটিক্স) + পদভিত্তিক ডিফল্ট ক্ষমতার সুশৃঙ্খল তালিকা।
-- নতুন টেবিল/কলাম যোগ হয়; কিছু মোছে না। শুধু পদের ডিফল্ট অনুমতি একবার নতুন তালিকায় বসে (ব্যক্তিগত বদল ও কাস্টম পদ অক্ষত)।

-- ১. প্রোফাইলে জনসমক্ষের তথ্য ---------------------------------------------------------
alter table public.profiles add column if not exists public_title text;
alter table public.profiles add column if not exists show_public boolean not null default false;
alter table public.profiles add column if not exists handle text generated always as ('u' || substr(md5(id::text), 1, 8)) stored;
create unique index if not exists profiles_handle_key on public.profiles (handle);

create or replace view public.public_staff as
  select p.id, p.handle, p.full_name, p.avatar_url, p.bio, p.public_title, r.label_bn, r.label_en, r.rank
  from public.profiles p join public.roles r on r.key = p.role
  where p.show_public and p.status = 'active' and r.is_staff;
grant select on public.public_staff to anon, authenticated;

-- ২. সংশোধনী / হালনাগাদ ------------------------------------------------------------------
create table if not exists public.article_corrections (
  id         bigint generated always as identity primary key,
  article_id uuid not null references public.articles(id) on delete cascade,
  lang       text not null,
  kind       text not null default 'correction' check (kind in ('correction','update','clarification')),
  note       text not null check (char_length(note) between 3 and 2000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists article_corrections_idx on public.article_corrections (article_id, lang, created_at);
alter table public.article_corrections enable row level security;
grant select on public.article_corrections to anon, authenticated;
grant insert, delete on public.article_corrections to authenticated;
drop policy if exists corr_read on public.article_corrections;
create policy corr_read on public.article_corrections for select to anon, authenticated using (
  public.is_staff() or exists (select 1 from public.article_translations t
    where t.article_id = article_corrections.article_id and t.lang = article_corrections.lang
      and t.status in ('published','scheduled') and t.published_at <= now()));
drop policy if exists corr_add on public.article_corrections;
create policy corr_add on public.article_corrections for insert to authenticated
  with check (public.has_perm('add_corrections') and created_by = auth.uid());
drop policy if exists corr_del on public.article_corrections;
create policy corr_del on public.article_corrections for delete to authenticated using (public.has_perm('add_corrections'));

-- ৩. কাজ বণ্টন -----------------------------------------------------------------------------
create or replace function public.is_staff_user(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select r.is_staff from public.profiles p join public.roles r on r.key = p.role where p.id = p_id and p.status = 'active'), false)
$$;

create table if not exists public.assignments (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 200),
  brief       text,
  assignee_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  lang        text,
  category_id uuid references public.categories(id) on delete set null,
  article_id  uuid references public.articles(id) on delete set null,
  due_at      timestamptz,
  status      text not null default 'todo' check (status in ('todo','in_progress','submitted','done','cancelled')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists assignments_assignee_idx on public.assignments (assignee_id, status);
alter table public.assignments enable row level security;
grant select, insert, update, delete on public.assignments to authenticated;
drop policy if exists asg_read on public.assignments;
create policy asg_read on public.assignments for select to authenticated
  using (assignee_id = auth.uid() or assigned_by = auth.uid() or public.has_perm('assign_stories'));
drop policy if exists asg_insert on public.assignments;
create policy asg_insert on public.assignments for insert to authenticated
  with check (public.has_perm('assign_stories') and assigned_by = auth.uid() and public.is_staff_user(assignee_id));
drop policy if exists asg_update on public.assignments;
create policy asg_update on public.assignments for update to authenticated
  using (assignee_id = auth.uid() or assigned_by = auth.uid() or public.has_perm('assign_stories'))
  with check (assignee_id = auth.uid() or assigned_by = auth.uid() or public.has_perm('assign_stories'));
drop policy if exists asg_delete on public.assignments;
create policy asg_delete on public.assignments for delete to authenticated
  using (assigned_by = auth.uid() or public.has_perm('assign_stories'));

-- যাকে কাজ দেওয়া হয়েছে সে শুধু অবস্থা ও সংযুক্ত নিউজ বদলাতে পারে
create or replace function public.assignments_guard() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if not public.has_perm('assign_stories') and coalesce(old.assigned_by, '00000000-0000-0000-0000-000000000000') is distinct from auth.uid() then
    if new.title is distinct from old.title or new.brief is distinct from old.brief or new.assignee_id is distinct from old.assignee_id
       or new.assigned_by is distinct from old.assigned_by or new.lang is distinct from old.lang
       or new.category_id is distinct from old.category_id or new.due_at is distinct from old.due_at then
      raise exception 'only status and linked story can be changed by the assignee';
    end if;
    if new.status in ('done','cancelled') then raise exception 'assignee cannot close an assignment'; end if;
  end if;
  return new;
end $$;
drop trigger if exists assignments_guard_trg on public.assignments;
create trigger assignments_guard_trg before update on public.assignments for each row execute function public.assignments_guard();

-- কাজ দেওয়ার জন্য কর্মী তালিকা (অন্যের প্রোফাইল পড়ার অনুমতি ছাড়াই, শুধু নাম ও পদ)
create or replace function public.assignable_staff()
returns table (id uuid, full_name text, role_label text) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_perm('assign_stories') then return; end if;
  return query select p.id, coalesce(nullif(p.full_name, ''), p.email), r.label_bn
    from public.profiles p join public.roles r on r.key = p.role
    where p.status = 'active' and r.is_staff and r.key not in ('super_admin') order by 2;
end $$;
revoke all on function public.assignable_staff() from public, anon;
grant execute on function public.assignable_staff() to authenticated;

-- ৪. অ্যানালিটিক্স ----------------------------------------------------------------------------
create or replace function public.analytics_summary(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(coalesce(p_days, 30), 1), 365); since timestamptz;
begin
  if not public.has_perm('view_analytics') then raise exception 'not allowed'; end if;
  since := now() - (d || ' days')::interval;
  return jsonb_build_object(
    'days', d,
    'totals', jsonb_build_object(
      'published', (select count(*) from public.article_translations where status = 'published'),
      'published_period', (select count(*) from public.article_translations where status = 'published' and published_at >= since),
      'views', (select coalesce(sum(view_count), 0) from public.articles),
      'subscribers', (select count(*) from public.newsletter_subscribers where status = 'active'),
      'subscribers_new', (select count(*) from public.newsletter_subscribers where created_at >= since),
      'pending_review', (select count(*) from public.article_translations where status in ('submitted','under_review'))),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', g::date, 'n', (
        select count(*) from public.article_translations t where t.status = 'published' and t.published_at::date = g::date)) order by g)
        from generate_series(since::date, now()::date, '1 day') g), '[]'::jsonb),
    'by_lang', coalesce((select jsonb_agg(jsonb_build_object('lang', lang, 'n', n) order by n desc) from (
        select lang, count(*) n from public.article_translations where status = 'published' group by lang) x), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(row_to_json(x)) from (
        select a.id, a.view_count as views, tt.title, tt.lang, tt.slug
        from public.articles a
        join lateral (select t.title, t.lang, t.slug from public.article_translations t
                      where t.article_id = a.id and t.status = 'published' order by (t.lang = 'bn') desc, t.published_at limit 1) tt on true
        where a.deleted_at is null order by a.view_count desc nulls last limit 10) x), '[]'::jsonb),
    'by_category', coalesce((select jsonb_agg(row_to_json(x)) from (
        select c.slug, coalesce((select ct.name from public.category_translations ct where ct.category_id = c.id order by (ct.lang = 'bn') desc limit 1), c.slug) as name,
               count(a.id) as stories, coalesce(sum(a.view_count), 0) as views
        from public.categories c left join public.articles a on a.category_id = c.id and a.status = 'published' and a.deleted_at is null
        group by c.id, c.slug order by 4 desc, 3 desc limit 15) x), '[]'::jsonb),
    'by_author', coalesce((select jsonb_agg(row_to_json(x)) from (
        select coalesce(nullif(p.full_name, ''), p.email) as name, count(a.id) as stories, coalesce(sum(a.view_count), 0) as views
        from public.articles a join public.profiles p on p.id = a.author_id
        where a.status = 'published' and a.deleted_at is null group by p.id, p.full_name, p.email order by 3 desc, 2 desc limit 15) x), '[]'::jsonb),
    'subs_daily', coalesce((select jsonb_agg(jsonb_build_object('day', g::date, 'n', (
        select count(*) from public.newsletter_subscribers s where s.created_at::date = g::date)) order by g)
        from generate_series(since::date, now()::date, '1 day') g), '[]'::jsonb)
  );
end $$;
revoke all on function public.analytics_summary(int) from public, anon;
grant execute on function public.analytics_summary(int) to authenticated;

-- ৫. পদভিত্তিক ডিফল্ট ক্ষমতা -----------------------------------------------------------------
create table if not exists public.role_defaults (
  role       text not null references public.roles(key) on delete cascade,
  permission text not null,
  primary key (role, permission)
);
alter table public.role_defaults enable row level security;
grant select on public.role_defaults to authenticated;
drop policy if exists role_defaults_read on public.role_defaults;
create policy role_defaults_read on public.role_defaults for select to authenticated using (public.is_staff());

insert into public.role_defaults (role, permission)
select r.role, p from (values
    ('managing_director', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_languages','manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions','manage_roles','assign_stories','view_analytics','add_corrections']),
    ('editor_in_chief', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_languages','manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions','assign_stories','view_analytics','add_corrections']),
    ('executive_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','manage_pages','manage_newsletter','manage_social','view_activity','manage_staff','assign_stories','view_analytics','add_corrections']),
    ('managing_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles','manage_media','manage_categories','manage_pages','view_activity','manage_staff','assign_stories','view_analytics','add_corrections']),
    ('deputy_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','manage_media','manage_categories','view_activity','assign_stories','view_analytics','add_corrections']),
    ('associate_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','manage_media','assign_stories','view_analytics','add_corrections']),
    ('editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','manage_media','assign_stories','add_corrections']),
    ('section_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','manage_media','assign_stories','view_analytics','add_corrections']),
    ('news_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','manage_media','assign_stories','view_analytics','add_corrections']),
    ('language_manager', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','manage_media','assign_stories','view_analytics','add_corrections']),
    ('sub_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles']),
    ('copy_editor', array['view_articles','edit_assigned_articles','review_articles','request_revision']),
    ('language_editor', array['view_articles','edit_assigned_articles','review_articles','request_revision']),
    ('translation_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','review_articles','request_revision','approve_articles']),
    ('media_manager', array['view_articles','manage_media']),
    ('photo_editor', array['view_articles','create_articles','edit_own_articles','edit_assigned_articles','manage_media']),
    ('social_media_manager', array['view_articles','manage_social','view_analytics']),
    ('newsletter_manager', array['view_articles','manage_newsletter','view_analytics']),
    ('seo_manager', array['view_articles','edit_assigned_articles','review_articles','request_revision','manage_pages','view_analytics']),
    ('website_content_manager', array['view_articles','manage_pages','manage_categories','manage_media','manage_social','view_analytics']),
    ('seo_editor', array['view_articles','edit_assigned_articles','review_articles','request_revision','view_analytics']),
    ('video_editor', array['create_articles','edit_own_articles','edit_assigned_articles']),
    ('proofreader', array['view_articles','edit_assigned_articles','review_articles','request_revision']),
    ('photographer', array['create_articles','edit_own_articles']),
    ('correspondent', array['create_articles','edit_own_articles']),
    ('reporter', array['create_articles','edit_own_articles']),
    ('translator', array['create_articles','edit_own_articles','edit_assigned_articles']),
    ('writer', array['create_articles','edit_own_articles']),
    ('contributor', array['create_articles','edit_own_articles'])
) as r(role, perms), unnest(r.perms) as p
where exists (select 1 from public.roles x where x.key = r.role)
on conflict do nothing;

-- একটি পদকে সুপারিশকৃত ডিফল্টে ফেরানো (RLS প্রযোজ্য: নিজের চেয়ে নিচের পদ, নিজের অনুমতির মধ্যে)
create or replace function public.reset_role_defaults(p_role text)
returns int language plpgsql as $$
declare n int;
begin
  if not exists (select 1 from public.role_defaults where role = p_role) then return -1; end if;
  delete from public.role_permissions where role = p_role;
  insert into public.role_permissions (role, permission) select role, permission from public.role_defaults where role = p_role;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.reset_role_defaults(text) to authenticated;

do $$
begin
if not exists (select 1 from public.app_migrations where name = '20261225000011_newsroom_tools') then
  -- সিস্টেম-পদগুলোর ডিফল্ট একবার নতুন সুশৃঙ্খল তালিকায় বসে (কাস্টম পদ ও ব্যক্তিগত বদল অক্ষত)
  delete from public.role_permissions where role in (select key from public.roles where is_system and key <> 'super_admin');
  insert into public.role_permissions (role, permission) select role, permission from public.role_defaults;
  insert into public.app_migrations (name) values ('20261225000011_newsroom_tools') on conflict do nothing;
end if; end $$;

-- ===== 20261226000012_owner_bootstrap.sql =====
-- =====================================================================
-- ধাপ ১২: মালিক অ্যাকাউন্ট চালু/মেরামত, অ্যাকাউন্ট মোছার গার্ড, প্রোফাইল ব্যাকফিল
-- নিরাপদে একাধিকবার চালানো যায়।
-- =====================================================================

-- ০) সার্ভার-পক্ষের (service_role) অনুমতি স্পষ্ট করে দেওয়া। নতুন Supabase প্রজেক্টে এটা আপনা-আপনি
--    নাও থাকতে পারে; তখন অ্যাকাউন্ট খোলার সময় "permission denied for table profiles" আসত।
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ১) শেষ সুপার অ্যাডমিন মোছার গার্ড: ড্যাশবোর্ডের ব্যবহারকারীদের জন্য আগের মতোই চালু।
--    Supabase ড্যাশবোর্ড/সার্ভার (auth.uid() ফাঁকা) থেকে মালিক নিজে অ্যাকাউন্ট মুছতে পারবেন।
create or replace function public.protect_last_super_admin_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.role = 'super_admin' and old.status = 'active' then
    if not exists (select 1 from public.profiles p
                   where p.role = 'super_admin' and p.status = 'active' and p.id <> old.id) then
      raise exception 'the last active super admin cannot be deleted';
    end if;
  end if;
  return old;
end $$;

-- ১ক) "আমার অনুমতি" তালিকায় সবগুলো (২৫টি) অনুমতি। আগে অ্যানালিটিক্স, কাজ বণ্টন ও সংশোধনী বাদ পড়ায়
--     সুপার অ্যাডমিনও সেসব পাতায় ঢুকতে পারত না।
create or replace function public.my_permissions()
returns setof text language sql stable security definer set search_path = public as $$
  select p from unnest(array['view_articles','create_articles','edit_own_articles','edit_assigned_articles',
    'review_articles','request_revision','approve_articles','publish_articles','unpublish_articles','delete_articles',
    'manage_media','manage_categories','delete_categories','manage_pages','manage_settings','manage_languages',
    'manage_newsletter','manage_social','view_activity','manage_staff','manage_permissions','manage_roles',
    'assign_stories','view_analytics','add_corrections']) as p
  where public.has_perm(p)
$$;

-- ২) এখনো কোনো সক্রিয় সুপার অ্যাডমিন আছে কি? (প্রথমবার সেটআপ পাতার জন্য)
create or replace function public.needs_owner_setup()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where role = 'super_admin')
$$;

-- ৩) মালিকের ইমেইলের অ্যাকাউন্ট থাকলে তার প্রোফাইল ঠিক করে সুপার অ্যাডমিন বানায়।
--    শুধু সার্ভার (service_role) চালাতে পারে।
create or replace function public.repair_owner(p_email text)
returns boolean language plpgsql security definer set search_path = public, auth as $$
declare
  owner_mail text;
  uid uuid;
begin
  select email into owner_mail from public.app_owner where id;
  if owner_mail is null or lower(p_email) <> lower(owner_mail) then return false; end if;
  select id into uid from auth.users where lower(email) = lower(owner_mail) limit 1;
  if uid is null then return false; end if;
  -- অন্য কেউ ইতিমধ্যে সুপার অ্যাডমিন হলে এখানে কিছু বদলানো হয় না
  if exists (select 1 from public.profiles where role = 'super_admin' and id <> uid) then return false; end if;
  insert into public.profiles (id, email, full_name, role, status)
  values (uid, owner_mail, split_part(owner_mail,'@',1), 'super_admin', 'active')
  on conflict (id) do update set role = 'super_admin', status = 'active', email = excluded.email;
  return true;
end $$;

revoke all on function public.repair_owner(text) from public, anon, authenticated;
grant execute on function public.repair_owner(text) to service_role;

-- ৪) যাদের অ্যাকাউন্ট আছে কিন্তু প্রোফাইল নেই (SQL চালানোর আগে খোলা), তাদের প্রোফাইল বানানো
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email,'@',1)), 'reader'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

select public.repair_owner((select email from public.app_owner where id));

insert into public.app_migrations (name) values ('20261226000012_owner_bootstrap') on conflict do nothing;
