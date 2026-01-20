import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Search, Pencil, Archive, ArchiveRestore, MapPin } from 'lucide-react';
import type { Attendance, Profile } from '@/types/database';

interface AttendanceWithProfile extends Attendance {
  profiles?: Profile;
}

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

const AttendancePage = () => {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [attendance, setAttendance] = useState<AttendanceWithProfile[]>([]);
  const [archivedAttendance, setArchivedAttendance] = useState<AttendanceWithProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState('active');
  const [locationNames, setLocationNames] = useState<Record<string, string>>({});

  // Edit dialog state
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceWithProfile | null>(null);
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editCheckOut, setEditCheckOut] = useState('');
  const [editStatus, setEditStatus] = useState<string>('present');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchAttendance = async () => {
    if (!user) return;

    try {
      // Fetch active attendance
      let activeQuery = supabase
        .from('attendance')
        .select('*')
        .eq('is_archived', false)
        .order('check_in', { ascending: false })
        .limit(100);

      if (!isAdmin) {
        activeQuery = activeQuery.eq('user_id', user.id);
      }

      const { data: activeData, error: activeError } = await activeQuery;
      if (activeError) throw activeError;

      // Fetch archived attendance (admin only)
      let archivedData: any[] = [];
      if (isAdmin) {
        const { data, error: archivedError } = await supabase
          .from('attendance')
          .select('*')
          .eq('is_archived', true)
          .order('check_in', { ascending: false })
          .limit(100);

        if (archivedError) throw archivedError;
        archivedData = data || [];
      }

      // Fetch profiles for each attendance record
      const fetchWithProfiles = async (records: any[]) => {
        return Promise.all(
          (records || []).map(async (record) => {
            const { data: profileData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', record.user_id)
              .single();
            return { ...record, profiles: profileData } as AttendanceWithProfile;
          })
        );
      };

      const activeWithProfiles = await fetchWithProfiles(activeData || []);
      const archivedWithProfiles = await fetchWithProfiles(archivedData);

      setAttendance(activeWithProfiles);
      setArchivedAttendance(archivedWithProfiles);

      // Fetch location names for attendance records with coordinates
      const allRecords = [...activeWithProfiles, ...archivedWithProfiles];
      const locNames: Record<string, string> = {};
      for (const record of allRecords) {
        if (record.latitude && record.longitude) {
          const key = `${record.latitude},${record.longitude}`;
          if (!locNames[key]) {
            locNames[key] = await getPlaceName(record.latitude, record.longitude);
          }
        }
      }
      setLocationNames(locNames);
    } catch (error) {
      console.error('Error fetching attendance:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, [user, isAdmin]);

  const filterRecords = (records: AttendanceWithProfile[]) => {
    return records.filter((record) => {
      const matchesSearch = isAdmin
        ? (record.profiles?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           record.profiles?.email?.toLowerCase().includes(searchTerm.toLowerCase()))
        : true;
      
      const matchesStatus = statusFilter === 'all' || record.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return '--:--';
    return format(new Date(timeString), 'hh:mm a');
  };

  const formatDate = (timeString: string) => {
    return format(new Date(timeString), 'MMM dd, yyyy');
  };

  const formatDateTimeForInput = (dateString: string | null) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return format(date, "yyyy-MM-dd'T'HH:mm");
  };

  const handleEditClick = (record: AttendanceWithProfile) => {
    setEditingRecord(record);
    setEditCheckIn(formatDateTimeForInput(record.check_in));
    setEditCheckOut(formatDateTimeForInput(record.check_out));
    setEditStatus(record.status);
    setIsEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;

    setIsSubmitting(true);
    try {
      const { error } = await supabase
        .from('attendance')
        .update({
          check_in: new Date(editCheckIn).toISOString(),
          check_out: editCheckOut ? new Date(editCheckOut).toISOString() : null,
          status: editStatus as 'present' | 'late',
        })
        .eq('id', editingRecord.id);

      if (error) throw error;

      toast({
        title: 'Attendance Updated',
        description: 'The attendance record has been updated.',
      });

      setIsEditDialogOpen(false);
      fetchAttendance();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update attendance.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchive = async (recordId: string, archive: boolean) => {
    try {
      const { error } = await supabase
        .from('attendance')
        .update({ is_archived: archive })
        .eq('id', recordId);

      if (error) throw error;

      toast({
        title: archive ? 'Archived' : 'Restored',
        description: `Attendance record has been ${archive ? 'archived' : 'restored'}.`,
      });

      fetchAttendance();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update record.',
        variant: 'destructive',
      });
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

  const renderTable = (records: AttendanceWithProfile[], isArchived = false) => (
    <Table>
      <TableHeader>
        <TableRow>
          {isAdmin && <TableHead>Employee</TableHead>}
          <TableHead>Date</TableHead>
          <TableHead>Check In</TableHead>
          <TableHead>Check Out</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Location</TableHead>
          {isAdmin && <TableHead className="text-right">Actions</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record) => (
          <TableRow key={record.id} className={isArchived ? 'opacity-60' : ''}>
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
            <TableCell>
              <div className="flex items-center gap-1 text-sm">
                <MapPin className="h-3 w-3 text-muted-foreground" />
                <span className="max-w-[200px] truncate" title={getLocationName(record)}>
                  {getLocationName(record)}
                </span>
              </div>
            </TableCell>
            {isAdmin && (
              <TableCell className="text-right">
                <div className="flex justify-end gap-2">
                  {!isArchived && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditClick(record)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleArchive(record.id, !isArchived)}
                  >
                    {isArchived ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const filteredActive = filterRecords(attendance);
  const filteredArchived = filterRecords(archivedAttendance);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Attendance History</h1>
        <p className="text-muted-foreground">
          {isAdmin ? 'View and manage all employee attendance records' : 'View your attendance records'}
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
          ) : isAdmin ? (
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="mb-4">
                <TabsTrigger value="active">
                  Active ({filteredActive.length})
                </TabsTrigger>
                <TabsTrigger value="archived">
                  Archived ({filteredArchived.length})
                </TabsTrigger>
              </TabsList>
              <TabsContent value="active">
                {filteredActive.length > 0 ? (
                  renderTable(filteredActive)
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No active attendance records found
                  </p>
                )}
              </TabsContent>
              <TabsContent value="archived">
                {filteredArchived.length > 0 ? (
                  renderTable(filteredArchived, true)
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No archived records found
                  </p>
                )}
              </TabsContent>
            </Tabs>
          ) : filteredActive.length > 0 ? (
            renderTable(filteredActive)
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No attendance records found
            </p>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Attendance Record</DialogTitle>
            <DialogDescription>
              Update the check-in/out times and status for {editingRecord?.profiles?.full_name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="check-in">Check In</Label>
              <Input
                id="check-in"
                type="datetime-local"
                value={editCheckIn}
                onChange={(e) => setEditCheckIn(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="check-out">Check Out</Label>
              <Input
                id="check-out"
                type="datetime-local"
                value={editCheckOut}
                onChange={(e) => setEditCheckOut(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="present">Present</SelectItem>
                  <SelectItem value="late">Late</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AttendancePage;
