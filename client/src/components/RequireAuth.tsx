import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { User } from "../api/auth";
import { useAuth } from "../hooks/useAuth";

// Route guard. UI only: the server enforces the same rules on every API call.
export default function RequireAuth({ role }: { role?: User["role"] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) return <Navigate to="/overview" replace />;
  return <Outlet />;
}
