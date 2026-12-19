import { LoaderCircle } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth-provider";

export function ProtectedRoute() {
  const { loading, user, profile } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user || !profile) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

export function AdminRoute() {
  const { profile } = useAuth();
  return profile?.role === "admin" ? <Outlet /> : <Navigate to="/" replace />;
}

export function PublicOnlyRoute() {
  const { loading, user, profile } = useAuth();
  if (loading) return <FullScreenLoader />;
  return user && profile && !profile.isAnonymous ? <Navigate to="/" replace /> : <Outlet />;
}

function FullScreenLoader() {
  return <div className="flex min-h-screen items-center justify-center"><LoaderCircle className="size-7 animate-spin text-primary" aria-label="Loading session" /></div>;
}
