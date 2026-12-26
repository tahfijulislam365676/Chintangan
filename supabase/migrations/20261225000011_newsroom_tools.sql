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
