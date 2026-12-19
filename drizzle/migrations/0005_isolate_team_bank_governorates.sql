CREATE TABLE public.user_bank_locations (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 client_id integer NOT NULL REFERENCES public.clients(id),
 location_id integer NOT NULL REFERENCES public.locations(id),
 PRIMARY KEY(user_id, client_id, location_id)
);
CREATE INDEX user_bank_locations_client_idx ON public.user_bank_locations(client_id);
CREATE INDEX user_bank_locations_location_idx ON public.user_bank_locations(location_id);
GRANT SELECT ON public.user_bank_locations TO authenticated;
GRANT ALL ON public.user_bank_locations TO service_role;
ALTER TABLE public.user_bank_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own assignments or operations manager" ON public.user_bank_locations FOR SELECT TO authenticated
 USING(user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()), 'operations_manager')));

CREATE FUNCTION public.set_user_bank_locations(_user_id uuid, _assignments jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'operations_manager') THEN RAISE EXCEPTION 'Only the Operations Manager can assign banks.'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account not found.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role IN ('admin','team_leader')) THEN
  RAISE EXCEPTION 'Bank and governorate assignments are for Admins and Team Leaders.';
 END IF;
 IF jsonb_typeof(_assignments) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Assignments must be a list.'; END IF;
 IF public.has_role(_user_id,'admin') AND (
 (SELECT count(DISTINCT x.client_id) FROM jsonb_to_recordset(_assignments) x(client_id int,location_id int))>2 OR
 (SELECT count(DISTINCT x.location_id) FROM jsonb_to_recordset(_assignments) x(client_id int,location_id int))>2
 ) THEN RAISE EXCEPTION 'An Admin may have at most two banks and two governorates.'; END IF;
 DELETE FROM public.user_bank_locations WHERE user_id=_user_id;
 INSERT INTO public.user_bank_locations(user_id,client_id,location_id)
 SELECT DISTINCT _user_id,x.client_id,x.location_id FROM jsonb_to_recordset(_assignments) x(client_id int,location_id int);
END $$;
REVOKE EXECUTE ON FUNCTION public.set_user_bank_locations(uuid,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.set_user_bank_locations(uuid,jsonb) TO authenticated;

CREATE FUNCTION public.validate_scoped_admin_role() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
 IF NEW.role='admin' AND ((SELECT count(DISTINCT client_id) FROM public.user_bank_locations WHERE user_id=NEW.user_id)>2 OR
 (SELECT count(DISTINCT location_id) FROM public.user_bank_locations WHERE user_id=NEW.user_id)>2) THEN
 RAISE EXCEPTION 'Remove extra assignments before changing this account to Admin.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_scoped_admin_role BEFORE INSERT OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.validate_scoped_admin_role();

CREATE FUNCTION public.can_access_bank_location(_user_id uuid,_client_id integer,_location_id integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_staff(_user_id) AND (public.has_role(_user_id,'operations_manager') OR EXISTS(
 SELECT 1 FROM public.user_bank_locations WHERE user_id=_user_id AND client_id=_client_id AND location_id=_location_id))
 OR (public.is_reviewer(_user_id) AND public.can_access_location(_user_id,_location_id))
$$;
CREATE OR REPLACE FUNCTION public.can_access_location(_user_id uuid,_location_id integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (public.is_staff(_user_id) AND (public.has_role(_user_id,'operations_manager') OR EXISTS(
 SELECT 1 FROM public.user_bank_locations WHERE user_id=_user_id AND location_id=_location_id)))
 OR (public.is_reviewer(_user_id) AND (NOT EXISTS(SELECT 1 FROM public.user_locations WHERE user_id=_user_id)
 OR EXISTS(SELECT 1 FROM public.user_locations WHERE user_id=_user_id AND location_id=_location_id)))
$$;
CREATE FUNCTION public.can_access_bank(_user_id uuid,_client_id integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (public.is_staff(_user_id) AND (public.has_role(_user_id,'operations_manager') OR EXISTS(
 SELECT 1 FROM public.user_bank_locations WHERE user_id=_user_id AND client_id=_client_id))) OR public.is_reviewer(_user_id)
 OR _client_id=public.user_client_id(_user_id)
$$;
REVOKE EXECUTE ON FUNCTION public.can_access_bank_location(uuid,int,int), public.can_access_bank(uuid,int) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.can_access_bank_location(uuid,int,int), public.can_access_bank(uuid,int) TO authenticated,service_role;

ALTER POLICY "Read machines in scope" ON public.machines USING(public.can_access_bank_location((select auth.uid()),client_id,location_id) OR client_id=(select public.user_client_id((select auth.uid()))));
ALTER POLICY "Managers add machines" ON public.machines WITH CHECK((select public.can_manage((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id));
ALTER POLICY "Managers edit machines" ON public.machines USING((select public.can_manage((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id)) WITH CHECK((select public.can_manage((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id));
ALTER POLICY "Managers delete machines" ON public.machines USING((select public.can_manage((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id));
ALTER POLICY "Read visits in scope" ON public.visits USING(public.can_access_bank_location((select auth.uid()),client_id,location_id) OR client_id=(select public.user_client_id((select auth.uid()))));
ALTER POLICY "Staff add visits" ON public.visits WITH CHECK((select public.is_staff((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id));
ALTER POLICY "Staff update visits" ON public.visits USING((select public.is_staff((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id)) WITH CHECK((select public.is_staff((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id));
ALTER POLICY "Staff delete visits" ON public.visits USING((select public.is_staff((select auth.uid()))) AND public.can_access_bank_location((select auth.uid()),client_id,location_id));
ALTER POLICY "Staff, reviewers and own bank read clients" ON public.clients USING(public.can_access_bank((select auth.uid()),id));

ALTER POLICY "Managers edit clients" ON public.clients USING((select public.can_manage((select auth.uid()))) AND public.can_access_bank((select auth.uid()),id)) WITH CHECK((select public.can_manage((select auth.uid()))) AND public.can_access_bank((select auth.uid()),id));
ALTER POLICY "Managers delete clients" ON public.clients USING((select public.can_manage((select auth.uid()))) AND public.can_access_bank((select auth.uid()),id));
ALTER POLICY "Role holders read locations" ON public.locations USING(public.can_access_location((select auth.uid()),id) OR EXISTS(SELECT 1 FROM public.machines m WHERE m.location_id=locations.id));

ALTER POLICY "Managers edit locations" ON public.locations USING((select public.can_manage((select auth.uid()))) AND public.can_access_location((select auth.uid()),id)) WITH CHECK((select public.can_manage((select auth.uid()))) AND public.can_access_location((select auth.uid()),id));
ALTER POLICY "Managers delete locations" ON public.locations USING((select public.can_manage((select auth.uid()))) AND public.can_access_location((select auth.uid()),id));

CREATE OR REPLACE FUNCTION public.can_view_visit(_user_id uuid,_visit_id bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.visits v WHERE v.id=_visit_id AND
 (public.can_access_bank_location(_user_id,v.client_id,v.location_id) OR v.client_id=public.user_client_id(_user_id)))
$$;
CREATE OR REPLACE FUNCTION public.verify_visit(_visit_id bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT (public.is_staff(auth.uid()) OR public.is_reviewer(auth.uid())) THEN RAISE EXCEPTION 'Your account cannot verify visits.'; END IF;
 UPDATE public.visits v SET verified_at=now() WHERE v.id=_visit_id AND v.status='Completed'
 AND public.can_access_bank_location(auth.uid(),v.client_id,v.location_id);
 IF NOT FOUND THEN RAISE EXCEPTION 'This visit is not waiting for verification.'; END IF;
END $$;
