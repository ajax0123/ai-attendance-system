import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetCurrentUser } from "@workspace/api-client-react";
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import AdminDashboard from "@/pages/admin/dashboard";
import AdminTeachers from "@/pages/admin/teachers";
import AdminClasses from "@/pages/admin/classes";
import AdminClassDetail from "@/pages/admin/class-detail";
import TeacherDashboard from "@/pages/teacher/dashboard";
import TeacherClassWorkspace from "@/pages/teacher/class-workspace";
import Layout from "@/components/layout";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component, allowedRole }: { component: any, allowedRole?: 'admin' | 'teacher' }) {
  const { data: user, isLoading, error } = useGetCurrentUser();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading) {
      if (error || !user) {
        setLocation("/login");
      } else if (allowedRole) {
        if (user.role) {
          if (user.role !== allowedRole) {
            setLocation(`/${user.role}`);
          }
        } else {
          setLocation("/login");
        }
      }
    }
  }, [user, isLoading, error, setLocation, allowedRole]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !user || (allowedRole && user.role !== allowedRole)) {
    return null;
  }

  return (
    <Layout>
      <Component />
    </Layout>
  );
}

function Router() {
  const { data: user, isLoading } = useGetCurrentUser();
  const [, setLocation] = useLocation();

  function RedirectToLogin() {
    useEffect(() => {
      setLocation("/login");
    }, [setLocation]);

    return null;
  }

  function RedirectToRole() {
    useEffect(() => {
      if (!user) {
        setLocation("/login");
        return;
      }
      setLocation(`/${user.role}`);
    }, [setLocation, user]);

    return null;
  }

  return (
    <Switch>
      <Route path="/">
        {() => {
          if (isLoading) {
            return (
              <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="animate-spin h-8 w-8 text-primary" />
              </div>
            );
          }

          return user ? <RedirectToRole /> : <RedirectToLogin />;
        }}
      </Route>
      <Route path="/login" component={Login} />
      
      {/* Admin Routes */}
      <Route path="/admin">
        {() => <ProtectedRoute component={AdminDashboard} allowedRole="admin" />}
      </Route>
      <Route path="/admin/teachers">
        {() => <ProtectedRoute component={AdminTeachers} allowedRole="admin" />}
      </Route>
      <Route path="/admin/classes">
        {() => <ProtectedRoute component={AdminClasses} allowedRole="admin" />}
      </Route>
      <Route path="/admin/classes/:id">
        {() => <ProtectedRoute component={AdminClassDetail} allowedRole="admin" />}
      </Route>

      {/* Teacher Routes */}
      <Route path="/teacher">
        {() => <ProtectedRoute component={TeacherDashboard} allowedRole="teacher" />}
      </Route>
      <Route path="/teacher/classes/:id">
        {() => <ProtectedRoute component={TeacherClassWorkspace} allowedRole="teacher" />}
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
