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
