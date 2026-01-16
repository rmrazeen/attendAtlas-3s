import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import type { Attendance, AttendanceStatus } from '@/types/database';

interface GeolocationPosition {
  latitude: number;
  longitude: number;
}

export function useAttendance() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [todayAttendance, setTodayAttendance] = useState<Attendance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);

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
  }, [fetchTodayAttendance]);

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

  const determineStatus = (): AttendanceStatus => {
    if (!profile?.shift_start) return 'present';

    const now = new Date();
    const [hours, minutes] = profile.shift_start.split(':').map(Number);
    const shiftStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);

    return now > shiftStart ? 'late' : 'present';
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
          ? 'You have been marked as late for today.'
          : 'You have successfully checked in.',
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
    isLoading,
    isChecking,
    isCheckedIn,
    isCheckedOut,
    checkIn,
    checkOut,
    refresh: fetchTodayAttendance,
  };
}