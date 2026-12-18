CREATE TABLE public.machine_absence_reasons (
 machine_id integer PRIMARY KEY REFERENCES public.machines(id) ON DELETE CASCADE,
 reason text NOT NULL CHECK (reason IN ('permanent_removal','replacement','out_of_scope')),
 note text NOT NULL DEFAULT '',
 effective_date date NOT NULL DEFAULT CURRENT_DATE,
 cleared_on date,
 updated_by uuid,
 updated_by_name text NOT NULL DEFAULT '',
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.machine_absence_reasons TO authenticated;
GRANT ALL ON public.machine_absence_reasons TO service_role;
ALTER TABLE public.machine_absence_reasons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read reasons for visible machines" ON public.machine_absence_reasons FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.machines m WHERE m.id = machine_id));
CREATE POLICY "Managers add reasons" ON public.machine_absence_reasons FOR INSERT TO authenticated WITH CHECK ((select public.can_manage((select auth.uid()))) AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id = machine_id AND public.can_access_location((select auth.uid()),m.location_id)));
CREATE POLICY "Managers edit reasons" ON public.machine_absence_reasons FOR UPDATE TO authenticated USING ((select public.can_manage((select auth.uid()))) AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id = machine_id AND public.can_access_location((select auth.uid()),m.location_id))) WITH CHECK ((select public.can_manage((select auth.uid()))) AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id = machine_id AND public.can_access_location((select auth.uid()),m.location_id)));
CREATE POLICY "Managers remove reasons" ON public.machine_absence_reasons FOR DELETE TO authenticated USING ((select public.can_manage((select auth.uid()))) AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id = machine_id AND public.can_access_location((select auth.uid()),m.location_id)));
CREATE FUNCTION public.stamp_machine_absence_reason() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 NEW.updated_by := auth.uid();
 SELECT coalesce(nullif(full_name,''),username,'') INTO NEW.updated_by_name FROM public.profiles WHERE id = auth.uid();
 NEW.updated_by_name := coalesce(NEW.updated_by_name,'');
 NEW.updated_at := now();
 IF NEW.reason = 'permanent_removal' THEN NEW.cleared_on := NULL;
 ELSE SELECT min(visit_date) INTO NEW.cleared_on FROM public.visits WHERE machine_id = NEW.machine_id AND category = 'cleaning' AND visit_date >= NEW.effective_date; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stamp_machine_absence_reason BEFORE INSERT OR UPDATE ON public.machine_absence_reasons FOR EACH ROW EXECUTE FUNCTION public.stamp_machine_absence_reason();
CREATE FUNCTION public.clear_temporary_machine_reason() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.category = 'cleaning' THEN
 UPDATE public.machine_absence_reasons SET cleared_on = NEW.visit_date WHERE machine_id = NEW.machine_id AND reason <> 'permanent_removal' AND effective_date <= NEW.visit_date AND (cleared_on IS NULL OR cleared_on > NEW.visit_date);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER clear_temporary_machine_reason AFTER INSERT OR UPDATE OF visit_date,machine_id,category ON public.visits FOR EACH ROW EXECUTE FUNCTION public.clear_temporary_machine_reason();
REVOKE ALL ON FUNCTION public.stamp_machine_absence_reason() FROM public,anon,authenticated;
REVOKE ALL ON FUNCTION public.clear_temporary_machine_reason() FROM public,anon,authenticated;
CREATE INDEX visits_machine_category_date_idx ON public.visits(machine_id,category,visit_date);