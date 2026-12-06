import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpRight, CalendarDays, Clock, DollarSign, RefreshCw, TrendingUp, Users } from "lucide-react";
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
  const [todayTimestamp] = useState(() => Date.now());
  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["dashboard"],
    queryFn: dataApi.getDashboard,
  });

  if (isLoading) {
    return (
      <section className="dashboard-loading-card mx-auto max-w-7xl" aria-live="polite" aria-busy="true">
        <span className="dashboard-loading-mark" aria-hidden="true"><span /></span>
        <p className="mt-5 text-sm font-semibold text-slate-800">Preparing your dashboard</p>
        <p className="mt-1 text-sm text-slate-500">Loading your latest business activity…</p>
        <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
          {[0, 1, 2, 3].map((item) => <span key={item} className="dashboard-skeleton h-24 rounded-2xl" />)}
        </div>
      </section>
    );
  }
  if (isError) {
    return (
      <section className="dashboard-error-card mx-auto max-w-7xl" role="alert">
        <div className="dashboard-error-icon"><TrendingUp size={22} /></div>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Workspace connection</p>
        <h1 className="mt-2 text-2xl font-bold">Dashboard temporarily unavailable</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">{getApiErrorMessage(error, "Unable to load your business overview. Please try again.")}</p>
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="dashboard-retry-button mt-6">
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          {isFetching ? "Reconnecting…" : "Try again"}
        </button>
        <p className="mt-4 text-xs text-slate-400">Your business data is unchanged. The page will refresh when the service is available.</p>
      </section>
    );
  }

  const { business, metrics, appointments } = data;
  const isFitness = business?.industry === "fitness";
  const heroImage = industryImages[business?.industry] || industryImages.other;
  const appointmentTerm = isFitness ? "sessions" : "appointments";
  const customerTerm = isFitness ? "members" : "customers";
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const todayLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(todayTimestamp);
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
    <div className="dashboard-page mx-auto max-w-7xl space-y-6">
      <CreateAppointmentDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      <section className="dashboard-hero relative isolate min-h-[310px] overflow-hidden rounded-[28px] bg-slate-900 shadow-lg">
        <img src={heroImage.src} alt={heroImage.alt} className="absolute inset-0 -z-20 h-full w-full object-cover"/>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#111027]/95 via-[#17152e]/75 to-[#211b43]/15"/>
        <div className="dashboard-hero-content flex min-h-[310px] flex-col justify-between gap-8 p-6 text-white sm:p-9 lg:p-10">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-violet-100 backdrop-blur-sm"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> BUSINESS OVERVIEW</p>
            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{business?.name || "Business overview"}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-200 sm:text-base">Your day at a glance: bookings, revenue, and the people who keep your business moving.</p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <p className="dashboard-hero-date inline-flex items-center gap-2 text-xs text-slate-200"><CalendarDays size={15}/>{todayLabel}</p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <button type="button" onClick={exportSnapshot} className="dashboard-action-button dashboard-action-secondary flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"><ArrowDownToLine size={17}/>Download overview</button>
              <button type="button" onClick={() => setDialogOpen(true)} className="dashboard-action-button dashboard-action-primary rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-violet-50">+ New {isFitness ? "session" : "appointment"}</button>
            </div>
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="dashboard-stat-card rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className={`grid h-11 w-11 place-items-center rounded-2xl ${color}`}><Icon size={20}/></div>
            <p className="mt-5 text-2xl font-bold tracking-tight">{value}</p><p className="mt-1 text-sm text-slate-500">{label}</p>
          </article>
        ))}
      </section>
      <section className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="dashboard-panel overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">Schedule</p><h2 className="mt-1 font-semibold">Today's {appointmentTerm}</h2></div><Link to="/calendar" className="text-sm font-semibold text-violet-700 hover:underline">View calendar</Link></div>
          {appointments.length ? <div className="divide-y">
            {appointments.map((appointment) => (
              <div key={appointment.id} className="grid min-w-0 grid-cols-[58px_minmax(0,1fr)] items-center gap-3 px-4 py-4 text-sm sm:grid-cols-[68px_minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:px-5">
                <span className="font-semibold text-violet-700">{formatTime(appointment.startAt, timezone)}</span>
                <div className="min-w-0"><p className="truncate font-medium">{appointment.customerName}</p><p className="truncate text-xs text-slate-500">{appointment.serviceName}</p></div>
                <p className="col-start-2 truncate text-xs text-slate-500 sm:col-start-auto sm:text-sm sm:text-slate-600">{appointment.staffName}</p>
                <span className="col-start-2 justify-self-start rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold capitalize text-violet-700 sm:col-start-auto sm:text-xs">{appointment.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div> : <div className="p-8 text-center"><p className="font-medium">Nothing scheduled today</p><p className="mt-1 text-sm text-slate-500">Your appointments will appear here when customers book.</p></div>}
        </div>
        <div className="dashboard-panel rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">At a glance</p><h2 className="mt-1 font-semibold">Quick overview</h2><p className="mt-1 text-sm text-slate-500">A live snapshot of your business</p><div className="mt-5 space-y-5">{[
          ["Available services", metrics.activeServicesCount],
          ["Team members", metrics.staffCount],
          ["Bookings today", metrics.appointmentsToday],
        ].map(([label, value]) => <div key={label} className="flex items-center justify-between border-b border-slate-100 pb-4 last:border-0"><span className="flex items-center gap-2 text-sm text-slate-600"><Clock size={16}/>{label}</span><span className="font-semibold">{value}</span></div>)}</div><Link to="/appointments" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-violet-700">Manage bookings <ArrowUpRight size={15}/></Link>
        </div>
      </section>
    </div>
  );
}
