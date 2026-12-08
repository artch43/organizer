-- Organizer, version 13: removing the WhatsApp number from settings turns the pending WhatsApp
-- reminders into e-mail reminders, so none is left aiming at a number the person no longer wants.
-- (008 already stops a WhatsApp reminder from being created with any other number; this is the
-- other direction: the number changes or goes away after the reminder exists.)
-- All or nothing: if any step fails, none of this version is applied.
begin;

create or replace function public.reminders_follow_whatsapp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Pending WhatsApp reminders whose number is no longer the one in the settings (removed,
  -- changed, or the settings were deleted) go by e-mail instead. Sent ones stay as they were.
  update public.reminders
     set channel = 'email', phone = null
   where user_id = new.user_id and sent_at is null and channel = 'whatsapp'
     and phone is distinct from (case when new.deleted_at is null then new.data ->> 'whatsapp' end);
  return null;
end $$;
revoke all on function public.reminders_follow_whatsapp() from public, anon, authenticated;

drop trigger if exists records_whatsapp_follow on public.records;
create trigger records_whatsapp_follow after insert or update on public.records
  for each row when (new.kind = 'settings' and new.id = 'main')
  execute function public.reminders_follow_whatsapp();

commit;
