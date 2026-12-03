import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/store/auth.store";

export function RequireRole({ roles }) {
  const role = useAuthStore((s) => s.user?.role);
  if (!roles.includes(role)) {
    return <Navigate to={role === "clinician" ? "/medical-records" : "/login"} replace />;
  }
  return <Outlet />;
}