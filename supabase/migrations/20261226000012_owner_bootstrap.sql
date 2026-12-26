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
