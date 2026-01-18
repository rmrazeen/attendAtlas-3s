import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { FileSpreadsheet, Download, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import type { Profile, Attendance, Leave } from '@/types/database';

interface AttendanceWithProfile extends Attendance {
  profiles?: Profile | null;
}

interface LeaveWithProfile extends Leave {
  profiles?: Profile | null;
}

const ReportsPage = () => {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [attendanceData, setAttendanceData] = useState<AttendanceWithProfile[]>([]);
  const [leavesData, setLeavesData] = useState<LeaveWithProfile[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Filter state
  const [selectedEmployee, setSelectedEmployee] = useState<string>('all');
  const [startDate, setStartDate] = useState(format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchReportData();
  }, [selectedEmployee, startDate, endDate]);

  const fetchEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('full_name', { ascending: true });

      if (error) throw error;
      setEmployees((data as Profile[]) || []);
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const fetchReportData = async () => {
    setIsLoading(true);
    try {
      // Fetch attendance
      let attendanceQuery = supabase
        .from('attendance')
        .select('*')
        .gte('check_in', `${startDate}T00:00:00`)
        .lte('check_in', `${endDate}T23:59:59`)
        .order('check_in', { ascending: false });

      if (selectedEmployee !== 'all') {
        attendanceQuery = attendanceQuery.eq('user_id', selectedEmployee);
      }

      const { data: attendance, error: attendanceError } = await attendanceQuery;
      if (attendanceError) throw attendanceError;

      // Fetch profiles for attendance
      const attendanceWithProfiles = await Promise.all(
        (attendance || []).map(async (record) => {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', record.user_id)
            .single();
          return { ...record, profiles: profileData } as AttendanceWithProfile;
        })
      );
      setAttendanceData(attendanceWithProfiles);

      // Fetch leaves
      let leavesQuery = supabase
        .from('leaves')
        .select('*')
        .gte('start_date', startDate)
        .lte('end_date', endDate)
        .order('start_date', { ascending: false });

      if (selectedEmployee !== 'all') {
        leavesQuery = leavesQuery.eq('user_id', selectedEmployee);
      }

      const { data: leaves, error: leavesError } = await leavesQuery;
      if (leavesError) throw leavesError;

      // Fetch profiles for leaves
      const leavesWithProfiles = await Promise.all(
        (leaves || []).map(async (record) => {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', record.user_id)
            .single();
          return { ...record, profiles: profileData } as LeaveWithProfile;
        })
      );
      setLeavesData(leavesWithProfiles);
    } catch (error) {
      console.error('Error fetching report data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const exportAttendanceToExcel = () => {
    const data = attendanceData.map(record => ({
      'Employee Name': record.profiles?.full_name || 'Unknown',
      'Email': record.profiles?.email || '',
      'Date': format(new Date(record.check_in), 'yyyy-MM-dd'),
      'Check In': format(new Date(record.check_in), 'HH:mm:ss'),
      'Check Out': record.check_out ? format(new Date(record.check_out), 'HH:mm:ss') : 'Not checked out',
      'Status': record.status === 'late' ? 'Late' : 'Present',
      'Latitude': record.latitude || '',
      'Longitude': record.longitude || '',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance Report');
    XLSX.writeFile(wb, `attendance_report_${startDate}_to_${endDate}.xlsx`);

    toast({
      title: 'Export Complete',
      description: 'Attendance report has been exported to Excel.',
    });
  };

  const exportLeavesToExcel = () => {
    const data = leavesData.map(record => ({
      'Employee Name': record.profiles?.full_name || 'Unknown',
      'Email': record.profiles?.email || '',
      'Start Date': record.start_date,
      'End Date': record.end_date,
      'Reason': record.reason || '',
      'Status': record.status.charAt(0).toUpperCase() + record.status.slice(1),
      'Requested On': format(new Date(record.created_at), 'yyyy-MM-dd HH:mm'),
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leaves Report');
    XLSX.writeFile(wb, `leaves_report_${startDate}_to_${endDate}.xlsx`);

    toast({
      title: 'Export Complete',
      description: 'Leaves report has been exported to Excel.',
    });
  };

  const exportSummaryToExcel = () => {
    // Calculate summary per employee
    const summaryMap = new Map<string, {
      name: string;
      email: string;
      totalDays: number;
      presentDays: number;
      lateDays: number;
      leaveDays: number;
    }>();

    attendanceData.forEach(record => {
      const key = record.user_id;
      const existing = summaryMap.get(key) || {
        name: record.profiles?.full_name || 'Unknown',
        email: record.profiles?.email || '',
        totalDays: 0,
        presentDays: 0,
        lateDays: 0,
        leaveDays: 0,
      };

      existing.totalDays += 1;
      if (record.status === 'late') {
        existing.lateDays += 1;
      } else {
        existing.presentDays += 1;
      }

      summaryMap.set(key, existing);
    });

    leavesData.forEach(record => {
      if (record.status === 'approved') {
        const key = record.user_id;
        const existing = summaryMap.get(key) || {
          name: record.profiles?.full_name || 'Unknown',
          email: record.profiles?.email || '',
          totalDays: 0,
          presentDays: 0,
          lateDays: 0,
          leaveDays: 0,
        };

        const start = new Date(record.start_date);
        const end = new Date(record.end_date);
        const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        existing.leaveDays += days;

        summaryMap.set(key, existing);
      }
    });

    const data = Array.from(summaryMap.values()).map(item => ({
      'Employee Name': item.name,
      'Email': item.email,
      'Total Attendance Days': item.totalDays,
      'On Time Days': item.presentDays,
      'Late Days': item.lateDays,
      'Leave Days (Approved)': item.leaveDays,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summary Report');
    XLSX.writeFile(wb, `summary_report_${startDate}_to_${endDate}.xlsx`);

    toast({
      title: 'Export Complete',
      description: 'Summary report has been exported to Excel.',
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Reports</h1>
        <p className="text-muted-foreground">Generate and export attendance reports</p>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" />
            Report Filters
          </CardTitle>
          <CardDescription>Select date range and employee</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="employee">Employee</Label>
              <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                <SelectTrigger>
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Employees</SelectItem>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.full_name || emp.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="start-date">Start Date</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end-date">End Date</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Export Actions */}
      <div className="flex flex-wrap gap-4">
        <Button onClick={exportAttendanceToExcel} disabled={isLoading || attendanceData.length === 0}>
          <Download className="h-4 w-4 mr-2" />
          Export Attendance
        </Button>
        <Button onClick={exportLeavesToExcel} disabled={isLoading || leavesData.length === 0}>
          <Download className="h-4 w-4 mr-2" />
          Export Leaves
        </Button>
        <Button onClick={exportSummaryToExcel} disabled={isLoading}>
          <Download className="h-4 w-4 mr-2" />
          Export Summary
        </Button>
      </div>

      {/* Data Tables */}
      <Tabs defaultValue="attendance">
        <TabsList>
          <TabsTrigger value="attendance">Attendance ({attendanceData.length})</TabsTrigger>
          <TabsTrigger value="leaves">Leaves ({leavesData.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="attendance">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                Attendance Records
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                  ))}
                </div>
              ) : attendanceData.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Check In</TableHead>
                      <TableHead>Check Out</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceData.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell className="font-medium">
                          {record.profiles?.full_name || 'Unknown'}
                        </TableCell>
                        <TableCell>{format(new Date(record.check_in), 'yyyy-MM-dd')}</TableCell>
                        <TableCell>{format(new Date(record.check_in), 'HH:mm')}</TableCell>
                        <TableCell>
                          {record.check_out 
                            ? format(new Date(record.check_out), 'HH:mm')
                            : <span className="text-muted-foreground">-</span>
                          }
                        </TableCell>
                        <TableCell>
                          <span className={`inline-flex px-2 py-1 rounded-full text-xs ${
                            record.status === 'late'
                              ? 'bg-warning/10 text-warning'
                              : 'bg-success/10 text-success'
                          }`}>
                            {record.status === 'late' ? 'Late' : 'Present'}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  No attendance records found for the selected criteria.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                Leave Records
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                  ))}
                </div>
              ) : leavesData.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Start Date</TableHead>
                      <TableHead>End Date</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leavesData.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell className="font-medium">
                          {record.profiles?.full_name || 'Unknown'}
                        </TableCell>
                        <TableCell>{record.start_date}</TableCell>
                        <TableCell>{record.end_date}</TableCell>
                        <TableCell className="max-w-xs truncate">
                          {record.reason || '-'}
                        </TableCell>
                        <TableCell>
                          <span className={`inline-flex px-2 py-1 rounded-full text-xs ${
                            record.status === 'approved'
                              ? 'bg-success/10 text-success'
                              : record.status === 'rejected'
                              ? 'bg-destructive/10 text-destructive'
                              : 'bg-warning/10 text-warning'
                          }`}>
                            {record.status.charAt(0).toUpperCase() + record.status.slice(1)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  No leave records found for the selected criteria.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportsPage;