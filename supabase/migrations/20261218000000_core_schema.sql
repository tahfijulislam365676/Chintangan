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
