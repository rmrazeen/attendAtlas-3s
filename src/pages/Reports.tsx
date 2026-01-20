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
import type { Profile, Attendance, Leave, Asset } from '@/types/database';

interface AttendanceWithProfile extends Attendance {
  profiles?: Profile | null;
}

interface LeaveWithProfile extends Leave {
  profiles?: Profile | null;
}

interface AssetWithProfile extends Asset {
  profiles?: Profile | null;
}

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

// Helper to format datetime to 12hr
const formatDateTime12hr = (dateString: string) => {
  return format(new Date(dateString), 'hh:mm a');
};

// Reverse geocode to get place name from lat/long
const getPlaceName = async (lat: number, lng: number): Promise<string> => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { 'User-Agent': 'AttendAtlas/1.0' } }
    );
    const data = await response.json();
    if (data.display_name) {
      // Return a shorter version
      const parts = data.display_name.split(',');
      return parts.slice(0, 3).join(',').trim();
    }
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  } catch {
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
};

const ReportsPage = () => {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [attendanceData, setAttendanceData] = useState<AttendanceWithProfile[]>([]);
  const [leavesData, setLeavesData] = useState<LeaveWithProfile[]>([]);
  const [assetsData, setAssetsData] = useState<AssetWithProfile[]>([]);
  const [locationNames, setLocationNames] = useState<Record<string, string>>({});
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

      // Fetch location names for attendance records with coordinates
      const locNames: Record<string, string> = {};
      for (const record of attendanceWithProfiles) {
        if (record.latitude && record.longitude) {
          const key = `${record.latitude},${record.longitude}`;
          if (!locNames[key]) {
            locNames[key] = await getPlaceName(record.latitude, record.longitude);
          }
        }
      }
      setLocationNames(locNames);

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

      // Fetch assets
      let assetsQuery = supabase
        .from('assets')
        .select('*')
        .order('name', { ascending: true });

      if (selectedEmployee !== 'all') {
        assetsQuery = assetsQuery.eq('assigned_to', selectedEmployee);
      }

      const { data: assets, error: assetsError } = await assetsQuery;
      if (assetsError) throw assetsError;

      // Fetch profiles for assets
      const assetsWithProfiles = await Promise.all(
        (assets || []).map(async (record) => {
          if (record.assigned_to) {
            const { data: profileData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', record.assigned_to)
              .single();
            return { ...record, profiles: profileData } as AssetWithProfile;
          }
          return { ...record, profiles: null } as AssetWithProfile;
        })
      );
      setAssetsData(assetsWithProfiles);
    } catch (error) {
      console.error('Error fetching report data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const getLocationName = (record: AttendanceWithProfile) => {
    // Check if this is a reconciled attendance (no location data but has reconciliation_note)
    if (record.reconciliation_note) {
      return 'Reconciled';
    }
    if (!record.latitude || !record.longitude) return '-';
    const key = `${record.latitude},${record.longitude}`;
    return locationNames[key] || `${record.latitude.toFixed(4)}, ${record.longitude.toFixed(4)}`;
  };

  const exportAttendanceToExcel = () => {
    const data = attendanceData.map(record => ({
      'Employee Name': record.profiles?.full_name || 'Unknown',
      'Email': record.profiles?.email || '',
      'Date': format(new Date(record.check_in), 'yyyy-MM-dd'),
      'Check In': formatDateTime12hr(record.check_in),
      'Check Out': record.check_out ? formatDateTime12hr(record.check_out) : 'Not checked out',
      'Status': record.status === 'late' ? 'Late' : 'Present',
      'Location': getLocationName(record),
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
      'Requested On': format(new Date(record.created_at), 'yyyy-MM-dd hh:mm a'),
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

  const exportAssetsToExcel = () => {
    const data = assetsData.map(record => ({
      'Asset Name': record.name,
      'Serial Number': record.serial_number,
      'Assigned To': record.profiles?.full_name || 'Unassigned',
      'Email': record.profiles?.email || '',
      'Created At': format(new Date(record.created_at), 'yyyy-MM-dd hh:mm a'),
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Assets Report');
    XLSX.writeFile(wb, `assets_report_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);

    toast({
      title: 'Export Complete',
      description: 'Assets report has been exported to Excel.',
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
      assetsCount: number;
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
        assetsCount: 0,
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
          assetsCount: 0,
        };

        const start = new Date(record.start_date);
        const end = new Date(record.end_date);
        const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        existing.leaveDays += days;

        summaryMap.set(key, existing);
      }
    });

    assetsData.forEach(record => {
      if (record.assigned_to) {
        const key = record.assigned_to;
        const existing = summaryMap.get(key);
        if (existing) {
          existing.assetsCount += 1;
        }
      }
    });

    const data = Array.from(summaryMap.values()).map(item => ({
      'Employee Name': item.name,
      'Email': item.email,
      'Total Attendance Days': item.totalDays,
      'On Time Days': item.presentDays,
      'Late Days': item.lateDays,
      'Leave Days (Approved)': item.leaveDays,
      'Assets Assigned': item.assetsCount,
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
        <p className="text-muted-foreground">Generate and export attendance, leave, and asset reports</p>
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
        <Button onClick={exportAssetsToExcel} disabled={isLoading || assetsData.length === 0}>
          <Download className="h-4 w-4 mr-2" />
          Export Assets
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
          <TabsTrigger value="assets">Assets ({assetsData.length})</TabsTrigger>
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
                      <TableHead>Location</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceData.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell className="font-medium">
                          {record.profiles?.full_name || 'Unknown'}
                        </TableCell>
                        <TableCell>{format(new Date(record.check_in), 'yyyy-MM-dd')}</TableCell>
                        <TableCell>{formatDateTime12hr(record.check_in)}</TableCell>
                        <TableCell>
                          {record.check_out 
                            ? formatDateTime12hr(record.check_out)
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
                        <TableCell className="max-w-xs truncate">
                          {getLocationName(record)}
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

        <TabsContent value="assets">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                Asset Records
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                  ))}
                </div>
              ) : assetsData.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Asset Name</TableHead>
                      <TableHead>Serial Number</TableHead>
                      <TableHead>Assigned To</TableHead>
                      <TableHead>Created At</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assetsData.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell className="font-medium">{record.name}</TableCell>
                        <TableCell>{record.serial_number}</TableCell>
                        <TableCell>
                          {record.profiles?.full_name || (
                            <span className="text-muted-foreground">Unassigned</span>
                          )}
                        </TableCell>
                        <TableCell>{format(new Date(record.created_at), 'yyyy-MM-dd hh:mm a')}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  No asset records found for the selected criteria.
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
