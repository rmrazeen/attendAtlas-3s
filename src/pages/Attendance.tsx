import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { Search } from 'lucide-react';
import type { Attendance, Profile } from '@/types/database';

interface AttendanceWithProfile extends Attendance {
  profiles?: Profile;
}

const AttendancePage = () => {
  const { user, isAdmin } = useAuth();
  const [attendance, setAttendance] = useState<AttendanceWithProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    const fetchAttendance = async () => {
      if (!user) return;

      try {
        let query = supabase
          .from('attendance')
          .select('*')
          .order('check_in', { ascending: false })
          .limit(100);

        if (!isAdmin) {
          query = query.eq('user_id', user.id);
        }

        const { data, error } = await query;
        if (error) throw error;

        // Fetch profiles for each attendance record
        const attendanceWithProfiles = await Promise.all(
          (data || []).map(async (record) => {
            const { data: profileData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', record.user_id)
              .single();
            return { ...record, profiles: profileData } as AttendanceWithProfile;
          })
        );

        setAttendance(attendanceWithProfiles);
      } catch (error) {
        console.error('Error fetching attendance:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchAttendance();
  }, [user, isAdmin]);

  const filteredAttendance = attendance.filter((record) => {
    const matchesSearch = isAdmin
      ? (record.profiles?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
         record.profiles?.email?.toLowerCase().includes(searchTerm.toLowerCase()))
      : true;
    
    const matchesStatus = statusFilter === 'all' || record.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const formatTime = (timeString: string | null) => {
    if (!timeString) return '--:--';
    return format(new Date(timeString), 'hh:mm a');
  };

  const formatDate = (timeString: string) => {
    return format(new Date(timeString), 'MMM dd, yyyy');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Attendance History</h1>
        <p className="text-muted-foreground">
          {isAdmin ? 'View all employee attendance records' : 'View your attendance records'}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Records</CardTitle>
          <CardDescription>
            {isAdmin && (
              <div className="flex gap-4 mt-4">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name or email..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Filter status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="present">Present</SelectItem>
                    <SelectItem value="late">Late</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : filteredAttendance.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  {isAdmin && <TableHead>Employee</TableHead>}
                  <TableHead>Date</TableHead>
                  <TableHead>Check In</TableHead>
                  <TableHead>Check Out</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAttendance.map((record) => (
                  <TableRow key={record.id}>
                    {isAdmin && (
                      <TableCell>
                        <div>
                          <p className="font-medium">{record.profiles?.full_name || 'Unknown'}</p>
                          <p className="text-sm text-muted-foreground">{record.profiles?.email}</p>
                        </div>
                      </TableCell>
                    )}
                    <TableCell>{formatDate(record.check_in)}</TableCell>
                    <TableCell>{formatTime(record.check_in)}</TableCell>
                    <TableCell>{formatTime(record.check_out)}</TableCell>
                    <TableCell>
                      {record.status === 'late' ? (
                        <Badge variant="destructive">Late</Badge>
                      ) : (
                        <Badge className="bg-success text-success-foreground">Present</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No attendance records found
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AttendancePage;