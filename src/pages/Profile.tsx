import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { User, Mail, Clock } from 'lucide-react';
import type { Shift } from '@/types/database';

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

const ProfilePage = () => {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [shift, setShift] = useState<Shift | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      fetchShift();
    }
  }, [profile]);

  const fetchShift = async () => {
    if (profile?.shift_id) {
      const { data } = await supabase
        .from('shifts')
        .select('*')
        .eq('id', profile.shift_id)
        .single();
      
      if (data) {
        setShift(data as Shift);
      }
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
              Shift Information
            </CardTitle>
            <CardDescription>Your assigned shift details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {shift ? (
              <>
                <div className="space-y-2">
                  <Label>Shift Name</Label>
                  <p className="text-foreground font-medium">{shift.name}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Start Time</Label>
                    <p className="text-foreground">{formatTime24to12(shift.start_time)}</p>
                  </div>
                  <div className="space-y-2">
                    <Label>End Time</Label>
                    <p className="text-foreground">{formatTime24to12(shift.end_time)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Late Threshold</Label>
                    <p className="text-muted-foreground">{shift.late_threshold_minutes} minutes</p>
                  </div>
                  <div className="space-y-2">
                    <Label>Early Leave Threshold</Label>
                    <p className="text-muted-foreground">{shift.early_leave_threshold_minutes} minutes</p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground py-4">
                No shift assigned. Please contact your administrator.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ProfilePage;