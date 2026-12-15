ALTER TABLE public.visit_photos
  ADD COLUMN kind text NOT NULL DEFAULT 'after' CHECK (kind IN ('before', 'after')),
  ADD COLUMN slot smallint CHECK (slot BETWEEN 1 AND 4);
CREATE UNIQUE INDEX visit_photos_slot_key ON public.visit_photos (visit_id, kind, slot) WHERE slot IS NOT NULL;
ALTER TABLE public.visits ADD COLUMN notes text NOT NULL DEFAULT '';
ALTER TABLE public.visits ADD CONSTRAINT visits_notes_length CHECK (char_length(notes) <= 2000);
ALTER TABLE public.visit_photos ADD COLUMN note text NOT NULL DEFAULT '';
ALTER TABLE public.visit_photos ADD CONSTRAINT visit_photos_note_length CHECK (char_length(note) <= 500);

REVOKE UPDATE ON public.visit_photos FROM authenticated;
GRANT UPDATE (note) ON public.visit_photos TO authenticated;

CREATE POLICY "Staff edit photo notes" ON public.visit_photos FOR UPDATE TO authenticated
  USING (public.is_staff(auth.uid()) AND public.can_view_visit(auth.uid(), visit_id))
  WITH CHECK (public.is_staff(auth.uid()) AND public.can_view_visit(auth.uid(), visit_id));
ALTER TABLE public.visit_photos DROP CONSTRAINT IF EXISTS visit_photos_kind_check;
ALTER TABLE public.visit_photos ADD CONSTRAINT visit_photos_kind_check CHECK (kind IN ('before', 'after', 'report'));
