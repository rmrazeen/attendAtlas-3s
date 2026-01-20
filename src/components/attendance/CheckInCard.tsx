import { useState, useEffect } from 'react';
import { Clock, MapPin, LogIn, LogOut } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAttendance } from '@/hooks/useAttendance';
import { format } from 'date-fns';

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

// Reverse geocoding function
const getPlaceName = async (lat: number, lng: number): Promise<string> => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`,
      { headers: { 'User-Agent': 'AttendAtlas/1.0' } }
    );
    const data = await response.json();
    if (data.display_name) {
      const parts = data.display_name.split(',').slice(0, 3);
      return parts.join(', ');
    }
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  } catch {
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
};

export function CheckInCard() {
  const { 
    todayAttendance, 
    userShift,
    isLoading, 
    isChecking, 
    isCheckedIn, 
    isCheckedOut, 
    checkIn, 
    checkOut 
  } = useAttendance();

  const [locationName, setLocationName] = useState<string | null>(null);

  useEffect(() => {
    const fetchLocationName = async () => {
      if (todayAttendance?.latitude && todayAttendance?.longitude) {
        const name = await getPlaceName(todayAttendance.latitude, todayAttendance.longitude);
        setLocationName(name);
      }
    };
    fetchLocationName();
  }, [todayAttendance?.latitude, todayAttendance?.longitude]);

  const formatTime = (timeString: string) => {
    return format(new Date(timeString), 'hh:mm a');
  };

  const getStatusBadge = () => {
    if (!todayAttendance) return null;
    
    if (todayAttendance.status === 'late') {
      return <Badge variant="destructive">Late</Badge>;
    }
    return <Badge className="bg-success text-success-foreground">Present</Badge>;
  };

  if (isLoading) {
    return (
      <Card className="w-full">
        <CardContent className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Today's Attendance
            </CardTitle>
            <CardDescription>
              {userShift ? (
                <span>Shift: {userShift.name} ({formatTime24to12(userShift.start_time)} - {formatTime24to12(userShift.end_time)})</span>
              ) : (
                <span className="text-muted-foreground">No shift assigned</span>
              )}
            </CardDescription>
          </div>
          {getStatusBadge()}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Check In/Out Button */}
        <div className="flex justify-center">
          {isCheckedOut ? (
            <div className="text-center">
              <div className="w-32 h-32 rounded-full bg-muted flex items-center justify-center mb-4 mx-auto">
                <LogOut className="h-12 w-12 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">You've completed your day!</p>
            </div>
          ) : isCheckedIn ? (
            <Button
              size="lg"
              variant="destructive"
              className="w-32 h-32 rounded-full text-lg font-semibold flex flex-col gap-2"
              onClick={checkOut}
              disabled={isChecking}
            >
              <LogOut className="h-8 w-8" />
              {isChecking ? 'Processing...' : 'Check Out'}
            </Button>
          ) : (
            <Button
              size="lg"
              className="w-32 h-32 rounded-full text-lg font-semibold flex flex-col gap-2 bg-primary hover:bg-primary/90"
              onClick={checkIn}
              disabled={isChecking}
            >
              <LogIn className="h-8 w-8" />
              {isChecking ? 'Processing...' : 'Check In'}
            </Button>
          )}
        </div>

        {/* Attendance Details */}
        {todayAttendance && (
          <div className="grid grid-cols-2 gap-4 pt-4 border-t">
            <div className="text-center">
              <p className="text-sm text-muted-foreground">Check In</p>
              <p className="font-semibold">{formatTime(todayAttendance.check_in)}</p>
            </div>
            <div className="text-center">
              <p className="text-sm text-muted-foreground">Check Out</p>
              <p className="font-semibold">
                {todayAttendance.check_out ? formatTime(todayAttendance.check_out) : '--:--'}
              </p>
            </div>
          </div>
        )}

        {/* Location Info */}
        {todayAttendance?.latitude && todayAttendance?.longitude && (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" />
            <span>
              Location: {locationName || 'Loading...'}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}