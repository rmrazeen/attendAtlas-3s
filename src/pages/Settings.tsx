import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Settings as SettingsIcon, Eye } from 'lucide-react';
import type { FeaturePermission } from '@/types/database';

const SettingsPage = () => {
  const { toast } = useToast();
  const [permissions, setPermissions] = useState<FeaturePermission[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchPermissions = async () => {
    try {
      const { data, error } = await supabase
        .from('feature_permissions')
        .select('*')
        .order('feature_name', { ascending: true });

      if (error) throw error;
      setPermissions((data as FeaturePermission[]) || []);
    } catch (error) {
      console.error('Error fetching permissions:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPermissions();
  }, []);

  const handleTogglePermission = async (permission: FeaturePermission) => {
    try {
      const { error } = await supabase
        .from('feature_permissions')
        .update({ is_visible_to_employees: !permission.is_visible_to_employees })
        .eq('id', permission.id);

      if (error) throw error;

      setPermissions(prev =>
        prev.map(p =>
          p.id === permission.id
            ? { ...p, is_visible_to_employees: !p.is_visible_to_employees }
            : p
        )
      );

      toast({
        title: 'Permission Updated',
        description: `${permission.feature_name} is now ${!permission.is_visible_to_employees ? 'visible' : 'hidden'} to employees.`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update permission.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground">Configure system settings and permissions</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-primary" />
            Feature Visibility
          </CardTitle>
          <CardDescription>Control which features are visible to employees</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : permissions.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Feature</TableHead>
                  <TableHead>Visible to Employees</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {permissions.map((permission) => (
                  <TableRow key={permission.id}>
                    <TableCell className="font-medium">{permission.feature_name}</TableCell>
                    <TableCell>
                      <Switch
                        checked={permission.is_visible_to_employees}
                        onCheckedChange={() => handleTogglePermission(permission)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No feature permissions configured.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-primary" />
            System Information
          </CardTitle>
          <CardDescription>Application version and details</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Application</span>
              <span className="font-medium">AttendAtlas</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Version</span>
              <span className="font-medium">1.0.0</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SettingsPage;