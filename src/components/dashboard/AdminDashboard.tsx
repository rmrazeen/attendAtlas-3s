import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Users, Clock, CalendarDays, FileQuestion, TrendingUp, Activity, UserCheck, Percent } from 'lucide-react';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';

interface DashboardStats {
  totalPresent: number;
  lateArrivals: number;
  pendingLeaves: number;
  pendingReconciliations: number;
  totalEmployees: number;
  attendancePercentage: number;
  avgCheckInTime: string;
}

interface WeeklyData {
  day: string;
  present: number;
  late: number;
}

interface RecentActivity {
  id: string;
  type: 'check_in' | 'check_out' | 'leave' | 'reconciliation';
  userName: string;
  time: string;
  detail: string;
}

export function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    totalPresent: 0,
    lateArrivals: 0,
    pendingLeaves: 0,
    pendingReconciliations: 0,
    totalEmployees: 0,
    attendancePercentage: 0,
    avgCheckInTime: '--:--',
  });
  const [weeklyData, setWeeklyData] = useState<WeeklyData[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const today = new Date();
        const startOfToday = startOfDay(today);
        const endOfToday = endOfDay(today);

        // Fetch total employees (non-admin) - use a simpler query
        const { data: allProfiles } = await supabase
          .from('profiles')
          .select('id');

        // Fetch all roles
        const { data: allRoles } = await supabase
          .from('user_roles')
          .select('user_id, role');

        // Filter out admin users
        const adminUserIds = (allRoles || [])
          .filter(r => r.role === 'admin')
          .map(r => r.user_id);
        
        const totalEmployees = (allProfiles || []).filter(
          p => !adminUserIds.includes(p.id)
        ).length;

        // Fetch today's attendance (excluding archived)
        const { data: attendanceData } = await supabase
          .from('attendance')
          .select('status, check_in')
          .gte('check_in', startOfToday.toISOString())
          .lt('check_in', endOfToday.toISOString())
          .eq('is_archived', false);

        const totalPresent = attendanceData?.length || 0;
        const lateArrivals = attendanceData?.filter(a => a.status === 'late').length || 0;

        // Calculate average check-in time
        let avgCheckInTime = '--:--';
        if (attendanceData && attendanceData.length > 0) {
          const checkInTimes = attendanceData.map(a => new Date(a.check_in));
          const avgMs = checkInTimes.reduce((acc, d) => acc + d.getTime(), 0) / checkInTimes.length;
          const avgDate = new Date(avgMs);
          avgCheckInTime = format(avgDate, 'hh:mm a');
        }

        // Calculate attendance percentage
        const attendancePercentage = totalEmployees > 0
          ? Math.round((totalPresent / totalEmployees) * 100)
          : 0;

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
          totalEmployees,
          attendancePercentage,
          avgCheckInTime,
        });

        // Fetch weekly data
        const weeklyStats: WeeklyData[] = [];
        for (let i = 6; i >= 0; i--) {
          const date = subDays(today, i);
          const dayStart = startOfDay(date);
          const dayEnd = endOfDay(date);

          const { data: dayData } = await supabase
            .from('attendance')
            .select('status')
            .gte('check_in', dayStart.toISOString())
            .lt('check_in', dayEnd.toISOString())
            .eq('is_archived', false);

          weeklyStats.push({
            day: format(date, 'EEE'),
            present: dayData?.filter(d => d.status === 'present').length || 0,
            late: dayData?.filter(d => d.status === 'late').length || 0,
          });
        }
        setWeeklyData(weeklyStats);

        // Fetch recent activity
        const activities: RecentActivity[] = [];

        // Recent check-ins - fetch attendance with user_id
        const { data: recentCheckIns } = await supabase
          .from('attendance')
          .select('id, check_in, check_out, user_id')
          .order('check_in', { ascending: false })
          .limit(5);

        // Get user profiles for attendance records
        if (recentCheckIns && recentCheckIns.length > 0) {
          const userIds = [...new Set(recentCheckIns.map(r => r.user_id))];
          const { data: profilesData } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', userIds);
          
          const profilesMap = new Map(profilesData?.map(p => [p.id, p.full_name]) || []);

          recentCheckIns.forEach((record) => {
            const userName = profilesMap.get(record.user_id) || 'Unknown';
            activities.push({
              id: `checkin-${record.id}`,
              type: 'check_in',
              userName,
              time: format(new Date(record.check_in), 'hh:mm a'),
              detail: 'Checked in',
            });
            if (record.check_out) {
              activities.push({
                id: `checkout-${record.id}`,
                type: 'check_out',
                userName,
                time: format(new Date(record.check_out), 'hh:mm a'),
                detail: 'Checked out',
              });
            }
          });
        }

        // Recent leave requests - fetch leaves with user_id
        const { data: recentLeaves } = await supabase
          .from('leaves')
          .select('id, created_at, status, user_id')
          .order('created_at', { ascending: false })
          .limit(3);

        if (recentLeaves && recentLeaves.length > 0) {
          const leaveUserIds = [...new Set(recentLeaves.map(l => l.user_id))];
          const { data: leaveProfilesData } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', leaveUserIds);
          
          const leaveProfilesMap = new Map(leaveProfilesData?.map(p => [p.id, p.full_name]) || []);

          recentLeaves.forEach((leave) => {
            activities.push({
              id: `leave-${leave.id}`,
              type: 'leave',
              userName: leaveProfilesMap.get(leave.user_id) || 'Unknown',
              time: format(new Date(leave.created_at), 'hh:mm a'),
              detail: `Leave request (${leave.status})`,
            });
          });
        }

        // Sort by time and take top 8
        setRecentActivity(activities.slice(0, 8));

      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStats();
  }, []);

  const chartConfig = {
    present: {
      label: 'Present',
      color: 'hsl(var(--success))',
    },
    late: {
      label: 'Late',
      color: 'hsl(var(--warning))',
    },
  };

  const getActivityIcon = (type: RecentActivity['type']) => {
    switch (type) {
      case 'check_in':
        return <div className="w-2 h-2 rounded-full bg-success" />;
      case 'check_out':
        return <div className="w-2 h-2 rounded-full bg-muted-foreground" />;
      case 'leave':
        return <div className="w-2 h-2 rounded-full bg-primary" />;
      case 'reconciliation':
        return <div className="w-2 h-2 rounded-full bg-warning" />;
      default:
        return <div className="w-2 h-2 rounded-full bg-muted" />;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
        <p className="text-muted-foreground">Real-time attendance overview and analytics</p>
      </div>

      {/* Today's Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-20 h-20 bg-success/10 rounded-full -mr-10 -mt-10" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Present Today</CardTitle>
            <UserCheck className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {isLoading ? (
                <div className="h-9 w-16 animate-pulse rounded bg-muted" />
              ) : (
                stats.totalPresent
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              of {stats.totalEmployees} employees
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-20 h-20 bg-primary/10 rounded-full -mr-10 -mt-10" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Attendance Rate</CardTitle>
            <Percent className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {isLoading ? (
                <div className="h-9 w-16 animate-pulse rounded bg-muted" />
              ) : (
                <>{stats.attendancePercentage}%</>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Today's attendance percentage
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-20 h-20 bg-warning/10 rounded-full -mr-10 -mt-10" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Late Arrivals</CardTitle>
            <Clock className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {isLoading ? (
                <div className="h-9 w-16 animate-pulse rounded bg-muted" />
              ) : (
                stats.lateArrivals
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Arrived after shift start
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-20 h-20 bg-muted/50 rounded-full -mr-10 -mt-10" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Avg Check-in</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {isLoading ? (
                <div className="h-9 w-20 animate-pulse rounded bg-muted" />
              ) : (
                stats.avgCheckInTime
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Average time today
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts and Activity Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Weekly Overview Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Weekly Attendance Overview
            </CardTitle>
            <CardDescription>
              Attendance trends for the past 7 days
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-[250px] animate-pulse rounded bg-muted" />
            ) : (
              <ChartContainer config={chartConfig} className="h-[250px] w-full">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis 
                    dataKey="day" 
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar 
                    dataKey="present" 
                    fill="hsl(var(--success))" 
                    radius={[4, 4, 0, 0]}
                    name="Present"
                  />
                  <Bar 
                    dataKey="late" 
                    fill="hsl(var(--warning))" 
                    radius={[4, 4, 0, 0]}
                    name="Late"
                  />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Recent Activity
            </CardTitle>
            <CardDescription>
              Latest attendance events
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                ))}
              </div>
            ) : recentActivity.length > 0 ? (
              <div className="space-y-4">
                {recentActivity.map((activity) => (
                  <div 
                    key={activity.id} 
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-shrink-0">
                      {getActivityIcon(activity.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {activity.userName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {activity.detail}
                      </p>
                    </div>
                    <div className="text-xs text-muted-foreground whitespace-nowrap">
                      {activity.time}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-4">
                No recent activity
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pending Items */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Pending Leaves</CardTitle>
              <Badge variant="secondary" className="text-lg px-3">
                {stats.pendingLeaves}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {stats.pendingLeaves > 0 
                ? `${stats.pendingLeaves} leave request(s) awaiting your approval`
                : 'No pending leave requests'
              }
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-warning">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Pending Reconciliations</CardTitle>
              <Badge variant="secondary" className="text-lg px-3">
                {stats.pendingReconciliations}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {stats.pendingReconciliations > 0 
                ? `${stats.pendingReconciliations} reconciliation(s) need your review`
                : 'No pending reconciliation requests'
              }
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
