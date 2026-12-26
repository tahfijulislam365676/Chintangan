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
