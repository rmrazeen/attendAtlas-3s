-- Add is_archived column to attendance table for archive feature
ALTER TABLE public.attendance 
ADD COLUMN is_archived BOOLEAN NOT NULL DEFAULT false;

-- Create index for faster archive queries
CREATE INDEX idx_attendance_is_archived ON public.attendance(is_archived);

-- Update RLS policies to allow admins to update attendance records
DROP POLICY IF EXISTS "Admins can update any attendance" ON public.attendance;
CREATE POLICY "Admins can update any attendance"
ON public.attendance
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- Ensure admins can also view archived records
DROP POLICY IF EXISTS "Admins can view all attendance" ON public.attendance;
CREATE POLICY "Admins can view all attendance"
ON public.attendance
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);