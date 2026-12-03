import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, CalendarDays, DollarSign, TrendingUp, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { formatMoney } from "@/lib/money";
import { downloadCsv } from "@/lib/csv";

export default function ReportsPage() {
  const [range, setRange] = useState("monthly");
  const { data: report, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", range],
    queryFn: () => dataApi.getReports({ range }),
  });
  const { data: services, isError: servicesError, error: servicesQueryError } = useQuery({
    queryKey: ["services"],
    queryFn: dataApi.getServices,
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const currency = business?.currency || "INR";

  if (isLoading) return <p className="text-sm text-slate-500">Loading reports...</p>;
  if (isError) return <div className="rounded-xl border border-rose-200 bg-white p-8 text-center"><h1 className="font-semibold">Reports unavailable</h1><p className="mt-2 text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load reports.")}</p><button onClick={() => refetch()} className="mt-4 text-sm font-semibold text-violet-700">Try again</button></div>;

  const { metrics, revenueSeries, servicePerformance } = report;
  const cards = [
    [DollarSign, "Revenue", formatMoney(metrics.revenuePaise, currency), "From recorded appointments"],
    [CalendarDays, "Appointments", metrics.appointmentsCount, `${metrics.activeAppointments} active`],
    [Users, "Unique customers", metrics.uniqueCustomers, "In this period"],
    [TrendingUp, "Service options", servicesError ? "—" : services?.filter((service) => service.active).length ?? "…", "Currently available"],
  ];
  const exportReport = () => downloadCsv(
    `zeyoni-report-${range}-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Section", "Item", "Count", `Revenue (${currency})`],
    [
      ["Summary", "Appointments", metrics.appointmentsCount, ""],
      ["Summary", "Active appointments", metrics.activeAppointments, ""],
      ["Summary", "Unique customers", metrics.uniqueCustomers, ""],
      ["Summary", "Total revenue", "", (metrics.revenuePaise / 100).toFixed(2)],
      ...revenueSeries.map((period) => ["Revenue by period", period.label, "", (period.revenuePaise / 100).toFixed(2)]),
      ...servicePerformance.map((service) => ["Service performance", service.name, service.count, (service.revenuePaise / 100).toFixed(2)]),
    ],
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Performance insights</p><h1 className="mt-1 text-2xl font-bold">Reports</h1></div><div className="flex flex-wrap items-center gap-3"><label className="text-sm font-medium text-slate-600">View range<select value={range} onChange={(event) => setRange(event.target.value)} className="ml-2 rounded-lg border border-slate-200 bg-white px-3 py-2"><option value="monthly">Last 12 months</option><option value="weekly">Last 7 days</option></select></label><button onClick={exportReport} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ArrowDownToLine size={17}/>Export CSV</button></div></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([Icon, label, value, note]) => <article key={label} className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-sm"><Icon size={20} className="text-violet-700"/><p className="mt-5 text-2xl font-bold">{value}</p><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-xs font-medium text-slate-500">{note}</p></article>)}</div>
      {servicesError && <p className="text-xs text-rose-700">{getApiErrorMessage(servicesQueryError, "Unable to load service count.")}</p>}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-sm"><div className="mb-5"><h2 className="font-semibold">Revenue overview</h2><p className="mt-1 text-sm text-slate-500">{range === "weekly" ? "Daily revenue for the last 7 days" : "Monthly revenue over the last 12 months"}</p></div><div className="h-72 w-full">{revenueSeries.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={revenueSeries} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false}/><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }}/><YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} tickFormatter={(value) => formatMoney(value, currency)} width={78}/><Tooltip formatter={(value) => formatMoney(value, currency)} labelStyle={{ color: "#0f172a" }} contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0" }}/><Bar dataKey="revenuePaise" name="Revenue" fill="#7c3aed" radius={[6, 6, 0, 0]} maxBarSize={42}/></BarChart></ResponsiveContainer> : <div className="grid h-full place-items-center text-center text-sm text-slate-500">No revenue recorded for this period.</div>}</div></section>
        <section className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-sm">
          <h2 className="font-semibold">Services & classes</h2>
          <p className="mt-1 text-sm text-slate-500">Bookings by service</p>
          <div className="mt-5 space-y-4">
            {servicePerformance.map((service) => {
              const maxCount = Math.max(...servicePerformance.map((item) => item.count), 1);
              const width = Math.max(5, (service.count / maxCount) * 100);
              return (
                <div key={service.name}>
                  <div className="flex justify-between gap-2 text-sm"><span className="truncate text-slate-600">{service.name}</span><span className="shrink-0 font-semibold">{service.count} · {formatMoney(service.revenuePaise, currency)}</span></div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${width}%` }}/></div>
                </div>
              );
            })}
          </div>
          {!servicePerformance.length && <p className="mt-5 text-sm text-slate-500">No bookings recorded in this period.</p>}
        </section>
      </div>
    </div>
  );
}
