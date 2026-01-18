import { useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Clock, 
  Package, 
  CalendarDays, 
  FileQuestion, 
  Settings, 
  LogOut,
  MapPin,
  Users,
  Timer,
  FileSpreadsheet,
  User
} from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import type { FeaturePermission } from '@/types/database';

const adminNavItems = [
  { title: 'Dashboard', url: '/', icon: LayoutDashboard, feature_key: null },
  { title: 'Attendance', url: '/attendance', icon: Clock, feature_key: null },
  { title: 'Employees', url: '/employees', icon: Users, feature_key: null },
  { title: 'Shift Management', url: '/shifts', icon: Timer, feature_key: null },
  { title: 'Assets', url: '/assets', icon: Package, feature_key: null },
  { title: 'Leave Requests', url: '/leaves', icon: CalendarDays, feature_key: null },
  { title: 'Reconciliation', url: '/reconciliation', icon: FileQuestion, feature_key: null },
  { title: 'Reports', url: '/reports', icon: FileSpreadsheet, feature_key: null },
  { title: 'Locations', url: '/locations', icon: MapPin, feature_key: null },
  { title: 'Settings', url: '/settings', icon: Settings, feature_key: null },
];

const employeeNavItems = [
  { title: 'Dashboard', url: '/', icon: LayoutDashboard, feature_key: null },
  { title: 'Attendance', url: '/attendance', icon: Clock, feature_key: 'attendance' },
  { title: 'My Assets', url: '/assets', icon: Package, feature_key: 'assets' },
  { title: 'Leave Requests', url: '/leaves', icon: CalendarDays, feature_key: 'leaves' },
  { title: 'Reconciliation', url: '/reconciliation', icon: FileQuestion, feature_key: 'reconciliation' },
  { title: 'My Profile', url: '/profile', icon: User, feature_key: 'profile' },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const location = useLocation();
  const { isAdmin, profile, signOut } = useAuth();
  const collapsed = state === 'collapsed';
  const [permissions, setPermissions] = useState<FeaturePermission[]>([]);

  useEffect(() => {
    const fetchPermissions = async () => {
      const { data } = await supabase
        .from('feature_permissions')
        .select('*');
      if (data) {
        setPermissions(data as FeaturePermission[]);
      }
    };
    fetchPermissions();
  }, []);

  const baseNavItems = isAdmin ? adminNavItems : employeeNavItems;
  
  // Filter employee nav items based on permissions
  const navItems = isAdmin 
    ? baseNavItems 
    : baseNavItems.filter(item => {
        if (!item.feature_key) return true;
        const permission = permissions.find(p => p.feature_key === item.feature_key);
        return permission ? permission.is_visible_to_employees : true;
      });

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Clock className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div>
              <h2 className="font-semibold text-sidebar-foreground">AttendAtlas</h2>
              <p className="text-xs text-sidebar-foreground/60">
                {isAdmin ? 'Admin' : 'Employee'}
              </p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <Separator className="bg-sidebar-border" />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/60">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.url}
                    tooltip={item.title}
                  >
                    <NavLink
                      to={item.url}
                      end={item.url === '/'}
                      className="flex items-center gap-2"
                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground"
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4">
        <Separator className="bg-sidebar-border mb-4" />
        {!collapsed && profile && (
          <div className="mb-4 px-2">
            <p className="text-sm font-medium text-sidebar-foreground truncate">
              {profile.full_name || profile.email}
            </p>
            <p className="text-xs text-sidebar-foreground/60 truncate">
              {profile.email}
            </p>
          </div>
        )}
        <Button
          variant="ghost"
          size={collapsed ? 'icon' : 'default'}
          className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={signOut}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span className="ml-2">Sign Out</span>}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}