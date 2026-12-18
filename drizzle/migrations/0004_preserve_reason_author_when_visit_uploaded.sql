CREATE OR REPLACE FUNCTION public.stamp_machine_absence_reason() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'UPDATE' AND NEW.reason = OLD.reason AND NEW.note = OLD.note AND NEW.effective_date = OLD.effective_date THEN
 NEW.updated_by := OLD.updated_by; NEW.updated_by_name := OLD.updated_by_name; NEW.updated_at := OLD.updated_at;
 ELSE
 NEW.updated_by := auth.uid();
 SELECT coalesce(nullif(full_name,''),username,'') INTO NEW.updated_by_name FROM public.profiles WHERE id = auth.uid();
 NEW.updated_by_name := coalesce(NEW.updated_by_name,''); NEW.updated_at := now();
 END IF;
 IF NEW.reason = 'permanent_removal' THEN NEW.cleared_on := NULL;
 ELSE SELECT min(visit_date) INTO NEW.cleared_on FROM public.visits WHERE machine_id = NEW.machine_id AND category = 'cleaning' AND visit_date >= NEW.effective_date; END IF;
 RETURN NEW;
END $$;