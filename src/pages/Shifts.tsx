import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Timer, Pencil, Trash2 } from 'lucide-react';
import type { Shift } from '@/types/database';

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

const ShiftsPage = () => {
  const { toast } = useToast();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [lateThreshold, setLateThreshold] = useState(15);
  const [transitionWindow, setTransitionWindow] = useState(30);
  const [earlyLeaveThreshold, setEarlyLeaveThreshold] = useState(15);

  const fetchShifts = async () => {
    try {
      const { data, error } = await supabase
        .from('shifts')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      setShifts((data as Shift[]) || []);
    } catch (error) {
      console.error('Error fetching shifts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchShifts();
  }, []);

  const resetForm = () => {
    setName('');
    setStartTime('09:00');
    setEndTime('18:00');
    setLateThreshold(15);
    setEarlyLeaveThreshold(15);
    setTransitionWindow(30);
    setEditingShift(null);
  };

  const handleOpenDialog = (shift?: Shift) => {
    if (shift) {
      setEditingShift(shift);
      setName(shift.name);
      setStartTime(shift.start_time.substring(0, 5));
      setEndTime(shift.end_time.substring(0, 5));
      setLateThreshold(shift.late_threshold_minutes);
      setEarlyLeaveThreshold(shift.early_leave_threshold_minutes);
      setTransitionWindow(shift.transition_window_minutes);
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSaveShift = async () => {
    if (!name.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please enter a shift name.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingShift) {
        const { error } = await supabase
          .from('shifts')
          .update({
            name: name.trim(),
            start_time: startTime,
            end_time: endTime,
            late_threshold_minutes: lateThreshold,
            early_leave_threshold_minutes: earlyLeaveThreshold,
            transition_window_minutes: transitionWindow,
          })
          .eq('id', editingShift.id);

        if (error) throw error;

        toast({
          title: 'Shift Updated',
          description: 'The shift has been updated successfully.',
        });
      } else {
        const { error } = await supabase.from('shifts').insert({
          name: name.trim(),
          start_time: startTime,
          end_time: endTime,
          late_threshold_minutes: lateThreshold,
          early_leave_threshold_minutes: earlyLeaveThreshold,
          transition_window_minutes: transitionWindow,
        });

        if (error) throw error;

        toast({
          title: 'Shift Added',
          description: 'The shift has been added successfully.',
        });
      }

      setIsDialogOpen(false);
      resetForm();
      fetchShifts();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to save shift.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    try {
      const { error } = await supabase
        .from('shifts')
        .delete()
        .eq('id', shiftId);

      if (error) throw error;

      toast({
        title: 'Shift Deleted',
        description: 'The shift has been deleted successfully.',
      });

      fetchShifts();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete shift.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Shift Management</h1>
          <p className="text-muted-foreground">Create and manage employee shifts</p>
        </div>
        
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => handleOpenDialog()}>
              <Plus className="h-4 w-4 mr-2" />
              Add Shift
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingShift ? 'Edit Shift' : 'Add New Shift'}</DialogTitle>
              <DialogDescription>
                {editingShift ? 'Update shift details' : 'Create a new shift schedule'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Shift Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., Morning Shift"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="start-time">Start Time</Label>
                  <Input
                    id="start-time"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end-time">End Time</Label>
                  <Input
                    id="end-time"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="late-threshold">Late Threshold (min)</Label>
                  <Input
                    id="late-threshold"
                    type="number"
                    min={0}
                    value={lateThreshold}
                    onChange={(e) => setLateThreshold(parseInt(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="early-leave">Early Leave (min)</Label>
                  <Input
                    id="early-leave"
                    type="number"
                    min={0}
                    value={earlyLeaveThreshold}
                    onChange={(e) => setEarlyLeaveThreshold(parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transition-window">Transition Window (minutes)</Label>
                <p className="text-xs text-muted-foreground">
                  Time before shift starts where early check-ins count for this shift instead of being late for the previous one.
                </p>
                <Input
                  id="transition-window"
                  type="number"
                  min={0}
                  value={transitionWindow}
                  onChange={(e) => setTransitionWindow(parseInt(e.target.value) || 0)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveShift} disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : editingShift ? 'Update Shift' : 'Add Shift'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Timer className="h-5 w-5 text-primary" />
            All Shifts
          </CardTitle>
          <CardDescription>Manage shift schedules and thresholds</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : shifts.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shift Name</TableHead>
                  <TableHead>Start Time</TableHead>
                  <TableHead>End Time</TableHead>
                  <TableHead>Late Threshold</TableHead>
                  <TableHead>Early Leave</TableHead>
                  <TableHead>Transition Window</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shifts.map((shift) => (
                  <TableRow key={shift.id}>
                    <TableCell className="font-medium">{shift.name}</TableCell>
                    <TableCell>{formatTime24to12(shift.start_time)}</TableCell>
                    <TableCell>{formatTime24to12(shift.end_time)}</TableCell>
                    <TableCell>{shift.late_threshold_minutes} min</TableCell>
                    <TableCell>{shift.early_leave_threshold_minutes} min</TableCell>
                    <TableCell>{shift.transition_window_minutes} min</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenDialog(shift)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="ghost" className="text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Shift</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete "{shift.name}"? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteShift(shift.id)}>
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No shifts created yet. Click "Add Shift" to create one.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ShiftsPage;