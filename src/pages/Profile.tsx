import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { User, Mail, Clock } from 'lucide-react';
import type { Shift, EmployeeShift } from '@/types/database';

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

interface EmployeeShiftWithDetails extends EmployeeShift {
  shifts: Shift;
}

const ProfilePage = () => {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [assignedShifts, setAssignedShifts] = useState<EmployeeShiftWithDetails[]>([]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      fetchAssignedShifts();
    }
  }, [profile]);

  const fetchAssignedShifts = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('employee_shifts')
      .select('*, shifts(*)')
      .eq('employee_id', user.id)
      .order('priority', { ascending: true });
    
    if (data) {
      setAssignedShifts(data as EmployeeShiftWithDetails[]);
    }
  };

  const handleUpdateProfile = async () => {
    if (!user) return;

    setIsSubmitting(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
        })
        .eq('id', user.id);

      if (error) throw error;

      await refreshProfile();

      toast({
        title: 'Profile Updated',
        description: 'Your profile has been updated successfully.',
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update profile.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">My Profile</h1>
        <p className="text-muted-foreground">View and update your profile information</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Personal Information
            </CardTitle>
            <CardDescription>Update your personal details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full-name">Full Name</Label>
              <Input
                id="full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">{profile?.email}</span>
              </div>
            </div>
            <Button onClick={handleUpdateProfile} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Assigned Shifts
            </CardTitle>
            <CardDescription>Your assigned shift schedules</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {assignedShifts.length > 0 ? (
              <div className="space-y-4">
                {assignedShifts.map((es, index) => (
                  <div key={es.id} className="border rounded-lg p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={index === 0 ? "default" : "secondary"}>
                        Priority {es.priority}
                      </Badge>
                      <span className="font-medium">{es.shifts.name}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <Label className="text-xs text-muted-foreground">Start Time</Label>
                        <p className="text-foreground">{formatTime24to12(es.shifts.start_time)}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">End Time</Label>
                        <p className="text-foreground">{formatTime24to12(es.shifts.end_time)}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Late Threshold</Label>
                        <p className="text-muted-foreground">{es.shifts.late_threshold_minutes} min</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Transition Window</Label>
                        <p className="text-muted-foreground">{es.shifts.transition_window_minutes} min</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground py-4">
                No shifts assigned. Please contact your administrator.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ProfilePage;