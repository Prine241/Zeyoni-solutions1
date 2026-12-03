import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { toast, Toaster } from "sonner";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth.store";

export function Providers({ children }) {
  const setSession = useAuthStore((state) => state.setSession);

  useEffect(() => {
    let active = true;
    try {
      window.localStorage.removeItem("zeyoni-business");
      window.localStorage.removeItem("zeyoni-customers");
      window.localStorage.removeItem("zeyoni-plan");
    } catch {
      toast.error("Legacy demo records could not be cleared from browser storage.");
    }

    api.get("/auth/me")
      .then(({ data }) => {
        if (active) setSession(data.user);
      })
      .catch((error) => {
        if (!active) return;
        setSession(null);
        if (error.response?.status !== 401) {
          toast.error("Unable to connect to Zeyoni. Check that the backend is running.");
        }
      });

    return () => {
      active = false;
    };
  }, [setSession]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}