import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/features/api";
import { useAuthStore } from "@/store/auth.store";

export default function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const isReady = useAuthStore((state) => state.isReady);
  const user = useAuthStore((state) => state.user);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isReady && user) navigate("/", { replace: true });
  }, [isReady, navigate, user]);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      setSession(data.user);
      navigate("/", { replace: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to sign in."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_420px]">
      <div className="hidden flex-col justify-between bg-violet-700 p-10 text-white lg:flex">
        <div className="text-xl font-bold">Zeyoni</div>
        <div className="max-w-lg">
          <p className="mb-5 text-5xl font-semibold leading-tight">Grow your business with effortless bookings.</p>
          <p className="text-violet-100">Appointments, customers, staff, and revenue—all in one place.</p>
        </div>
        <p className="text-sm text-violet-200">Made for appointment-based businesses.</p>
      </div>
      <main className="flex items-center justify-center bg-white px-8">
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-5">
          <div><p className="mb-2 text-sm font-medium text-violet-700">WELCOME BACK TO ZEYONI</p><h1 className="text-3xl font-bold text-slate-950">Sign in</h1></div>
          <label className="block text-sm font-medium">Email address<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="you@company.com" /></label>
          <label className="block text-sm font-medium">Password<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="Enter password" /></label>
          <button disabled={isSubmitting || !isReady} className="w-full rounded-lg bg-violet-700 py-3 font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">{!isReady ? "Checking session..." : isSubmitting ? "Signing in..." : "Sign in"}</button>
          <p className="text-center text-sm text-slate-500">New to Zeyoni? <Link to="/register" className="font-semibold text-violet-700 hover:text-violet-800">Create an account</Link></p>
        </form>
      </main>
    </div>
  );
}