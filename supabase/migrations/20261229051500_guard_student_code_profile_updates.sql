drop trigger if exists profiles_prevent_student_id_self_change on public.profiles;
create trigger profiles_prevent_student_id_self_change
before update of student_id, student_code on public.profiles
for each row execute function private.prevent_student_id_self_change();