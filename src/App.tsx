import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Attendance from "./pages/Attendance";
import Assets from "./pages/Assets";
import Leaves from "./pages/Leaves";
import Reconciliation from "./pages/Reconciliation";
import Locations from "./pages/Locations";
import Settings from "./pages/Settings";
import Shifts from "./pages/Shifts";
import Employees from "./pages/Employees";
import Reports from "./pages/Reports";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route element={<DashboardLayout />}>
              <Route path="/" element={<Index />} />
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/assets" element={<Assets />} />
              <Route path="/leaves" element={<Leaves />} />
              <Route path="/reconciliation" element={<Reconciliation />} />
              <Route path="/locations" element={<Locations />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/shifts" element={<Shifts />} />
              <Route path="/employees" element={<Employees />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;