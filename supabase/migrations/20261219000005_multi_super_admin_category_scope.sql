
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
