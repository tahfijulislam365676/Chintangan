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
