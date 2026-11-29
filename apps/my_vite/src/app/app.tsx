// apps/my_vite/src/app/app.tsx
import { MainLayout } from "@domo/reusableComponents";
import { useAuthStore } from "@domo/state";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";

import { api } from "../lib/api";
import { setNavigate } from "../lib/navigation";
import {
  AdminUsers,
  About,
  Comment,
  Contact,
  Contacts,
  Dashboard,
  Home,
  Login,
  NotFound,
  Register,
  ThankYou,
  Todos,
} from "../pages/index";

function RouterInitializer() {
  const navigateFn = useNavigate();

  useEffect(() => {
    setNavigate((path, options) => {
      navigateFn(path, options);
    });
  }, [navigateFn]);

  return null;
}

// Keeps @domo/state (used by UiHeader) in sync with your ASP.NET /api/auth/me query
function AuthSync() {
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);

  const { data: user, isError } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: api.auth.me,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (user) {
      login({
        user: user as unknown as Parameters<typeof login>[0]["user"],
        accessToken: "cookie-session",
        refreshToken: "cookie-session",
      });
    } else if (isError) {
      logout();
    }
  }, [user, isError, login, logout]);

  return null;
}

function AppShell() {
  return (
    <>
      <AuthSync />
      <MainLayout>
        <Outlet />
      </MainLayout>
    </>
  );
}

function ProtectedRoute() {
  const { data: user, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: api.auth.me,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading)
    return <div className="p-8 text-dark-soft">Checking session...</div>;
  if (!user) return <Navigate to="/login" replace />;

  return <Outlet />;
}

export default function App() {
  return (
    <>
      <RouterInitializer />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="about" element={<About />} />
          <Route path="comment" element={<Comment />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="thankYou" element={<ThankYou />} />
          <Route element={<ProtectedRoute />}>
            <Route index element={<Home />} />
               <Route path="adminUsers" element={<AdminUsers />} />
            <Route path="contact" element={<Contact />} />
            <Route path="contacts" element={<Contacts />} />
            <Route path="todos" element={<Todos />} />
            <Route path="dashboard" element={<Dashboard />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
