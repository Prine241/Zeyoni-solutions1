import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, Mail, Phone, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, toBusinessTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadCsv } from "@/lib/csv";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();
  const { data: customers = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["customers", search],
    queryFn: () => dataApi.getCustomers(search ? { search } : undefined),
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const createCustomer = useMutation({
    mutationFn: dataApi.createCustomer,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      toast.success("Customer added.");
      setShowForm(false);
    },
    onError: (createError) => toast.error(getApiErrorMessage(createError, "Unable to add customer.")),
  });

  function addCustomer(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createCustomer.mutate({
      name: data.get("name").trim(),
      email: data.get("email").trim(),
      phone: data.get("phone").trim(),
    });
  }

  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const exportCustomers = () => downloadCsv(
    `zeyoni-customers-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Name", "Email", "Phone", "Visits", "Total spent", "Last visit"],
    customers.map((customer) => [
      customer.name,
      customer.email,
      customer.phone || "",
      customer.visits,
      (customer.spentPaise / 100).toFixed(2),
      customer.lastVisitAt ? toBusinessTime(customer.lastVisitAt, timezone).toFormat("yyyy-LL-dd") : "",
    ]),
  );

  return <div className="mx-auto max-w-6xl space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Customer directory</p><h1 className="mt-1 text-2xl font-bold">Customers</h1></div><div className="flex flex-wrap gap-2"><button onClick={exportCustomers} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ArrowDownToLine size={17}/>Export CSV</button><button onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={17}/>Add customer</button></div></div>
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3"><Search size={17} className="text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers..." className="w-full py-3 outline-none"/></div>
    {showForm && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"><form onSubmit={addCustomer} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Add customer</h2><button type="button" aria-label="Close dialog" onClick={() => setShowForm(false)}><X size={18}/></button></div><label className="block text-sm font-medium">Name<input required minLength="2" name="name" className="mt-1 w-full rounded-lg border px-3 py-2.5"/></label><label className="block text-sm font-medium">Email<input required type="email" name="email" className="mt-1 w-full rounded-lg border px-3 py-2.5"/></label><label className="block text-sm font-medium">Phone<input required minLength="7" name="phone" className="mt-1 w-full rounded-lg border px-3 py-2.5"/></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button disabled={createCustomer.isPending} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{createCustomer.isPending ? "Saving..." : "Save customer"}</button></div></form></div>}
    {isLoading && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Loading customers...</p>}
    {isError && <div className="rounded-xl border bg-white p-8 text-center"><p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load customers.")}</p><button onClick={() => refetch()} className="mt-3 text-sm font-semibold text-violet-700">Try again</button></div>}
    {!isLoading && !isError && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{customers.map((customer) => <Link key={customer.id} to={`/customers/${customer.id}`} className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-sm transition hover:border-violet-300 hover:shadow-md"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-full bg-violet-100 font-bold text-violet-700">{customer.name.split(" ").map((name) => name[0]).join("")}</div><div><h2 className="font-semibold">{customer.name}</h2><p className="text-xs text-slate-500">Customer profile</p></div></div><div className="mt-5 space-y-2 text-sm text-slate-600"><p className="flex items-center gap-2"><Mail size={14}/>{customer.email}</p><p className="flex items-center gap-2"><Phone size={14}/>{customer.phone || "No phone recorded"}</p></div><div className="mt-5 grid grid-cols-3 border-t pt-4 text-center"><div><p className="text-xs text-slate-500">Visits</p><p className="mt-1 font-bold">{customer.visits}</p></div><div><p className="text-xs text-slate-500">Spent</p><p className="mt-1 font-bold">{formatMoney(customer.spentPaise, business?.currency || "INR")}</p></div><div><p className="text-xs text-slate-500">Last visit</p><p className="mt-1 text-xs font-semibold">{customer.lastVisitAt ? toBusinessTime(customer.lastVisitAt, timezone).toFormat("dd LLL yyyy") : "—"}</p></div></div></Link>)}</div>}
    {!isLoading && !isError && !customers.length && <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">{search ? "No customers match your search." : "No customers yet. Customers will appear here after their first booking."}</div>}
  </div>;
}
