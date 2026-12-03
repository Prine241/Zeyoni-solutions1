import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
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
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isReady && user) navigate("/", { replace: true });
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
      navigate("/", { replace: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to create your account."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_520px]">
      <div className="hidden flex-col justify-between bg-violet-700 p-10 text-white lg:flex">
        <div className="text-xl font-bold">Zeyoni</div>
        <div className="max-w-lg">
          <p className="mb-5 text-5xl font-semibold leading-tight">Your business, ready for its next booking.</p>
          <p className="text-violet-100">Create your business workspace and start managing appointments in one place.</p>
        </div>
        <p className="text-sm text-violet-200">Made for appointment-based businesses.</p>
      </div>
      <main className="flex items-center justify-center bg-white px-6 py-10 sm:px-8">
        <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4">
          <div className="mb-6">
            <p className="mb-2 text-sm font-medium text-violet-700">GET STARTED WITH ZEYONI</p>
            <h1 className="text-3xl font-bold text-slate-950">Create your account</h1>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Your name
            <input autoComplete="name" minLength={2} maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="Your full name" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Business name
            <input autoComplete="organization" minLength={2} maxLength={100} required value={businessName} onChange={(event) => { setBusinessName(event.target.value); setSlug(toSlug(event.target.value)); }} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="Your business name" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Booking link
            <span className="mt-2 flex items-center rounded-lg border border-slate-300 px-3 text-sm text-slate-500 focus-within:border-violet-500">
              <span className="whitespace-nowrap">/book/</span>
              <input aria-label="Booking link" autoCapitalize="none" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" minLength={2} maxLength={60} required value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} className="min-w-0 flex-1 border-0 px-1 py-3 text-slate-900 outline-none" placeholder="your-business" />
            </span>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Business type
            <select required value={industry} onChange={(event) => setIndustry(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3">
              {businessOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Email address
            <input autoComplete="email" type="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="you@company.com" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              Password
              <input autoComplete="new-password" type="password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="At least 8 characters" />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Confirm password
              <input autoComplete="new-password" type="password" minLength={8} maxLength={72} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="Enter it again" />
            </label>
          </div>
          <button disabled={isSubmitting || !isReady} className="w-full rounded-lg bg-violet-700 py-3 font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">
            {!isReady ? "Checking session..." : isSubmitting ? "Creating account..." : "Create account"}
          </button>
          <p className="pt-1 text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-semibold text-violet-700 hover:text-violet-800">Sign in</Link></p>
        </form>
      </main>
    </div>
  );
}
