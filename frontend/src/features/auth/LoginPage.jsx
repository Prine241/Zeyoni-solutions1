import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CalendarDays, Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";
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
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isReady && user) navigate("/dashboard", { replace: true });
  }, [isReady, navigate, user]);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      setSession(data.user);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to sign in."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-[100dvh] overflow-hidden bg-[#f7f7fb] p-0 lg:grid lg:grid-cols-[minmax(420px,0.92fr)_minmax(520px,1.08fr)]">
      <section className="relative hidden overflow-hidden bg-[#17152b] p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3" aria-label="Zeyoni home">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-base font-black text-[#6d4aff] shadow-[0_12px_30px_rgba(109,74,255,.28)]">Z</span>
            <span className="text-xl font-bold tracking-tight">Zeyoni</span>
          </Link>
          <Link to="/" aria-label="Back to home" className="auth-home-link auth-home-link-dark inline-flex">
            <ArrowLeft size={16} className="transition-transform" />
            <span>Back to home</span>
          </Link>
        </div>
        <div className="relative z-10 my-auto max-w-xl py-12">
          <div className="auth-enter mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-2 text-xs font-semibold text-violet-100">
            <Sparkles size={14} />
            Built for effortless growth
          </div>
          <h1 className="auth-enter auth-delay-one max-w-lg text-5xl font-semibold leading-[1.04] tracking-[-0.04em] xl:text-[64px]">
            Welcome back to your <span className="text-[#b9aaff]">growth space.</span>
          </h1>
          <p className="auth-enter auth-delay-two mt-6 max-w-md text-base leading-7 text-[#c8c5d9]">
            Keep every appointment, customer, and team update moving from one beautifully simple workspace.
          </p>
          <div className="auth-enter auth-delay-three mt-9 grid max-w-md grid-cols-3 gap-3">
            {[
              ["Smart", "Scheduling"],
              ["Unified", "Client records"],
              ["Clear", "Insights"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-xl">
                <p className="text-base font-bold">{value}</p>
                <p className="mt-1 text-xs text-white/55">{label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="relative z-10 flex items-center gap-2 text-xs text-white/50">
          <ShieldCheck size={15} />
          Secure access for your entire team
        </div>
      </section>

      <section className="relative flex min-h-[100dvh] items-center justify-center px-5 py-6 sm:px-8 lg:px-12">
        <Link to="/" aria-label="Back to home" className="auth-home-link inline-flex absolute left-5 top-5 sm:left-8 sm:top-8 lg:hidden">
          <ArrowLeft size={16} className="transition-transform" />
          <span>Back to home</span>
        </Link>
        <form onSubmit={handleSubmit} className="auth-card w-full max-w-[440px] animate-[authIn_.65s_ease-out_both] rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_24px_80px_rgba(35,29,68,.10)] backdrop-blur-xl sm:p-9">
          <div className="mb-8">
            <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-[#eeeaff] text-[#6241e7] lg:hidden">
              <CalendarDays size={22} />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6241e7]">Welcome back</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">Sign in to Zeyoni</h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">Enter your details to open your workspace.</p>
          </div>

          <div className="space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Email address</span>
              <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="auth-input" placeholder="you@company.com" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Password</span>
              <span className="relative block">
                <input type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="auth-input pr-12" placeholder="Enter your password" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
          </div>

          <button disabled={isSubmitting || !isReady} className="auth-primary mt-7 flex w-full items-center justify-center gap-2">
            {!isReady ? "Checking session..." : isSubmitting ? "Signing in..." : "Sign in"}
            {!isSubmitting && isReady && <ArrowRight size={18} />}
          </button>
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-500">
            <span>New to Zeyoni?</span>
            <Link to="/register" className="font-bold text-[#6241e7] hover:text-[#4f32c7]">Create account</Link>
          </div>
        </form>
      </section>
    </main>
  );
}