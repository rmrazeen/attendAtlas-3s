import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import type { Attendance, AttendanceStatus, Shift, EmployeeShift } from '@/types/database';

interface GeolocationPosition {
  latitude: number;
  longitude: number;
}

interface EmployeeShiftWithDetails extends EmployeeShift {
  shifts: Shift;
}

export function useAttendance() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [todayAttendance, setTodayAttendance] = useState<Attendance | null>(null);
  const [userShifts, setUserShifts] = useState<EmployeeShiftWithDetails[]>([]);
  const [applicableShift, setApplicableShift] = useState<Shift | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);

  const fetchUserShifts = useCallback(async () => {
    if (!user) {
      setUserShifts([]);
      setApplicableShift(null);
      return;
    }

    try {
      // Fetch all shifts assigned to the employee
      const { data, error } = await supabase
        .from('employee_shifts')
        .select('*, shifts(*)')
        .eq('employee_id', user.id)
        .order('priority', { ascending: true });

      if (error) throw error;

      const shiftsWithDetails = (data || []) as EmployeeShiftWithDetails[];
      setUserShifts(shiftsWithDetails);

      // Determine the applicable shift based on current time
      const applicable = determineApplicableShift(shiftsWithDetails);
      setApplicableShift(applicable);
    } catch (error) {
      console.error('Error fetching shifts:', error);
      setUserShifts([]);
      setApplicableShift(null);
    }
  }, [user]);

  const fetchTodayAttendance = useCallback(async () => {
    if (!user) return;

    try {
      const today = new Date();
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('user_id', user.id)
        .gte('check_in', startOfDay.toISOString())
        .lt('check_in', endOfDay.toISOString())
        .order('check_in', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      setTodayAttendance(data as Attendance | null);
    } catch (error) {
      console.error('Error fetching attendance:', error);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchTodayAttendance();
    fetchUserShifts();
  }, [fetchTodayAttendance, fetchUserShifts]);

  const getCurrentPosition = (): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        (error) => {
          reject(error);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  };

  /**
   * Determines which shift applies based on current time and transition windows.
   * 
   * Logic:
   * 1. For each shift, calculate a "valid window" starting from 
   *    (shift_start - transition_window) to determine when check-ins should count for that shift
   * 2. Find the shift whose window best matches the current time
   * 3. If current time is before any shift's window, use the first priority shift
   */
  const determineApplicableShift = (shifts: EmployeeShiftWithDetails[]): Shift | null => {
    if (shifts.length === 0) return null;
    if (shifts.length === 1) return shifts[0].shifts;

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // Sort by priority
    const sortedShifts = [...shifts].sort((a, b) => a.priority - b.priority);

    // Convert each shift's times to minutes from midnight
    const shiftsWithMinutes = sortedShifts.map((es) => {
      const [startHours, startMinutes] = es.shifts.start_time.split(':').map(Number);
      const startTotalMinutes = startHours * 60 + startMinutes;
      const transitionWindow = es.shifts.transition_window_minutes || 30;
      const windowStart = startTotalMinutes - transitionWindow;
      
      return {
        ...es,
        startMinutes: startTotalMinutes,
        windowStart: windowStart < 0 ? windowStart + 1440 : windowStart, // Handle midnight wrap
      };
    });

    // Find the shift whose window the current time falls into
    // Starting from highest priority and checking if we're in their window
    for (let i = 0; i < shiftsWithMinutes.length; i++) {
      const current = shiftsWithMinutes[i];
      const next = shiftsWithMinutes[i + 1];

      // Calculate the end of this shift's window (start of next shift's window, or end of day)
      let windowEnd: number;
      if (next) {
        windowEnd = next.windowStart;
      } else {
        // Last shift - window extends until the first shift's window of next day
        windowEnd = shiftsWithMinutes[0].windowStart + 1440;
      }

      // Check if current time falls within this shift's window
      // Handle midnight wrap for shifts that span midnight
      if (current.windowStart <= currentMinutes && currentMinutes < windowEnd) {
        return current.shifts;
      }
      
      // Handle case where window wraps around midnight
      if (current.windowStart > windowEnd) {
        if (currentMinutes >= current.windowStart || currentMinutes < windowEnd) {
          return current.shifts;
        }
      }
    }

    // Default to the first priority shift if no window matches
    return sortedShifts[0].shifts;
  };

  const determineStatus = (): AttendanceStatus => {
    // If no shift assigned, default to present
    if (!applicableShift) return 'present';

    const now = new Date();
    const [hours, minutes] = applicableShift.start_time.split(':').map(Number);
    const shiftStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
    
    // Add late threshold grace period
    const lateThresholdMs = (applicableShift.late_threshold_minutes || 0) * 60 * 1000;
    const lateTime = new Date(shiftStart.getTime() + lateThresholdMs);

    // If current time is after shift start + threshold, mark as late
    return now > lateTime ? 'late' : 'present';
  };

  const checkIn = async () => {
    if (!user) return;

    setIsChecking(true);
    try {
      const position = await getCurrentPosition();
      const status = determineStatus();

      const { data, error } = await supabase
        .from('attendance')
        .insert({
          user_id: user.id,
          latitude: position.latitude,
          longitude: position.longitude,
          status,
        })
        .select()
        .single();

      if (error) throw error;

      setTodayAttendance(data as Attendance);
      toast({
        title: status === 'late' ? 'Checked In (Late)' : 'Checked In',
        description: status === 'late'
          ? `You have been marked as late for ${applicableShift?.name || 'your shift'}.`
          : `You have successfully checked in for ${applicableShift?.name || 'your shift'}.`,
        variant: status === 'late' ? 'destructive' : 'default',
      });
    } catch (error) {
      console.error('Check-in error:', error);
      toast({
        title: 'Check-in Failed',
        description: error instanceof Error ? error.message : 'Failed to check in. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsChecking(false);
    }
  };

  const checkOut = async () => {
    if (!user || !todayAttendance) return;

    setIsChecking(true);
    try {
      const { data, error } = await supabase
        .from('attendance')
        .update({ check_out: new Date().toISOString() })
        .eq('id', todayAttendance.id)
        .select()
        .single();

      if (error) throw error;

      setTodayAttendance(data as Attendance);
      toast({
        title: 'Checked Out',
        description: 'You have successfully checked out for today.',
      });
    } catch (error) {
      console.error('Check-out error:', error);
      toast({
        title: 'Check-out Failed',
        description: 'Failed to check out. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsChecking(false);
    }
  };

  const isCheckedIn = !!todayAttendance && !todayAttendance.check_out;
  const isCheckedOut = !!todayAttendance?.check_out;

  return {
    todayAttendance,
    userShifts,
    applicableShift,
    // Keep backward compatibility
    userShift: applicableShift,
    isLoading,
    isChecking,
    isCheckedIn,
    isCheckedOut,
    checkIn,
    checkOut,
    refresh: fetchTodayAttendance,
  };
}