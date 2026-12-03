import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/features/api";
import { authApi } from "./api";
import { useAuthStore } from "@/store/auth.store";

export default function AcceptInvitePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setSession = useAuthStore((state) => state.setSession);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const token = searchParams.get("token") || "";

  async function submit(event) {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await authApi.acceptInvitation({ token, password });
      setSession(data.user);
      navigate("/medical-records", { replace: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to accept this invitation."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
      <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div><p className="text-sm font-semibold text-violet-700">ZEYONI CLINICAL ACCESS</p><h1 className="mt-2 text-2xl font-bold">Set your password</h1><p className="mt-2 text-sm text-slate-500">This one-time invitation expires after 24 hours.</p></div>
        {!token && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Invitation link is missing or invalid.</p>}
        <label className="block text-sm font-medium">Password<input required minLength={8} maxLength={72} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
        <label className="block text-sm font-medium">Confirm password<input required minLength={8} maxLength={72} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
        <button disabled={!token || isSubmitting} className="w-full rounded-lg bg-violet-700 py-3 font-semibold text-white disabled:opacity-60">{isSubmitting ? "Setting up account..." : "Accept invitation"}</button>
        <p className="text-center text-sm text-slate-500"><Link to="/login" className="font-semibold text-violet-700 hover:underline">Return to sign in</Link></p>
      </form>
    </main>
  );
}
