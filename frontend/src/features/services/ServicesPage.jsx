import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Plus } from "lucide-react";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { formatMoney } from "@/lib/money";

export default function ServicesPage() {
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();
  const { data: services = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["services"],
    queryFn: dataApi.getServices,
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const createService = useMutation({
    mutationFn: dataApi.createService,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Service added.");
      setShowForm(false);
    },
    onError: (createError) => toast.error(getApiErrorMessage(createError, "Unable to add service.")),
  });
  const updateService = useMutation({
    mutationFn: ({ id, active }) => dataApi.updateService(id, { active }),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (updateError) => toast.error(getApiErrorMessage(updateError, "Unable to update service.")),
  });

  function addService(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createService.mutate({
      name: data.get("name").trim(),
      category: data.get("category").trim() || "General",
      durationMin: Number(data.get("duration")),
      pricePaise: Math.round(Number(data.get("price")) * 100),
    });
  }

  return <div className="mx-auto max-w-6xl space-y-6"><div className="flex items-end justify-between"><div><p className="text-sm text-slate-500">Manage your services and prices</p><h1 className="mt-1 text-2xl font-bold">Services</h1></div><button onClick={() => setShowForm((value) => !value)} className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={17}/>Add service</button></div>
    {showForm && <form onSubmit={addService} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"><input name="name" required minLength="2" placeholder="Service or class name" className="rounded-lg border px-3 py-2"/><input name="category" placeholder="Category" className="rounded-lg border px-3 py-2"/><input name="duration" required min="5" type="number" placeholder="Minutes" className="rounded-lg border px-3 py-2"/><input name="price" required min="0" step="0.01" type="number" placeholder="Price (INR)" className="rounded-lg border px-3 py-2"/><button disabled={createService.isPending} className="rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white disabled:opacity-60">{createService.isPending ? "Saving..." : "Save"}</button></form>}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><div className="min-w-[700px]"><div className="grid grid-cols-[2fr_1fr_1fr_1fr_100px] gap-4 border-b px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400"><span>Service</span><span>Category</span><span>Duration</span><span>Price</span><span>Status</span></div>
      {isLoading && <p className="p-8 text-center text-sm text-slate-500">Loading services...</p>}
      {isError && <div className="p-8 text-center"><p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load services.")}</p><button onClick={() => refetch()} className="mt-3 text-sm font-semibold text-violet-700">Try again</button></div>}
      {!isLoading && !isError && services.map((service) => <div key={service.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_100px] items-center gap-4 border-b px-5 py-4 text-sm last:border-0"><div><p className="font-semibold">{service.name}</p></div><span className="text-slate-600">{service.category || "—"}</span><span className="flex items-center gap-1 text-slate-600"><Clock size={14}/>{service.durationMin} min</span><span className="font-semibold">{formatMoney(service.pricePaise, business?.currency || "INR")}</span><button disabled={updateService.isPending} onClick={() => updateService.mutate({ id: service.id, active: !service.active })} className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold disabled:opacity-60 ${service.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{service.active ? "Active" : "Paused"}</button></div>)}
      {!isLoading && !isError && !services.length && <p className="p-10 text-center text-sm text-slate-500">No services yet. Add a service to accept bookings.</p>}
    </div></div></div>;
}
