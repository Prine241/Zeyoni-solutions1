import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/store/auth.store";

export function RequireAuth() {
  const user = useAuthStore((s) => s.user);
  const isReady = useAuthStore((s) => s.isReady);
  if (!isReady) {
    return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Checking your session...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}