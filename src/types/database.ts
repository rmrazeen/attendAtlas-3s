export type AppRole = 'admin' | 'employee';
export type AttendanceStatus = 'present' | 'late';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';
export type ReconciliationStatus = 'pending' | 'approved' | 'rejected';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  shift_start: string;
  shift_end: string;
  shift_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
}

export interface Shift {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  late_threshold_minutes: number;
  early_leave_threshold_minutes: number;
  transition_window_minutes: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmployeeShift {
  id: string;
  employee_id: string;
  shift_id: string;
  priority: number;
  created_at: string;
}

export interface FeaturePermission {
  id: string;
  feature_key: string;
  feature_name: string;
  is_visible_to_employees: boolean;
  created_at: string;
  updated_at: string;
}

export interface OfficeLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  is_active: boolean;
  created_at: string;
}

export interface AppSetting {
  id: string;
  key: string;
  value: boolean | string | number | object;
  created_at: string;
  updated_at: string;
}

export interface Attendance {
  id: string;
  user_id: string;
  check_in: string;
  check_out: string | null;
  latitude: number | null;
  longitude: number | null;
  status: AttendanceStatus;
  reconciliation_note: string | null;
  is_archived: boolean;
  created_at: string;
}

export interface Asset {
  id: string;
  name: string;
  serial_number: string;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface Leave {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
  status: LeaveStatus;
  created_at: string;
  updated_at: string;
}

export interface ReconciliationRequest {
  id: string;
  user_id: string;
  attendance_id: string | null;
  request_date: string;
  request_type: string;
  reason: string;
  status: ReconciliationStatus;
  admin_note: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  created_at: string;
  updated_at: string;
}