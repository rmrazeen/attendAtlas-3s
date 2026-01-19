import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Package } from 'lucide-react';
import type { Asset, Profile } from '@/types/database';

interface AssetWithProfile extends Asset {
  profiles?: Profile | null;
}

const AssetsPage = () => {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [assets, setAssets] = useState<AssetWithProfile[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [newAssetName, setNewAssetName] = useState('');
  const [newSerialNumber, setNewSerialNumber] = useState('');
  const [assignedTo, setAssignedTo] = useState<string>('');

  const fetchAssets = async () => {
    if (!user) return;

    try {
      let query = supabase
        .from('assets')
        .select(`
          *,
          profiles (
            id,
            full_name,
            email
          )
        `)
        .order('created_at', { ascending: false });

      if (!isAdmin) {
        query = query.eq('assigned_to', user.id);
      }

      const { data, error } = await query;

      if (error) throw error;
      setAssets((data as AssetWithProfile[]) || []);
    } catch (error) {
      console.error('Error fetching assets:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchEmployees = async () => {
    if (!isAdmin) return;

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

  useEffect(() => {
    fetchAssets();
    fetchEmployees();
  }, [user, isAdmin]);

  const handleAddAsset = async () => {
    if (!newAssetName.trim() || !newSerialNumber.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('assets').insert({
        name: newAssetName.trim(),
        serial_number: newSerialNumber.trim(),
        assigned_to: assignedTo || null,
      });

      if (error) throw error;

      toast({
        title: 'Asset Added',
        description: 'The asset has been added successfully.',
      });

      setNewAssetName('');
      setNewSerialNumber('');
      setAssignedTo('');
      setIsDialogOpen(false);
      fetchAssets();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to add asset.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isAdmin ? 'Asset Management' : 'My Assets'}
          </h1>
          <p className="text-muted-foreground">
            {isAdmin ? 'Manage company assets and assignments' : 'View assets assigned to you'}
          </p>
        </div>
        
        {isAdmin && (
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Asset
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Asset</DialogTitle>
                <DialogDescription>
                  Add a new asset to the company inventory.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Asset Name</Label>
                  <Input
                    id="name"
                    placeholder="e.g., MacBook Pro 14"
                    value={newAssetName}
                    onChange={(e) => setNewAssetName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="serial">Serial Number</Label>
                  <Input
                    id="serial"
                    placeholder="e.g., ABC123XYZ"
                    value={newSerialNumber}
                    onChange={(e) => setNewSerialNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="assignee">Assign To (Optional)</Label>
                  <Select value={assignedTo || "none"} onValueChange={(v) => setAssignedTo(v === "none" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.full_name || emp.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddAsset} disabled={isSubmitting}>
                  {isSubmitting ? 'Adding...' : 'Add Asset'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            {isAdmin ? 'All Assets' : 'Assigned Assets'}
          </CardTitle>
          <CardDescription>
            {isAdmin ? 'Complete list of company assets' : 'Assets currently assigned to you'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : assets.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Serial Number</TableHead>
                  {isAdmin && <TableHead>Assigned To</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.map((asset) => (
                  <TableRow key={asset.id}>
                    <TableCell className="font-medium">{asset.name}</TableCell>
                    <TableCell>{asset.serial_number}</TableCell>
                    {isAdmin && (
                      <TableCell>
                        {asset.profiles?.full_name || asset.profiles?.email || (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              {isAdmin ? 'No assets in the system' : 'No assets assigned to you'}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AssetsPage;