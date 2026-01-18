-- Create shifts table
CREATE TABLE public.shifts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  late_threshold_minutes INTEGER NOT NULL DEFAULT 15,
  early_leave_threshold_minutes INTEGER NOT NULL DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add shift_id column to profiles
ALTER TABLE public.profiles ADD COLUMN shift_id UUID REFERENCES public.shifts(id);

-- Create feature_permissions table for controlling feature visibility
CREATE TABLE public.feature_permissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  feature_key TEXT NOT NULL UNIQUE,
  feature_name TEXT NOT NULL,
  is_visible_to_employees BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Insert default feature permissions
INSERT INTO public.feature_permissions (feature_key, feature_name, is_visible_to_employees) VALUES
  ('attendance', 'Attendance', true),
  ('assets', 'My Assets', true),
  ('leaves', 'Leave Requests', true),
  ('reconciliation', 'Reconciliation', true),
  ('profile', 'My Profile', true);

-- Enable RLS on new tables
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_permissions ENABLE ROW LEVEL SECURITY;

-- RLS for shifts - Admin can CRUD, employees can read
CREATE POLICY "Admins can manage shifts" ON public.shifts
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Employees can view shifts" ON public.shifts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid())
  );

-- RLS for feature_permissions - Admin can update, all can read
CREATE POLICY "Admins can manage feature_permissions" ON public.feature_permissions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Users can view feature_permissions" ON public.feature_permissions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid())
  );

-- Create default admin user (this just inserts an admin record if one exists)
-- We'll handle the auth.users creation via the app

-- Create a function to create the default admin
CREATE OR REPLACE FUNCTION public.ensure_default_admin()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- This function is a placeholder - actual admin creation happens via signUp
  NULL;
END;
$$;