import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { businessOptions } from "@/store/business.store";
import { DEFAULT_TIMEZONE } from "@/lib/dates";

export default function BusinessSettingsPage() {
  const queryClient = useQueryClient();
  const { data: business, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["business"],
    queryFn: dataApi.getBusiness,
  });
  const updateBusiness = useMutation({
    mutationFn: dataApi.updateBusiness,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Business settings saved.");
    },
    onError: (updateError) => toast.error(getApiErrorMessage(updateError, "Unable to save business settings.")),
  });

  if (isLoading) return <p className="text-sm text-slate-500">Loading business settings...</p>;
  if (isError) return <div className="rounded-xl border border-rose-200 bg-white p-8 text-center"><h1 className="font-semibold">Settings unavailable</h1><p className="mt-2 text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load business settings.")}</p><button onClick={() => refetch()} className="mt-4 font-semibold text-violet-700">Try again</button></div>;

  function submit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    updateBusiness.mutate({
      name: formData.get("name").trim(),
      slug: formData.get("slug").trim(),
    });
  }

  const businessType = businessOptions.find((option) => option.value === business.industry)?.label || business.industry || "Not set";

  return <div className="mx-auto max-w-4xl space-y-6"><div><p className="text-sm text-slate-500">Business profile</p><h1 className="mt-1 text-2xl font-bold">Settings</h1></div><form key={business.id} onSubmit={submit} className="space-y-5 rounded-xl border border-slate-200 bg-white/95 p-6 shadow-sm"><h2 className="font-semibold">Business details</h2><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Business name<input name="name" defaultValue={business.name} required minLength="2" className="mt-2 w-full rounded-lg border px-3 py-2.5"/></label><label className="text-sm font-medium">Business type<input value={businessType} readOnly className="mt-2 w-full rounded-lg border bg-slate-50 px-3 py-2.5 text-slate-600"/></label><label className="text-sm font-medium">Public booking slug<div className="mt-2 flex rounded-lg border"><span className="border-r bg-slate-50 px-3 py-2.5 text-sm text-slate-500">/book/</span><input name="slug" defaultValue={business.slug} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className="min-w-0 flex-1 rounded-r-lg px-3 py-2.5 outline-none"/></div></label><label className="text-sm font-medium">Timezone<input value={business.timezone || DEFAULT_TIMEZONE} readOnly className="mt-2 w-full rounded-lg border bg-slate-50 px-3 py-2.5 text-slate-600"/></label><label className="text-sm font-medium">Currency<input value={`${business.currency || "INR"} — Indian Rupee`} readOnly className="mt-2 w-full rounded-lg border bg-slate-50 px-3 py-2.5 text-slate-600"/></label></div><p className="text-xs text-slate-500">Business type is set during registration and can’t be changed later. Business time and bookings use the Asia/Kolkata timezone. Prices are stored in paise and displayed in INR.</p><div className="flex justify-end"><button disabled={updateBusiness.isPending} className="rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{updateBusiness.isPending ? "Saving..." : "Save changes"}</button></div></form></div>;
}
