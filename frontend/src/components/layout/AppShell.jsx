import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, LayoutDashboard, Users, Scissors, UserRound, BarChart3, Settings, CreditCard, LogOut, Menu, CalendarCheck, ClipboardPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE } from "@/lib/dates";
import { useAuthStore } from "@/store/auth.store";
import { businessOptions } from "@/store/business.store";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/appointments", label: "Appointments", icon: Scissors },
  { to: "/services", label: "Services", icon: Scissors },
  { to: "/staff", label: "Staff", icon: UserRound },
  { to: "/attendance", label: "Attendance & payroll", icon: CalendarCheck },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { data: business, isError: businessError, error: businessQueryError } = useQuery({
    queryKey: ["business"],
    queryFn: dataApi.getBusiness,
    enabled: user?.role === "owner",
  });
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const businessType = businessOptions.find((option) => option.value === business?.industry)?.label
    || business?.industry
    || "Not set";
  const visibleNavItems = user?.role === "clinician"
    ? [{ to: "/medical-records", label: "Patient records", icon: ClipboardPlus }]
    : [
      ...navItems,
      ...(business?.industry === "clinic"
        ? [{ to: "/medical-records", label: "Patient records", icon: ClipboardPlus }]
        : []),
    ];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function signOut() {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to end the server session."));
    } finally {
      logout();
      queryClient.clear();
      navigate("/login", { replace: true });
    }
  }

  return (
    <div className="min-h-screen text-slate-900">
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 overflow-y-auto border-r border-slate-200 bg-white p-5 pb-20 transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="mb-7 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-violet-700 text-sm font-bold text-white shadow-sm">Z</div><div><p className="font-bold tracking-tight">Zeyoni</p><p className="text-xs text-slate-500">{user?.role === "clinician" ? "Clinic staff" : business?.name || "Your business"}</p></div></div>
        <div className="mb-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{user?.role === "clinician" ? "Workspace" : "Business type"}</p><p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700">{user?.role === "clinician" ? "Clinical access" : businessType}</p></div>
        {businessError && <p title={getApiErrorMessage(businessQueryError, "Business data unavailable.")} className="mb-4 text-xs text-rose-700">Business profile unavailable.</p>}
        <nav className="flex flex-col gap-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                pathname === item.to
                  ? "bg-violet-50 font-semibold text-violet-700"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon size={18} />{item.label}
            </Link>
          )})}
        </nav>
        <button onClick={signOut} className="absolute bottom-5 left-5 flex items-center gap-3 px-3 py-2 text-sm text-slate-500"><LogOut size={18}/>Sign out</button>
      </aside>
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-20 bg-slate-950/20 lg:hidden" />}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 lg:px-8">
          <button onClick={() => setOpen(true)} className="lg:hidden"><Menu size={22}/></button>
          <div className="hidden text-sm text-slate-500 lg:block">{new Intl.DateTimeFormat("en-IN", { timeZone: timezone, weekday: "long", month: "long", day: "numeric" }).format(now)} · {new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now)}</div>
          <div className="ml-auto flex items-center gap-3"><span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold capitalize text-violet-700">{user?.role || "Team"}</span><div title={user?.name || ""} className="grid h-9 w-9 place-items-center rounded-full bg-slate-900 text-xs font-bold uppercase text-white">{(user?.name || "U").split(/\s+/).map((part) => part[0]).join("").slice(0, 2)}</div></div>
        </header>
        <main className="p-5 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}