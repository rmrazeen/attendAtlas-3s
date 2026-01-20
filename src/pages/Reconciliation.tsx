import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, FileQuestion, Check, X } from 'lucide-react';
import { format } from 'date-fns';
import type { Profile } from '@/types/database';

interface ReconciliationRequest {
  id: string;
  user_id: string;
  attendance_id: string | null;
  request_date: string;
  request_type: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  created_at: string;
  updated_at: string;
  profiles?: Profile;
}

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

const ReconciliationPage = () => {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [requests, setRequests] = useState<ReconciliationRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [requestDate, setRequestDate] = useState('');
  const [requestType, setRequestType] = useState('');
  const [reason, setReason] = useState('');
  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');

  const fetchRequests = async () => {
    if (!user) return;

    try {
      let query = supabase
        .from('reconciliation_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (!isAdmin) {
        query = query.eq('user_id', user.id);
      }

      const { data, error } = await query;
      if (error) throw error;

      const requestsWithProfiles = await Promise.all(
        (data || []).map(async (request) => {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', request.user_id)
            .single();
          return { ...request, profiles: profileData } as ReconciliationRequest;
        })
      );

      setRequests(requestsWithProfiles);
    } catch (error) {
      console.error('Error fetching reconciliation requests:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [user, isAdmin]);

  const needsCheckIn = requestType === 'missed_check_in' || requestType === 'missed_both';
  const needsCheckOut = requestType === 'missed_check_out' || requestType === 'missed_both';

  const handleSubmitRequest = async () => {
    if (!requestDate || !requestType || !reason.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    if (needsCheckIn && !checkInTime) {
      toast({
        title: 'Validation Error',
        description: 'Please enter the check-in time.',
        variant: 'destructive',
      });
      return;
    }

    if (needsCheckOut && !checkOutTime) {
      toast({
        title: 'Validation Error',
        description: 'Please enter the check-out time.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('reconciliation_requests').insert({
        user_id: user?.id,
        request_date: requestDate,
        request_type: requestType,
        reason: reason.trim(),
        check_in_time: needsCheckIn ? checkInTime : null,
        check_out_time: needsCheckOut ? checkOutTime : null,
      });

      if (error) throw error;

      toast({
        title: 'Request Submitted',
        description: 'Your reconciliation request has been submitted for review.',
      });

      setRequestDate('');
      setRequestType('');
      setReason('');
      setCheckInTime('');
      setCheckOutTime('');
      setIsDialogOpen(false);
      fetchRequests();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to submit request.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (request: ReconciliationRequest, status: 'approved' | 'rejected') => {
    try {
      // Update the reconciliation request status
      const { error: updateError } = await supabase
        .from('reconciliation_requests')
        .update({ status })
        .eq('id', request.id);

      if (updateError) throw updateError;

      // If approved, create an attendance record
      if (status === 'approved') {
        const requestDate = request.request_date;
        
        // Determine check-in and check-out times based on request type
        let checkInDateTime: string | null = null;
        let checkOutDateTime: string | null = null;

        if (request.request_type === 'missed_check_in' || request.request_type === 'missed_both') {
          if (request.check_in_time) {
            checkInDateTime = `${requestDate}T${request.check_in_time}`;
          }
        }

        if (request.request_type === 'missed_check_out' || request.request_type === 'missed_both') {
          if (request.check_out_time) {
            checkOutDateTime = `${requestDate}T${request.check_out_time}`;
          }
        }

        // For missed_check_out, we need to find and update the existing attendance record
        if (request.request_type === 'missed_check_out' && checkOutDateTime) {
          // Find existing attendance record for that day
          const { data: existingAttendance } = await supabase
            .from('attendance')
            .select('*')
            .eq('user_id', request.user_id)
            .gte('check_in', `${requestDate}T00:00:00`)
            .lte('check_in', `${requestDate}T23:59:59`)
            .order('check_in', { ascending: false })
            .limit(1);

          if (existingAttendance && existingAttendance.length > 0) {
            // Update existing record with check-out time
            const { error: checkOutError } = await supabase
              .from('attendance')
              .update({ 
                check_out: checkOutDateTime,
                reconciliation_note: `Reconciled: ${request.reason}`
              })
              .eq('id', existingAttendance[0].id);

            if (checkOutError) throw checkOutError;
          }
        } else if (checkInDateTime) {
          // Create new attendance record for missed_check_in or missed_both
          const { error: attendanceError } = await supabase
            .from('attendance')
            .insert({
              user_id: request.user_id,
              check_in: checkInDateTime,
              check_out: checkOutDateTime,
              status: 'present', // Reconciled attendance is marked as present
              latitude: null, // No location for reconciled attendance
              longitude: null,
              reconciliation_note: `Reconciled: ${request.reason}`,
            });

          if (attendanceError) throw attendanceError;

          // Update the reconciliation request with the attendance_id
          // Note: We'd need to get the newly created attendance ID, but for simplicity we'll skip this
        }
      }

      toast({
        title: `Request ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        description: status === 'approved' 
          ? 'The reconciliation request has been approved and attendance record updated.'
          : 'The reconciliation request has been rejected.',
      });

      fetchRequests();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update request status.',
        variant: 'destructive',
      });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-success text-success-foreground">Approved</Badge>;
      case 'rejected':
        return <Badge variant="destructive">Rejected</Badge>;
      default:
        return <Badge variant="secondary">Pending</Badge>;
    }
  };

  const getRequestTypeLabel = (type: string) => {
    switch (type) {
      case 'missed_check_in':
        return 'Missed Check In';
      case 'missed_check_out':
        return 'Missed Check Out';
      case 'missed_both':
        return 'Missed Both';
      default:
        return type;
    }
  };

  const formatTimeDisplay = (request: ReconciliationRequest) => {
    const parts: string[] = [];
    if (request.check_in_time) {
      parts.push(`In: ${formatTime24to12(request.check_in_time)}`);
    }
    if (request.check_out_time) {
      parts.push(`Out: ${formatTime24to12(request.check_out_time)}`);
    }
    return parts.length > 0 ? parts.join(', ') : '-';
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const processedRequests = requests.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reconciliation</h1>
          <p className="text-muted-foreground">
            {isAdmin ? 'Review missed punch requests' : 'Submit missed punch corrections'}
          </p>
        </div>

        {!isAdmin && (
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Submit Request
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Missed Punch Request</DialogTitle>
                <DialogDescription>
                  Submit a request for a missed check-in or check-out.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="request-date">Date</Label>
                  <Input
                    id="request-date"
                    type="date"
                    value={requestDate}
                    onChange={(e) => setRequestDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="request-type">Request Type</Label>
                  <Select value={requestType || "none"} onValueChange={(v) => {
                    setRequestType(v === "none" ? "" : v);
                    // Reset times when type changes
                    setCheckInTime('');
                    setCheckOutTime('');
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Select type</SelectItem>
                      <SelectItem value="missed_check_in">Missed Check In</SelectItem>
                      <SelectItem value="missed_check_out">Missed Check Out</SelectItem>
                      <SelectItem value="missed_both">Missed Both (Check In & Out)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {needsCheckIn && (
                  <div className="space-y-2">
                    <Label htmlFor="check-in-time">Check In Time</Label>
                    <Input
                      id="check-in-time"
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                    />
                  </div>
                )}

                {needsCheckOut && (
                  <div className="space-y-2">
                    <Label htmlFor="check-out-time">Check Out Time</Label>
                    <Input
                      id="check-out-time"
                      type="time"
                      value={checkOutTime}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="reason">Reason</Label>
                  <Textarea
                    id="reason"
                    placeholder="Explain why you missed the punch..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSubmitRequest} disabled={isSubmitting}>
                  {isSubmitting ? 'Submitting...' : 'Submit'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {isAdmin ? (
        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList>
            <TabsTrigger value="pending">
              Pending ({pendingRequests.length})
            </TabsTrigger>
            <TabsTrigger value="processed">Processed</TabsTrigger>
          </TabsList>

          <TabsContent value="pending">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileQuestion className="h-5 w-5 text-primary" />
                  Pending Requests
                </CardTitle>
                <CardDescription>Review and approve missed punch corrections</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                    ))}
                  </div>
                ) : pendingRequests.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingRequests.map((request) => (
                        <TableRow key={request.id}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{request.profiles?.full_name || 'Unknown'}</p>
                              <p className="text-sm text-muted-foreground">{request.profiles?.email}</p>
                            </div>
                          </TableCell>
                          <TableCell>{format(new Date(request.request_date), 'MMM dd, yyyy')}</TableCell>
                          <TableCell>{getRequestTypeLabel(request.request_type)}</TableCell>
                          <TableCell className="text-sm">{formatTimeDisplay(request)}</TableCell>
                          <TableCell className="max-w-xs truncate">{request.reason}</TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-success hover:text-success"
                                onClick={() => handleUpdateStatus(request, 'approved')}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:text-destructive"
                                onClick={() => handleUpdateStatus(request, 'rejected')}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No pending reconciliation requests
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="processed">
            <Card>
              <CardHeader>
                <CardTitle>Processed Requests</CardTitle>
                <CardDescription>Previously reviewed requests</CardDescription>
              </CardHeader>
              <CardContent>
                {processedRequests.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {processedRequests.map((request) => (
                        <TableRow key={request.id}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{request.profiles?.full_name || 'Unknown'}</p>
                              <p className="text-sm text-muted-foreground">{request.profiles?.email}</p>
                            </div>
                          </TableCell>
                          <TableCell>{format(new Date(request.request_date), 'MMM dd, yyyy')}</TableCell>
                          <TableCell>{getRequestTypeLabel(request.request_type)}</TableCell>
                          <TableCell className="text-sm">{formatTimeDisplay(request)}</TableCell>
                          <TableCell>{getStatusBadge(request.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No processed requests
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileQuestion className="h-5 w-5 text-primary" />
              My Reconciliation Requests
            </CardTitle>
            <CardDescription>Track the status of your missed punch requests</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                ))}
              </div>
            ) : requests.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((request) => (
                    <TableRow key={request.id}>
                      <TableCell>{format(new Date(request.request_date), 'MMM dd, yyyy')}</TableCell>
                      <TableCell>{getRequestTypeLabel(request.request_type)}</TableCell>
                      <TableCell className="text-sm">{formatTimeDisplay(request)}</TableCell>
                      <TableCell className="max-w-xs truncate">{request.reason}</TableCell>
                      <TableCell>{getStatusBadge(request.status)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-center text-muted-foreground py-8">
                No reconciliation requests submitted
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ReconciliationPage;