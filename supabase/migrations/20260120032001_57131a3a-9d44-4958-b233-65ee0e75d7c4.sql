-- Add transition window to shifts table
ALTER TABLE public.shifts ADD COLUMN transition_window_minutes INTEGER NOT NULL DEFAULT 30;

-- Create employee_shifts junction table for multi-shift assignment
CREATE TABLE public.employee_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES public.shifts(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(employee_id, shift_id)
);

-- Enable RLS
ALTER TABLE public.employee_shifts ENABLE ROW LEVEL SECURITY;

-- Admin can manage all employee shifts
CREATE POLICY "Admins can manage all employee shifts"
ON public.employee_shifts
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid()
    AND user_roles.role = 'admin'
  )
);

-- Employees can view their own shift assignments
CREATE POLICY "Employees can view their own shift assignments"
ON public.employee_shifts
FOR SELECT
USING (employee_id = auth.uid());

-- Create index for faster lookups
CREATE INDEX idx_employee_shifts_employee_id ON public.employee_shifts(employee_id);
CREATE INDEX idx_employee_shifts_shift_id ON public.employee_shifts(shift_id);