import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Check, ChevronRight, Clock3, Menu, ShieldCheck, Sparkles, Users, X } from "lucide-react";

export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="home-shell relative min-h-screen overflow-x-clip text-slate-950">
      <div className="home-grid" />
      <nav className="home-nav sticky top-0 z-30" aria-label="Main navigation">
        <div className="home-nav-inner relative mx-auto flex h-[72px] max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="group flex shrink-0 items-center gap-2.5" aria-label="Zeyoni home">
            <span className="home-nav-mark grid h-9 w-9 place-items-center rounded-xl text-sm font-black text-white">Z</span>
            <span className="text-lg font-bold tracking-[-0.04em] text-slate-900">Zeyoni</span>
          </Link>
          <div className="hidden items-center gap-8 md:flex">
            <a href="#features" className="home-nav-link text-sm font-medium text-slate-600 transition hover:text-[#6241e7]">Features</a>
            <a href="#experience" className="home-nav-link text-sm font-medium text-slate-600 transition hover:text-[#6241e7]">Experience</a>
          </div>
          <div className="hidden items-center gap-5 md:flex">
            <Link to="/login" className="text-sm font-semibold text-slate-600 transition hover:text-[#6241e7]">Sign in</Link>
            <Link to="/register" className="home-nav-cta group inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition">
              Get started <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          <button type="button" onClick={() => setMenuOpen((value) => !value)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-violet-200 hover:text-[#6241e7] md:hidden" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="home-mobile-menu">
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          {menuOpen && (
            <div id="home-mobile-menu" className="home-mobile-menu absolute left-5 right-5 top-[calc(100%+0.5rem)] rounded-2xl p-2 md:hidden">
              <a href="#features" onClick={() => setMenuOpen(false)} className="block rounded-xl px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-violet-50 hover:text-[#6241e7]">Features</a>
              <a href="#experience" onClick={() => setMenuOpen(false)} className="block rounded-xl px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-violet-50 hover:text-[#6241e7]">Experience</a>
              <div className="my-1 border-t border-slate-100" />
              <div className="grid grid-cols-2 gap-2 p-1">
                <Link to="/login" onClick={() => setMenuOpen(false)} className="flex min-h-11 items-center justify-center rounded-xl border border-slate-200 text-sm font-semibold text-slate-700">Sign in</Link>
                <Link to="/register" onClick={() => setMenuOpen(false)} className="home-nav-cta flex min-h-11 items-center justify-center gap-1 rounded-xl text-sm font-semibold text-white">Get started <ArrowRight size={15} /></Link>
              </div>
            </div>
          )}
        </div>
      </nav>

      <section className="relative z-10 mx-auto grid max-w-[1180px] items-center gap-12 px-5 pb-16 pt-10 sm:px-8 lg:min-h-[720px] lg:grid-cols-[0.92fr_1.08fr] lg:pb-24 lg:pt-12">
        <div className="relative z-20 max-w-[610px]">
          <div className="home-enter inline-flex items-center gap-2 rounded-full border border-violet-200/70 bg-white/75 px-3 py-2 text-xs font-bold text-[#6241e7] shadow-sm backdrop-blur-xl">
            <Sparkles size={14} /> The new standard for bookings
          </div>
          <h1 className="home-enter home-delay-one mt-7 text-[48px] font-semibold leading-[0.98] tracking-[-0.055em] sm:text-[68px] lg:text-[78px]">
            Make every booking feel <span className="home-gradient-text">effortless.</span>
          </h1>
          <p className="home-enter home-delay-two mt-7 max-w-[520px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
            Zeyoni brings appointments, clients, staff, and business insights into one premium workspace built to help you grow.
          </p>
          <div className="home-enter home-delay-three mt-9 flex flex-col gap-3 sm:flex-row">
            <Link to="/register" className="group flex h-14 items-center justify-center gap-3 rounded-full bg-[#6241e7] px-7 text-sm font-bold text-white shadow-[0_16px_38px_rgba(98,65,231,.28)] transition duration-300 hover:-translate-y-1 hover:bg-[#5233d1]">
              Create free account <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </Link>
            <Link to="/login" className="flex h-14 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-bold text-slate-800 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-slate-300">
              Sign in
            </Link>
          </div>
          <div className="home-enter home-delay-four mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
            {["No setup call", "Easy to start", "Secure workspace"].map((item) => (
              <span key={item} className="flex items-center gap-1.5"><Check size={13} className="text-[#6241e7]" /> {item}</span>
            ))}
          </div>
        </div>

        <div id="experience" className="home-enter home-delay-two relative mx-auto w-full max-w-[600px] lg:mx-0 lg:ml-auto">
          <div className="home-orbit home-orbit-one" />
          <div className="home-orbit home-orbit-two" />
          <div className="relative rounded-[34px] border border-white/90 bg-white/58 p-3 shadow-[0_36px_100px_rgba(57,45,120,.18)] backdrop-blur-2xl sm:p-4">
            <div className="overflow-hidden rounded-[26px] border border-slate-200/80 bg-[#fbfbfe]">
              <div className="flex h-14 items-center justify-between border-b border-slate-200/80 bg-white px-5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#17152b] text-xs font-black text-white">Z</span>
                  <div><p className="text-xs font-bold">Zeyoni Studio</p><p className="text-[10px] text-slate-400">Workspace preview</p></div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">DEMO</span>
                  <div className="flex -space-x-2">
                    {["AM", "RK", "SJ"].map((initial, index) => (
                      <span key={initial} className={`grid h-7 w-7 place-items-center rounded-full border-2 border-white text-[9px] font-bold ${["bg-violet-100 text-violet-700", "bg-rose-100 text-rose-700", "bg-emerald-100 text-emerald-700"][index]}`}>{initial}</span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="grid grid-cols-3 gap-2.5">
                  {[["Bookings", "24", "+18%"], ["Revenue", "₹8.4k", "+12%"], ["Customers", "1.2k", "+9%"]].map(([label, value, change]) => (
                    <div key={label} className="rounded-2xl border border-slate-200/70 bg-white p-3 sm:p-4">
                      <p className="text-[10px] font-semibold text-slate-400 sm:text-xs">{label}</p>
                      <p className="mt-2 text-lg font-bold sm:text-2xl">{value}</p>
                      <p className="mt-1 text-[9px] font-bold text-emerald-600 sm:text-[10px]">{change}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_150px]">
                  <div className="rounded-2xl border border-slate-200/70 bg-white p-4">
                    <div className="flex items-center justify-between"><p className="text-xs font-bold">Weekly appointments</p><span className="text-[10px] text-slate-400">This week</span></div>
                    <div className="mt-5 flex h-28 items-end gap-2">
                      {[42, 58, 48, 76, 64, 88, 72].map((height, index) => (
                        <span key={index} className="block flex-1 overflow-hidden rounded-t-md bg-violet-100" style={{ height: `${height}%`, animationDelay: `${index * 90}ms` }}>
                          <span className="block h-full rounded-t-md bg-gradient-to-t from-[#6241e7] to-[#9d8cff] opacity-90" />
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="hidden rounded-2xl border border-slate-200/70 bg-[#17152b] p-4 text-white sm:block">
                    <div className="flex items-center justify-between"><Clock3 size={15} className="text-violet-300" /><span className="rounded-full bg-white/10 px-2 py-1 text-[9px]">Next</span></div>
                    <p className="mt-7 text-sm font-bold">Face & Glow</p>
                    <p className="mt-1 text-[10px] text-white/55">11:30 AM · 60 min</p>
                    <div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-3"><span className="grid h-7 w-7 place-items-center rounded-full bg-violet-300/20 text-[9px]">AR</span><span className="text-[10px] text-white/70">Avery Ross</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="relative z-10 border-t border-slate-200/70 bg-white/55 px-5 py-14 backdrop-blur-xl sm:px-8">
        <div className="mx-auto max-w-[1180px]">
          <div className="mx-auto mb-9 max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#6241e7]">Thoughtfully connected</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-4xl">Your day, in better balance.</h2>
            <p className="mt-3 text-sm leading-6 text-slate-500 sm:text-base">The essentials for running a service business, brought together in one clear space.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
          {[
            [CalendarDays, "Appointments", "Plan every service, client, and staff member with confidence."],
            [Users, "Customers", "Keep client details and history close, organized, and easy to find."],
            [ShieldCheck, "One secure workspace", "Give your team the access they need in a calm shared system."],
          ].map(([Icon, title, copy]) => (
            <div key={title} className="group rounded-[24px] border border-slate-200/70 bg-white/80 p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(48,39,94,.09)]">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-violet-50 text-[#6241e7] transition group-hover:bg-[#6241e7] group-hover:text-white"><Icon size={20} /></span>
              <div className="mt-5 flex items-center justify-between"><h2 className="font-bold">{title}</h2><ChevronRight size={17} className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-[#6241e7]" /></div>
              <p className="mt-2 text-sm leading-6 text-slate-500">{copy}</p>
            </div>
          ))}
          </div>
        </div>
      </section>

      <section className="relative z-10 overflow-hidden px-5 py-20 sm:px-8 lg:py-28">
        <div className="home-section-glow" />
        <div className="relative mx-auto max-w-[1180px]">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
            <div className="max-w-xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#6241e7]">A smoother rhythm</p>
              <h2 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-0.045em] text-slate-950 sm:text-5xl">Less juggling.<br />More room to grow.</h2>
            </div>
            <p className="max-w-xl text-base leading-7 text-slate-600 lg:justify-self-end">
              From a client’s first booking to your end-of-day overview, keep the moving parts of your business connected.
            </p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              [CalendarDays, "01", "Make booking simple", "Give clients a clear way to find your services and request an appointment."],
              [Users, "02", "Keep your team aligned", "Bring appointments, staff, and customer details into the same workflow."],
              [ShieldCheck, "03", "Stay on top of the day", "Use one workspace to check schedules, manage your business, and see what’s next."],
            ].map(([Icon, number, title, copy]) => (
              <article key={number} className="home-flow-card group relative overflow-hidden rounded-[26px] border border-white/80 bg-white/75 p-6 shadow-[0_16px_50px_rgba(47,39,89,.06)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_60px_rgba(47,39,89,.11)] sm:p-7">
                <div className="flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-50 text-[#6241e7] transition group-hover:bg-[#6241e7] group-hover:text-white"><Icon size={21} /></span>
                  <span className="font-mono text-xs font-semibold tracking-[0.18em] text-slate-300">{number}</span>
                </div>
                <h3 className="mt-7 text-lg font-bold tracking-tight text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{copy}</p>
                <div className="mt-6 h-px bg-gradient-to-r from-violet-200 via-slate-100 to-transparent" />
                <p className="mt-4 text-xs font-semibold text-[#6241e7]">One connected workspace</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative z-10 px-5 pb-20 sm:px-8 lg:pb-28">
        <div className="home-business-panel relative mx-auto max-w-[1180px] overflow-hidden rounded-[32px] px-6 py-10 text-white shadow-[0_30px_90px_rgba(27,22,64,.18)] sm:px-10 sm:py-12 lg:px-14 lg:py-14">
          <div className="home-business-glow" />
          <div className="relative grid gap-9 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-200">Made to fit your work</p>
              <h2 className="mt-4 max-w-md text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-4xl">Your business has its own rhythm. Your tools should too.</h2>
              <p className="mt-4 max-w-md text-sm leading-6 text-white/65">Start with the business type that best describes your work. Set up your workspace around the services you offer.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                [Sparkles, "Beauty", "Bookings for your services"],
                [ShieldCheck, "Clinic", "A clear view of your schedule"],
                [CalendarDays, "Fitness", "Sessions and appointments"],
                [Users, "Other services", "Your clients, all in one place"],
              ].map(([Icon, title, copy]) => (
                <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-xl transition duration-300 hover:border-white/20 hover:bg-white/[0.11] sm:p-5">
                  <Icon size={18} className="text-violet-200" />
                  <h3 className="mt-4 text-sm font-bold">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-white/55">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="relative z-10 px-5 pb-16 sm:px-8">
        <div className="home-cta-panel mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-7 rounded-[30px] border border-violet-100/80 px-6 py-9 sm:px-10 sm:py-11 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#6241e7]">Your next chapter starts here</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-4xl">Ready for a more effortless day?</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">Create your workspace and bring your bookings together.</p>
          </div>
          <Link to="/register" className="group inline-flex min-h-13 shrink-0 items-center justify-center gap-2 rounded-full bg-[#6241e7] px-6 py-3.5 text-sm font-bold text-white shadow-[0_14px_32px_rgba(98,65,231,.24)] transition duration-300 hover:-translate-y-0.5 hover:bg-[#5233d1]">
            Get started <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>

      <footer className="relative z-10 border-t border-slate-200/70 bg-white/50 px-5 py-7 sm:px-8">
        <div className="mx-auto flex max-w-[1180px] flex-col items-center justify-between gap-4 text-sm sm:flex-row">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-slate-800">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#17152b] text-xs font-black text-white">Z</span>
            Zeyoni
          </Link>
          <p className="text-xs text-slate-400">A clearer way to run your service business.</p>
          <div className="flex items-center gap-5 text-xs font-semibold text-slate-500">
            <Link to="/login" className="transition hover:text-[#6241e7]">Sign in</Link>
            <Link to="/register" className="transition hover:text-[#6241e7]">Create account</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
