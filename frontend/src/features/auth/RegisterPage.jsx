import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/features/api";
import { businessOptions } from "@/store/business.store";
import { useAuthStore } from "@/store/auth.store";

function toSlug(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const isReady = useAuthStore((state) => state.isReady);
  const user = useAuthStore((state) => state.user);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [slug, setSlug] = useState("");
  const [industry, setIndustry] = useState("beauty");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isReady && user) navigate("/dashboard", { replace: true });
  }, [isReady, navigate, user]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data } = await api.post("/auth/register", {
        name,
        businessName,
        slug,
        industry,
        email,
        password,
      });
      setSession(data.user);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to create your account."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-[100dvh] overflow-hidden bg-[#f7f7fb] lg:grid lg:grid-cols-[minmax(380px,0.78fr)_minmax(620px,1.22fr)]">
      <section className="relative hidden overflow-hidden bg-[#17152b] p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3" aria-label="Zeyoni home">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-base font-black text-[#6d4aff] shadow-[0_12px_30px_rgba(109,74,255,.28)]">Z</span>
            <span className="text-xl font-bold tracking-tight">Zeyoni</span>
          </Link>
          <Link to="/" aria-label="Back to home" className="auth-home-link auth-home-link-dark inline-flex">
            <ArrowLeft size={16} className="transition-transform" />
            <span>Back to home</span>
          </Link>
        </div>
        <div className="relative z-10 my-auto py-10">
          <div className="auth-enter mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-2 text-xs font-semibold text-violet-100">
            <Sparkles size={14} /> Start in minutes
          </div>
          <h1 className="auth-enter auth-delay-one max-w-md text-5xl font-semibold leading-[1.04] tracking-[-0.04em] xl:text-[60px]">
            Build the business everyone <span className="text-[#b9aaff]">remembers.</span>
          </h1>
          <p className="auth-enter auth-delay-two mt-6 max-w-sm text-base leading-7 text-[#c8c5d9]">
            One calm, connected place for appointments, customers, staff, and growth.
          </p>
          <div className="auth-enter auth-delay-three mt-8 space-y-3">
            {["Set up in just a few minutes", "Share a branded booking link", "Manage every booking beautifully"].map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm text-white/75">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-violet-300/15 text-[#c8bdff]"><Check size={13} /></span>
                {item}
              </div>
            ))}
          </div>
        </div>
        <div className="relative z-10 flex items-center gap-2 text-xs text-white/50">
          <ShieldCheck size={15} /> Secure and private by default
        </div>
      </section>

      <section className="relative flex min-h-[100dvh] items-center justify-center px-5 py-16 sm:px-8 lg:px-10 lg:py-8">
        <Link to="/" aria-label="Back to home" className="auth-home-link inline-flex absolute left-5 top-5 sm:left-8 sm:top-8 lg:hidden">
          <ArrowLeft size={16} className="transition-transform" />
          <span>Back to home</span>
        </Link>
        <form onSubmit={handleSubmit} className="auth-card w-full max-w-[680px] animate-[authIn_.65s_ease-out_both] rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_24px_80px_rgba(35,29,68,.10)] backdrop-blur-xl sm:p-8">
          <div className="mb-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6241e7]">Create your workspace</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">Start your Zeyoni account</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Your name</span><input autoComplete="name" minLength={2} maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} className="auth-input" placeholder="Your full name" /></label>
            <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Business name</span><input autoComplete="organization" minLength={2} maxLength={100} required value={businessName} onChange={(event) => { setBusinessName(event.target.value); setSlug(toSlug(event.target.value)); }} className="auth-input" placeholder="Your business name" /></label>
            <label className="block sm:col-span-2"><span className="mb-2 block text-sm font-semibold text-slate-700">Booking link</span><span className="auth-input flex items-center px-3"><span className="whitespace-nowrap text-slate-400">/book/</span><input aria-label="Booking link" autoCapitalize="none" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" minLength={2} maxLength={60} required value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} className="min-w-0 flex-1 border-0 bg-transparent px-1 outline-none" placeholder="your-business" /></span></label>
            <label className="block sm:col-span-2"><span className="mb-2 block text-sm font-semibold text-slate-700">Business type</span><select required value={industry} onChange={(event) => setIndustry(event.target.value)} className="auth-input">{businessOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            <label className="block sm:col-span-2"><span className="mb-2 block text-sm font-semibold text-slate-700">Email address</span><input autoComplete="email" type="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} className="auth-input" placeholder="you@company.com" /></label>
            <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Password</span><span className="relative block"><input autoComplete="new-password" type={showPassword ? "text" : "password"} minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} className="auth-input pr-12" placeholder="At least 8 characters" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-slate-400 hover:bg-slate-100" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
            <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Confirm password</span><input autoComplete="new-password" type={showPassword ? "text" : "password"} minLength={8} maxLength={72} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="auth-input" placeholder="Enter it again" /></label>
          </div>
          <button disabled={isSubmitting || !isReady} className="auth-primary mt-6 flex w-full items-center justify-center gap-2">
            {!isReady ? "Checking session..." : isSubmitting ? "Creating account..." : "Create account"}
            {!isSubmitting && isReady && <ArrowRight size={18} />}
          </button>
          <p className="mt-5 text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-bold text-[#6241e7]">Sign in</Link></p>
        </form>
      </section>
    </main>
  );
}
