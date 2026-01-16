import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, CalendarDays } from 'lucide-react';
import { CheckInCard } from '@/components/attendance/CheckInCard';
import type { Asset, Leave } from '@/types/database';

export function EmployeeDashboard() {
  const { user } = useAuth();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [pendingLeaves, setPendingLeaves] = useState<Leave[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;

      try {
        // Fetch assigned assets
        const { data: assetsData } = await supabase
          .from('assets')
          .select('*')
          .eq('assigned_to', user.id);

        setAssets((assetsData as Asset[]) || []);

        // Fetch pending leaves
        const { data: leavesData } = await supabase
          .from('leaves')
          .select('*')
          .eq('user_id', user.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false });

        setPendingLeaves((leavesData as Leave[]) || []);
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [user]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Welcome back! Here's your attendance overview.</p>
      </div>

      {/* Check In Card - Most Prominent */}
      <CheckInCard />

      {/* Secondary Info */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* My Assets */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              My Assets
            </CardTitle>
            <CardDescription>Assets assigned to you</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                <div className="h-10 animate-pulse rounded bg-muted" />
                <div className="h-10 animate-pulse rounded bg-muted" />
              </div>
            ) : assets.length > 0 ? (
              <ul className="space-y-2">
                {assets.map((asset) => (
                  <li
                    key={asset.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted"
                  >
                    <span className="font-medium">{asset.name}</span>
                    <span className="text-sm text-muted-foreground">{asset.serial_number}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-center text-muted-foreground py-4">
                No assets assigned to you
              </p>
            )}
          </CardContent>
        </Card>

        {/* Pending Leaves */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              Pending Leaves
            </CardTitle>
            <CardDescription>Your leave requests awaiting approval</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                <div className="h-10 animate-pulse rounded bg-muted" />
                <div className="h-10 animate-pulse rounded bg-muted" />
              </div>
            ) : pendingLeaves.length > 0 ? (
              <ul className="space-y-2">
                {pendingLeaves.map((leave) => (
                  <li
                    key={leave.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted"
                  >
                    <span className="font-medium">
                      {leave.start_date} - {leave.end_date}
                    </span>
                    <span className="text-sm text-warning">Pending</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-center text-muted-foreground py-4">
                No pending leave requests
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}