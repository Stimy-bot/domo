// apps/my_vite/src/app/app.tsx
import { MainLayout } from "@domo/reusableComponents";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";

import { api } from "../lib/api";
import { setNavigate } from "../lib/navigation";
import { About } from "../pages/About";
import { Comment } from "../pages/Comment";
import { Contact } from "../pages/Contact";
import { Dashboard } from "../pages/Dashboard";
import { Home } from "../pages/Home";
import { Login } from "../pages/Login";
import { NotFound } from "../pages/NotFound";
import { Register } from "../pages/Register";
import { ThankYou } from "../pages/ThankYou";

// Helper component to bind the navigate function inside the Router context
function RouterInitializer() {
  const navigateFn = useNavigate();

  useEffect(() => {
    setNavigate((path, options) => {
      navigateFn(path, options);
    });
  }, [navigateFn]);

  return null;
}

function AppShell() {
  return (
    <MainLayout>
      <Outlet />
    </MainLayout>
  );
}

function ProtectedRoute() {
  const { data: user, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: api.auth.me,
    retry: false,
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
            <Route path="contact" element={<Contact />} />
            <Route path="dashboard" element={<Dashboard />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
