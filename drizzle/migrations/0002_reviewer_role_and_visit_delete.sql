alter type public.app_role add value if not exists 'reviewer';

create or replace function public.is_reviewer(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role::text = 'reviewer' and p.status = 'Active'
  )
$$;
revoke execute on function public.is_reviewer(uuid) from public, anon;
grant execute on function public.is_reviewer(uuid) to authenticated, service_role;

create or replace function public.can_access_location(_user_id uuid, _location_id integer)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(_user_id, 'operations_manager')
    or (
      (public.is_staff(_user_id) or public.is_reviewer(_user_id))
      and (
        not exists (select 1 from public.user_locations ul where ul.user_id = _user_id)
        or exists (select 1 from public.user_locations ul where ul.user_id = _user_id and ul.location_id = _location_id)
      )
    )
$$;

drop policy "Staff and own bank read clients" on public.clients;
create policy "Staff, reviewers and own bank read clients" on public.clients for select to authenticated
  using (public.is_staff(auth.uid()) or public.is_reviewer(auth.uid()) or id = public.user_client_id(auth.uid()));

drop policy "Role holders read locations" on public.locations;
create policy "Role holders read locations" on public.locations for select to authenticated
  using (public.is_staff(auth.uid()) or public.is_reviewer(auth.uid()) or public.has_role(auth.uid(), 'bank'));

drop policy "Managers delete visits" on public.visits;
create policy "Staff delete visits" on public.visits for delete to authenticated
  using (public.is_staff(auth.uid()) and public.can_access_location(auth.uid(), location_id));

drop policy "Managers delete photos" on public.visit_photos;
create policy "Staff delete photos" on public.visit_photos for delete to authenticated
  using (public.is_staff(auth.uid()) and public.can_view_visit(auth.uid(), visit_id));

drop policy "Managers delete visit photo files" on storage.objects;
create policy "Staff delete visit photo files" on storage.objects for delete to authenticated
  using (bucket_id = 'visit-photos' and public.is_staff(auth.uid()) and public.can_view_photo_path(auth.uid(), name));

create or replace function public.verify_visit(_visit_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_staff(auth.uid()) or public.is_reviewer(auth.uid())) then
    raise exception 'Your account cannot verify visits.';
  end if;
  update public.visits v set verified_at = now()
    where v.id = _visit_id and v.status = 'Completed' and public.can_access_location(auth.uid(), v.location_id);
  if not found then
    raise exception 'This visit is not waiting for verification.';
  end if;
end $$;
revoke execute on function public.verify_visit(bigint) from public, anon;
grant execute on function public.verify_visit(bigint) to authenticated, service_role;