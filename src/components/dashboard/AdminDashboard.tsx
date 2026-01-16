import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Clock, CalendarDays, FileQuestion } from 'lucide-react';
import { CheckInCard } from '@/components/attendance/CheckInCard';

interface DashboardStats {
  totalPresent: number;
  lateArrivals: number;
  pendingLeaves: number;
  pendingReconciliations: number;
}

export function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    totalPresent: 0,
    lateArrivals: 0,
    pendingLeaves: 0,
    pendingReconciliations: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const today = new Date();
        const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

        // Fetch today's attendance
        const { data: attendanceData } = await supabase
          .from('attendance')
          .select('status')
          .gte('check_in', startOfDay.toISOString())
          .lt('check_in', endOfDay.toISOString());

        const totalPresent = attendanceData?.length || 0;
        const lateArrivals = attendanceData?.filter(a => a.status === 'late').length || 0;

        // Fetch pending leaves
        const { count: pendingLeaves } = await supabase
          .from('leaves')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending');

        // Fetch pending reconciliations
        const { count: pendingReconciliations } = await supabase
          .from('reconciliation_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending');

        setStats({
          totalPresent,
          lateArrivals,
          pendingLeaves: pendingLeaves || 0,
          pendingReconciliations: pendingReconciliations || 0,
        });
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStats();
  }, []);

  const statCards = [
    {
      title: 'Present Today',
      value: stats.totalPresent,
      icon: Users,
      description: 'Employees checked in',
      color: 'text-success',
    },
    {
      title: 'Late Arrivals',
      value: stats.lateArrivals,
      icon: Clock,
      description: 'Arrived after shift start',
      color: 'text-warning',
    },
    {
      title: 'Pending Leaves',
      value: stats.pendingLeaves,
      icon: CalendarDays,
      description: 'Awaiting approval',
      color: 'text-primary',
    },
    {
      title: 'Pending Reconciliations',
      value: stats.pendingReconciliations,
      icon: FileQuestion,
      description: 'Missed punch requests',
      color: 'text-muted-foreground',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
        <p className="text-muted-foreground">Overview of today's attendance and pending requests</p>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
              <stat.icon className={`h-4 w-4 ${stat.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isLoading ? (
                  <div className="h-8 w-16 animate-pulse rounded bg-muted" />
                ) : (
                  stat.value
                )}
              </div>
              <p className="text-xs text-muted-foreground">{stat.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Check In Card for Admin */}
      <div className="grid gap-6 lg:grid-cols-2">
        <CheckInCard />
        
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Manage pending requests</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {stats.pendingLeaves > 0 && (
              <div className="flex items-center justify-between p-4 rounded-lg bg-muted">
                <div className="flex items-center gap-3">
                  <CalendarDays className="h-5 w-5 text-primary" />
                  <span>{stats.pendingLeaves} leave request(s) pending</span>
                </div>
              </div>
            )}
            {stats.pendingReconciliations > 0 && (
              <div className="flex items-center justify-between p-4 rounded-lg bg-muted">
                <div className="flex items-center gap-3">
                  <FileQuestion className="h-5 w-5 text-muted-foreground" />
                  <span>{stats.pendingReconciliations} reconciliation(s) pending</span>
                </div>
              </div>
            )}
            {stats.pendingLeaves === 0 && stats.pendingReconciliations === 0 && (
              <p className="text-center text-muted-foreground py-4">
                No pending requests at this time
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}