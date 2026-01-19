import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Users, Pencil, Trash2, Shield } from 'lucide-react';
import type { Profile, Shift, UserRole, AppRole } from '@/types/database';

// Helper to convert 24hr to 12hr format
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

interface EmployeeWithDetails extends Profile {
  user_roles?: UserRole[];
  shifts?: Shift | null;
}

const EmployeesPage = () => {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<EmployeeWithDetails[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeWithDetails | null>(null);

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shiftId, setShiftId] = useState<string>('');
  const [role, setRole] = useState<AppRole>('employee');

  const fetchEmployees = async () => {
    try {
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select(`
          *,
          shifts (*)
        `)
        .order('full_name', { ascending: true });

      if (profilesError) throw profilesError;

      // Fetch roles for each profile
      const profilesWithRoles = await Promise.all(
        (profilesData || []).map(async (profile) => {
          const { data: roleData } = await supabase
            .from('user_roles')
            .select('*')
            .eq('user_id', profile.id);

          return {
            ...profile,
            user_roles: roleData || [],
          };
        })
      );

      setEmployees(profilesWithRoles as EmployeeWithDetails[]);
    } catch (error) {
      console.error('Error fetching employees:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchShifts = async () => {
    try {
      const { data, error } = await supabase
        .from('shifts')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      setShifts((data as Shift[]) || []);
    } catch (error) {
      console.error('Error fetching shifts:', error);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchShifts();
  }, []);

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setShiftId('');
    setRole('employee');
    setEditingEmployee(null);
  };

  const handleOpenDialog = (employee?: EmployeeWithDetails) => {
    if (employee) {
      setEditingEmployee(employee);
      setFullName(employee.full_name || '');
      setEmail(employee.email || '');
      setPassword('');
      setShiftId(employee.shift_id || '');
      setRole((employee.user_roles?.[0]?.role as AppRole) || 'employee');
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSaveEmployee = async () => {
    if (!fullName.trim() || !email.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    if (!editingEmployee && !password) {
      toast({
        title: 'Validation Error',
        description: 'Password is required for new employees.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingEmployee) {
        // Update profile
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            full_name: fullName.trim(),
            email: email.trim(),
            shift_id: shiftId || null,
          })
          .eq('id', editingEmployee.id);

        if (profileError) throw profileError;

        // Update role
        const existingRole = editingEmployee.user_roles?.[0];
        if (existingRole) {
          const { error: roleError } = await supabase
            .from('user_roles')
            .update({ role })
            .eq('id', existingRole.id);

          if (roleError) throw roleError;
        }

        toast({
          title: 'Employee Updated',
          description: 'Employee details have been updated.',
        });
      } else {
        // Create new user via Supabase Auth - store current session first
        const { data: currentSession } = await supabase.auth.getSession();
        
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password: password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
          },
        });

        if (authError) throw authError;

        // Restore the admin session to prevent redirect
        if (currentSession?.session) {
          await supabase.auth.setSession(currentSession.session);
        }

        if (authData.user) {
          // Update profile with shift
          await supabase
            .from('profiles')
            .update({
              shift_id: shiftId || null,
            })
            .eq('id', authData.user.id);

          // Update role if not employee
          if (role === 'admin') {
            await supabase
              .from('user_roles')
              .update({ role: 'admin' })
              .eq('user_id', authData.user.id);
          }
        }

        toast({
          title: 'Employee Created',
          description: 'New employee has been created successfully.',
        });
      }

      setIsDialogOpen(false);
      resetForm();
      fetchEmployees();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to save employee.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEmployee = async (employeeId: string) => {
    try {
      // Note: We can't delete the auth user from the client side
      // We'll just remove the profile data
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', employeeId);

      if (error) throw error;

      toast({
        title: 'Employee Deleted',
        description: 'Employee has been removed.',
      });

      fetchEmployees();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete employee.',
        variant: 'destructive',
      });
    }
  };

  const getRoleBadge = (roles: UserRole[] | undefined) => {
    const roleValue = roles?.[0]?.role;
    if (roleValue === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-primary/10 text-primary">
          <Shield className="h-3 w-3" />
          Admin
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-muted text-muted-foreground">
        <Users className="h-3 w-3" />
        Employee
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Employee Management</h1>
          <p className="text-muted-foreground">Create and manage employee accounts</p>
        </div>
        
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => handleOpenDialog()}>
              <Plus className="h-4 w-4 mr-2" />
              Add Employee
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingEmployee ? 'Edit Employee' : 'Add New Employee'}</DialogTitle>
              <DialogDescription>
                {editingEmployee ? 'Update employee details' : 'Create a new employee account'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="full-name">Full Name *</Label>
                <Input
                  id="full-name"
                  placeholder="John Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="john@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!!editingEmployee}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{editingEmployee ? 'New Password (leave blank to keep current)' : 'Password *'}</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift">Assigned Shift</Label>
                <Select value={shiftId || "none"} onValueChange={(v) => setShiftId(v === "none" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select shift" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Shift</SelectItem>
                    {shifts.map((shift) => (
                      <SelectItem key={shift.id} value={shift.id}>
                        {shift.name} ({formatTime24to12(shift.start_time)} - {formatTime24to12(shift.end_time)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="role">Role</Label>
                <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="employee">Employee</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveEmployee} disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : editingEmployee ? 'Update Employee' : 'Add Employee'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            All Employees
          </CardTitle>
          <CardDescription>Manage employee accounts and assignments</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : employees.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Shift</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((employee) => (
                  <TableRow key={employee.id}>
                    <TableCell className="font-medium">{employee.full_name || 'Unknown'}</TableCell>
                    <TableCell>{employee.email}</TableCell>
                    <TableCell>
                      {employee.shifts ? (
                        <span>{employee.shifts.name} ({formatTime24to12(employee.shifts.start_time)} - {formatTime24to12(employee.shifts.end_time)})</span>
                      ) : (
                        <span className="text-muted-foreground">No shift</span>
                      )}
                    </TableCell>
                    <TableCell>{getRoleBadge(employee.user_roles)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenDialog(employee)}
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
                              <AlertDialogTitle>Delete Employee</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete "{employee.full_name}"? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteEmployee(employee.id)}>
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
              No employees found. Click "Add Employee" to create one.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default EmployeesPage;