import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpRight, CalendarDays, Clock, DollarSign, TrendingUp, Users } from "lucide-react";
import CreateAppointmentDialog from "@/features/appointments/CreateAppointmentDialog";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, formatTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadCsv } from "@/lib/csv";
import beautyImage from "@/assets/dashboard-beauty.jpg";
import clinicImage from "@/assets/dashboard-clinic.jpg";
import fitnessImage from "@/assets/dashboard-fitness.jpg";
import servicesImage from "@/assets/dashboard-services.jpg";

const industryImages = {
  beauty: { src: beautyImage, alt: "Bright, modern beauty studio" },
  clinic: { src: clinicImage, alt: "Healthcare professional in a clinic" },
  fitness: { src: fitnessImage, alt: "Well-equipped fitness studio" },
  other: { src: servicesImage, alt: "Bright, welcoming professional workspace" },
};

export default function DashboardPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["dashboard"],
    queryFn: dataApi.getDashboard,
  });

  if (isLoading) return <p className="text-sm text-slate-500">Loading business overview...</p>;
  if (isError) {
    return <section className="rounded-xl border border-rose-200 bg-white p-6"><h1 className="font-semibold">Dashboard unavailable</h1><p className="mt-2 text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load business data.")}</p><button onClick={() => refetch()} className="mt-4 text-sm font-semibold text-violet-700">Try again</button></section>;
  }

  const { business, metrics, appointments } = data;
  const isFitness = business?.industry === "fitness";
  const heroImage = industryImages[business?.industry] || industryImages.other;
  const appointmentTerm = isFitness ? "sessions" : "appointments";
  const customerTerm = isFitness ? "members" : "customers";
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const exportSnapshot = () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
    downloadCsv(
      `zeyoni-dashboard-${today}.csv`,
      ["Section", "Item", "Value"],
      [
        ["Business", business?.name, ""],
        ["Snapshot", "Date", today],
        ["Metric", `Today's ${appointmentTerm}`, metrics.appointmentsToday],
        ["Metric", "Today's revenue", (metrics.revenueTodayPaise / 100).toFixed(2)],
        ["Metric", `Total ${customerTerm}`, metrics.customersCount],
        ["Metric", "Services offered", metrics.activeServicesCount],
        ["Metric", "Team members", metrics.staffCount],
        ...appointments.map((appointment) => [
          "Today's appointment",
          `${appointment.customerName} - ${appointment.serviceName}`,
          `${formatTime(appointment.startAt, timezone)} · ${appointment.status.replaceAll("_", " ")}`,
        ]),
      ],
    );
  };
  const stats = [
    { label: `Today's ${appointmentTerm}`, value: metrics.appointmentsToday, icon: CalendarDays, color: "bg-violet-100 text-violet-700" },
    { label: "Today's revenue", value: formatMoney(metrics.revenueTodayPaise, business?.currency || "INR"), icon: DollarSign, color: "bg-emerald-100 text-emerald-700" },
    { label: `Total ${customerTerm}`, value: metrics.customersCount, icon: Users, color: "bg-sky-100 text-sky-700" },
    { label: "Services offered", value: metrics.activeServicesCount, icon: TrendingUp, color: "bg-amber-100 text-amber-700" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <CreateAppointmentDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      <section className="relative isolate min-h-[300px] overflow-hidden rounded-3xl bg-slate-900 shadow-lg">
        <img src={heroImage.src} alt={heroImage.alt} className="absolute inset-0 -z-20 h-full w-full object-cover"/>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/90 via-slate-950/65 to-slate-900/15"/>
        <div className="flex min-h-[300px] flex-col justify-between gap-8 p-7 text-white sm:p-10">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-wide text-violet-200">YOUR BUSINESS, IN FOCUS</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{business?.name || "Business overview"}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-200 sm:text-base">A clear view of today’s bookings, revenue, and the people who make your business thrive.</p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <p className="text-xs text-slate-300">Photo via Unsplash</p>
            <div className="flex flex-wrap gap-3">
              <button onClick={exportSnapshot} className="flex items-center gap-2 rounded-lg border border-white/40 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"><ArrowDownToLine size={17}/>Download overview</button>
              <button onClick={() => setDialogOpen(true)} className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-violet-50">+ New {isFitness ? "session" : "appointment"}</button>
            </div>
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className={`grid h-10 w-10 place-items-center rounded-lg ${color}`}><Icon size={20}/></div>
            <p className="mt-5 text-2xl font-bold">{value}</p><p className="mt-1 text-sm text-slate-500">{label}</p>
          </article>
        ))}
      </section>
      <section className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-sm">
          <div className="flex items-center justify-between border-b px-5 py-4"><h2 className="font-semibold">Today's {appointmentTerm}</h2><Link to="/calendar" className="text-sm font-semibold text-violet-700 hover:underline">View calendar</Link></div>
          {appointments.length ? <div className="divide-y">
            {appointments.map((appointment) => (
              <div key={appointment.id} className="grid grid-cols-[68px_1fr_1fr_auto] items-center gap-3 px-5 py-4 text-sm">
                <span className="font-semibold">{formatTime(appointment.startAt, timezone)}</span>
                <div><p className="font-medium">{appointment.customerName}</p><p className="text-xs text-slate-500">{appointment.serviceName}</p></div>
                <p className="text-slate-600">{appointment.staffName}</p>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">{appointment.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div> : <div className="p-8 text-center"><p className="font-medium">Nothing scheduled today</p><p className="mt-1 text-sm text-slate-500">Your appointments will appear here when customers book.</p></div>}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-sm"><h2 className="font-semibold">Quick overview</h2><p className="mt-1 text-sm text-slate-500">Live business data</p><div className="mt-5 space-y-5">{[
          ["Available services", metrics.activeServicesCount],
          ["Team members", metrics.staffCount],
          ["Bookings today", metrics.appointmentsToday],
        ].map(([label, value]) => <div key={label} className="flex items-center justify-between border-b border-slate-100 pb-4 last:border-0"><span className="flex items-center gap-2 text-sm text-slate-600"><Clock size={16}/>{label}</span><span className="font-semibold">{value}</span></div>)}</div><Link to="/appointments" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-violet-700">Manage bookings <ArrowUpRight size={15}/></Link>
        </div>
      </section>
    </div>
  );
}
