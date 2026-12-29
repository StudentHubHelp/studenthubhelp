-- Restrict student profile details and private avatar access to active student accounts only.
drop policy if exists student_profile_details_select_own on public.student_profile_details;
create policy student_profile_details_select_own
on public.student_profile_details for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(coalesce(p.role,'')) = 'student'
      and lower(coalesce(p.status,'active')) = 'active'
  )
);

drop policy if exists student_profile_details_insert_own on public.student_profile_details;
create policy student_profile_details_insert_own
on public.student_profile_details for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(coalesce(p.role,'')) = 'student'
      and lower(coalesce(p.status,'active')) = 'active'
  )
);

drop policy if exists student_profile_details_update_own on public.student_profile_details;
create policy student_profile_details_update_own
on public.student_profile_details for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(coalesce(p.role,'')) = 'student'
      and lower(coalesce(p.status,'active')) = 'active'
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(coalesce(p.role,'')) = 'student'
      and lower(coalesce(p.status,'active')) = 'active'
  )
);

drop policy if exists student_avatars_read_own on storage.objects;
create policy student_avatars_read_own on storage.objects for select to authenticated
using (
  bucket_id = 'student-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and lower(coalesce(p.role,''))='student' and lower(coalesce(p.status,'active'))='active')
);
drop policy if exists student_avatars_upload_own on storage.objects;
create policy student_avatars_upload_own on storage.objects for insert to authenticated
with check (
  bucket_id = 'student-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and lower(coalesce(p.role,''))='student' and lower(coalesce(p.status,'active'))='active')
);
drop policy if exists student_avatars_update_own on storage.objects;
create policy student_avatars_update_own on storage.objects for update to authenticated
using (
  bucket_id = 'student-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and lower(coalesce(p.role,''))='student' and lower(coalesce(p.status,'active'))='active')
)
with check (
  bucket_id = 'student-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and lower(coalesce(p.role,''))='student' and lower(coalesce(p.status,'active'))='active')
);
drop policy if exists student_avatars_delete_own on storage.objects;
create policy student_avatars_delete_own on storage.objects for delete to authenticated
using (
  bucket_id = 'student-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and lower(coalesce(p.role,''))='student' and lower(coalesce(p.status,'active'))='active')
);
