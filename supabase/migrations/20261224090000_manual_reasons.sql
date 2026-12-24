alter table public.customer_tracking_events
 add column manual_reason text check (manual_reason is null or
 (status='undelivered' and source='manual' and manual_reason in ('No response','Phone switched off','Phone unreachable','Wrong number','Invalid phone number','Customer unavailable','Customer out of town','Customer refused','Customer cancelled order','Customer requested hold','Rescheduled','Location changed','Wrong address','Incomplete address','Location not found','Outside service area','Office closed','Restricted access','No authorized recipient','Cash not ready','COD amount disputed','Payment failed','Customer requested inspection','Customer requested pickup','Parcel damaged','Incorrect item','Vehicle breakdown','Weather delay','Road closed','Delivery time exceeded','Other'))),
 add column manual_remarks text check (manual_remarks is null);
alter table public.shipments add column manual_reason text;

-- Move staff notes out of customer-readable rows before insert.
create table public.manual_tracking_notes (
 event_id bigint primary key references public.customer_tracking_events(id) on delete cascade deferrable initially deferred,
 remarks text not null check (length(remarks) between 1 and 500)
);
alter table public.manual_tracking_notes enable row level security;
revoke all on public.manual_tracking_notes from anon, authenticated;
grant select on public.manual_tracking_notes to authenticated;
create policy staff_read_tracking_notes on public.manual_tracking_notes for select to authenticated
 using (exists (select 1 from public.customer_tracking_events e join public.profiles p on p.organization_id=e.organization_id
 where e.id=event_id and p.id=(select auth.uid()) and p.status='active'
 and p.role in ('super_admin','operations_admin','warehouse_staff','dispatcher')));

create function private.store_tracking_remark() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.manual_reason='Other' and nullif(trim(new.manual_remarks),'') is null then
  raise exception 'Remarks required for Other';
 end if;
 if new.manual_remarks is not null then
  if new.manual_reason is null then raise exception 'Select a reason'; end if;
  insert into public.manual_tracking_notes(event_id,remarks) values(new.id,new.manual_remarks);
  new.manual_remarks:=null;
 end if;
 return new;
end $$;
create trigger store_tracking_remark before insert on public.customer_tracking_events
 for each row execute function private.store_tracking_remark();

create function private.project_manual_reason() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.manual_reason:=null;
 if new.customer_tracking_status='undelivered' then
  select case when status='undelivered' then manual_reason end into new.manual_reason
  from public.customer_tracking_events where shipment_id=new.id and organization_id=new.organization_id
  order by created_at desc,id desc limit 1;
 end if;
 return new;
end $$;
create trigger project_manual_reason before insert or update of customer_tracking_status,manual_reason on public.shipments
 for each row execute function private.project_manual_reason();
notify pgrst,'reload schema';
