import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, LayoutDashboard, Users, Scissors, UserRound, BarChart3, Settings, CreditCard, LogOut, Menu, CalendarCheck, ClipboardPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { api } from "@/lib/api";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE } from "@/lib/dates";
import { useAuthStore } from "@/store/auth.store";
import { businessOptions } from "@/store/business.store";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/appointments", label: "Appointments", icon: CalendarCheck },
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
  const [signingOut, setSigningOut] = useState(false);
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
  const activePage = visibleNavItems.find((item) =>
    item.to === pathname || (item.to === "/customers" && pathname.startsWith("/customers/")),
  );
  const initials = (user?.name || "User")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function signOut() {
    if (signingOut) return;

    setSigningOut(true);
    try {
      await api.post("/auth/logout");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to end the server session."));
    } finally {
      logout();
      queryClient.clear();
      navigate("/login", { replace: true });
      setSigningOut(false);
    }
  }

  return (
    <div className="dashboard-shell min-h-screen text-slate-900">
      <aside id="dashboard-navigation" className={`dashboard-sidebar fixed inset-y-0 left-0 z-30 flex w-[276px] flex-col overflow-y-auto p-5 transition-transform duration-300 lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="mb-8 flex items-center justify-between">
          <Link to="/dashboard" onClick={() => setOpen(false)} className="dashboard-brand flex items-center gap-3 rounded-2xl px-2 py-2">
            <BrandLogo inverse />
          </Link>
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="dashboard-sidebar-close grid h-10 w-10 shrink-0 place-items-center rounded-xl lg:hidden">
            <X size={20} />
          </button>
        </div>
        <div className="dashboard-workspace mb-6 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-200/75">{user?.role === "clinician" ? "Workspace" : "Business workspace"}</p>
          <p className="mt-2 truncate text-sm font-semibold text-white">{user?.role === "clinician" ? "Clinical access" : business?.name || "Your business"}</p>
          <p className="mt-1 truncate text-xs text-slate-300">{user?.role === "clinician" ? "Clinic staff" : businessType}</p>
        </div>
        {businessError && <p title={getApiErrorMessage(businessQueryError, "Business data unavailable.")} className="mb-4 rounded-xl border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-100">Business profile unavailable.</p>}
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
        <nav aria-label="Dashboard navigation" className="flex flex-col gap-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage?.to === item.to;
            return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              aria-current={isActive ? "page" : undefined}
              className={`dashboard-nav-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive ? "is-active" : ""}`}
            >
              <Icon size={18} strokeWidth={1.8} />{item.label}
            </Link>
          )})}
        </nav>
        <div className="dashboard-sidebar-footer sticky bottom-0 mt-auto pt-4">
          <button type="button" onClick={signOut} disabled={signingOut} aria-label={signingOut ? "Signing out" : "Sign out"} className="dashboard-signout flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold">
            <span className="dashboard-signout-icon grid h-8 w-8 shrink-0 place-items-center rounded-lg"><LogOut size={17} strokeWidth={2} /></span>
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </aside>
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-20 bg-slate-950/45 backdrop-blur-sm lg:hidden" />}
      <div className="dashboard-main-shell lg:pl-[276px]">
        <header className="dashboard-topbar sticky top-0 z-10 flex min-h-[76px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" aria-label="Open menu" aria-controls="dashboard-navigation" aria-expanded={open} onClick={() => setOpen(true)} className="dashboard-menu-button grid h-10 w-10 shrink-0 place-items-center rounded-xl lg:hidden"><Menu size={20}/></button>
            <Link to="/dashboard" aria-label="Zeyoni dashboard" className="dashboard-mobile-brand lg:hidden"><BrandLogo /></Link>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-semibold text-slate-800">{activePage?.label || "Workspace"}</p>
              <p className="mt-0.5 text-xs text-slate-500">{new Intl.DateTimeFormat("en-IN", { timeZone: timezone, weekday: "long", month: "long", day: "numeric" }).format(now)}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="dashboard-role-badge rounded-full px-3 py-1.5 text-xs font-semibold capitalize">{user?.role || "Team"}</span>
            <div title={user?.name || ""} className="dashboard-avatar grid h-10 w-10 place-items-center rounded-full text-xs font-bold uppercase text-white">{initials}</div>
          </div>
        </header>
        <main className="dashboard-content px-4 py-6 sm:px-6 lg:px-10 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}