import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Scissors } from "lucide-react";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { businessOptions } from "@/store/business.store";

const steps = [
  ["Business details", Building2],
  ["First service", Scissors],
];

export default function OnboardingWizard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: business, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["business"],
    queryFn: dataApi.getBusiness,
  });
  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  if (isLoading) return <p className="text-sm text-slate-500">Loading setup...</p>;
  if (isError) return <div className="rounded-xl border border-rose-200 bg-white p-8 text-center"><p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load your business.")}</p><button onClick={() => refetch()} className="mt-4 font-semibold text-violet-700">Try again</button></div>;

  async function finish(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (step === 1) {
      try {
        await dataApi.updateBusiness({
          name: formData.get("businessName").trim(),
        });
        await queryClient.invalidateQueries();
        setStep(2);
      } catch (saveError) {
        toast.error(getApiErrorMessage(saveError, "Unable to save business details."));
      }
      return;
    }

    setIsSaving(true);
    try {
      await dataApi.createService({
        name: formData.get("serviceName").trim(),
        category: formData.get("category").trim() || "General",
        durationMin: Number(formData.get("duration")),
        pricePaise: Math.round(Number(formData.get("price")) * 100),
      });
      await queryClient.invalidateQueries();
      toast.success("Business setup complete.");
      navigate("/dashboard", { replace: true });
    } catch (saveError) {
      toast.error(getApiErrorMessage(saveError, "Unable to save the service."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 flex items-center">{steps.map(([label, Icon], index) => <div key={label} className="flex flex-1 items-center"><div className={`grid h-9 w-9 place-items-center rounded-full ${step > index + 1 ? "bg-emerald-600 text-white" : step === index + 1 ? "bg-violet-700 text-white" : "bg-slate-200 text-slate-500"}`}>{step > index + 1 ? <Check size={17}/> : <Icon size={17}/>}</div>{index < steps.length - 1 && <div className={`h-0.5 flex-1 ${step > index + 1 ? "bg-emerald-500" : "bg-slate-200"}`}/>}</div>)}</div>
      <form key={`${business.id}:${step}`} onSubmit={finish} className="rounded-2xl border border-slate-200 bg-white/95 p-8 shadow-sm">
        <p className="text-sm font-semibold text-violet-700">STEP {step} OF {steps.length}</p><h1 className="mt-2 text-2xl font-bold">{steps[step - 1][0]}</h1>
        {step === 1 && <div className="mt-6 grid gap-4"><label className="text-sm font-medium">Business name<input name="businessName" required minLength="2" defaultValue={business.name} className="mt-2 w-full rounded-lg border px-4 py-3"/></label><label className="text-sm font-medium">Business type<input value={businessOptions.find((option) => option.value === business.industry)?.label || business.industry || "Not set"} readOnly className="mt-2 w-full rounded-lg border bg-slate-50 px-4 py-3 text-slate-600"/></label><p className="text-xs text-slate-500">Business type is set during registration and can’t be changed later. Business timezone: {business.timezone}. Currency: {business.currency}.</p></div>}
        {step === 2 && <div className="mt-6 grid gap-4"><p className="text-sm text-slate-600">Add a real service to enable customers to book with you.</p><label className="text-sm font-medium">Service or class name<input name="serviceName" required minLength="2" className="mt-2 w-full rounded-lg border px-4 py-3"/></label><label className="text-sm font-medium">Category<input name="category" className="mt-2 w-full rounded-lg border px-4 py-3"/></label><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Duration<select name="duration" defaultValue="60" className="mt-2 w-full rounded-lg border px-4 py-3"><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option></select></label><label className="text-sm font-medium">Price (INR)<input name="price" type="number" min="0" step="0.01" required className="mt-2 w-full rounded-lg border px-4 py-3"/></label></div></div>}
        <div className="mt-8 flex justify-between">
          {step > 1
            ? <button type="button" onClick={() => setStep(1)} className="rounded-lg border px-5 py-2.5 text-sm font-semibold">Back</button>
            : <button type="button" onClick={() => navigate("/dashboard")} className="text-sm font-semibold text-slate-500">Skip setup</button>}
          <button disabled={isSaving} className="rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {step === 2 ? (isSaving ? "Saving..." : "Finish setup") : "Continue"}
          </button>
        </div>
      </form>
    </div>
  );
}
