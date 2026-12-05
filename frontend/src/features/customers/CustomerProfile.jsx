import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Mail, Phone } from "lucide-react";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, toBusinessTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

function passPeriod(pass, timezone) {
  if (!pass.startsAt || !pass.expiresAt) return null;
  return `${toBusinessTime(pass.startsAt, timezone).toFormat("dd LLL yyyy, h:mm a")} to ${toBusinessTime(pass.expiresAt, timezone).toFormat("dd LLL yyyy, h:mm a")}`;
}

export default function CustomerProfile() {
  const { customerId } = useParams();
  const { data: customer, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["customer", customerId],
    queryFn: () => dataApi.getCustomer(customerId),
  });
  const {
    data: appointments,
    isLoading: appointmentsLoading,
    isError: appointmentsError,
    error: appointmentsQueryError,
  } = useQuery({
    queryKey: ["appointments"],
    queryFn: () => dataApi.getAppointments(),
  });
  const { data: business } = useQuery({
    queryKey: ["business"],
    queryFn: dataApi.getBusiness,
  });
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const history = (appointments || [])
    .filter((appointment) => appointment.customerId === customerId)
    .sort((a, b) => b.startAt.localeCompare(a.startAt));

  if (isLoading) return <p className="text-sm text-slate-500">Loading customer profile...</p>;
  if (isError) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold">Customer unavailable</h1>
        <p className="mt-2 text-sm text-rose-700">
          {getApiErrorMessage(error, "Unable to load this customer.")}
        </p>
        <button onClick={() => refetch()} className="mt-4 font-semibold text-violet-700">
          Try again
        </button>
      </div>
    );
  }
  if (!customer?.id) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold">Customer not found</h1>
        <p className="mt-2 text-sm text-slate-500">This customer may have been removed.</p>
        <Link to="/customers" className="mt-5 inline-block font-semibold text-violet-700">
          Back to customers
        </Link>
      </div>
    );
  }

  const passes = customer.fitnessPassHistory || [];
  const currentPass = customer.fitnessPass;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to="/customers" className="flex items-center gap-2 text-sm font-semibold text-violet-700">
        <ArrowLeft size={16} />
        Back to customers
      </Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-violet-100 text-xl font-bold text-violet-700">
            {customer.name.split(" ").map((name) => name[0]).join("")}
          </div>
          <h1 className="mt-4 text-xl font-bold">{customer.name}</h1>
          <p className="text-sm text-slate-500">Customer #{customer.id}</p>
          <div className="mt-6 space-y-3 text-left text-sm">
            <p className="flex items-center gap-2"><Mail size={15} />{customer.email}</p>
            <p className="flex items-center gap-2">
              <Phone size={15} />{customer.phone || "No phone recorded"}
            </p>
          </div>
          {currentPass && (
            <div className="mt-6 rounded-xl border border-violet-100 bg-violet-50 p-4 text-left">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-violet-950">Fitness pass</h2>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${
                  currentPass.status === "active"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-200 text-slate-600"
                }`}>
                  {currentPass.status.replaceAll("_", " ")}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {currentPass.serviceName || "30-day access"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Fee: {formatMoney(currentPass.pricePaise, business?.currency || "INR")}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Attendance: {currentPass.attendedSessions} completed / {currentPass.bookedSessions} booked
              </p>
              {currentPass.status === "pending_payment" ? (
                <p className="mt-1 text-xs text-amber-700">
                  Mark the purchase appointment Completed and record full payment to activate this pass.
                </p>
              ) : currentPass.expiresAt ? (
                <p className="mt-1 text-xs text-slate-600">
                  Valid until {toBusinessTime(currentPass.expiresAt, timezone).toFormat("dd LLL yyyy, h:mm a")}
                </p>
              ) : null}
            </div>
          )}
          {passes.length > 0 && (
            <div className="mt-6 text-left">
              <h2 className="font-semibold text-slate-900">Pass history</h2>
              <div className="mt-3 space-y-3">
                {passes.map((pass) => (
                  <div key={pass.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">
                        {pass.serviceName || "30-day access"}
                      </p>
                      <span className="text-xs capitalize text-slate-500">
                        {pass.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {pass.attendedSessions} completed / {pass.bookedSessions} booked
                    </p>
                    {passPeriod(pass, timezone) && (
                      <p className="mt-1 text-xs text-slate-500">{passPeriod(pass, timezone)}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
        <section className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Total visits</p>
              <p className="mt-2 text-2xl font-bold">{customer.visits}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Lifetime value</p>
              <p className="mt-2 text-2xl font-bold">
                {formatMoney(customer.spentPaise, business?.currency || "INR")}
              </p>
            </article>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b px-5 py-4">
              <h2 className="font-semibold">Appointment history</h2>
            </div>
            {appointmentsLoading ? (
              <p className="p-6 text-sm text-slate-500">Loading appointment history...</p>
            ) : appointmentsError ? (
              <p className="p-6 text-sm text-rose-700">
                {getApiErrorMessage(appointmentsQueryError, "Unable to load appointment history.")}
              </p>
            ) : history.length ? history.map((appointment) => (
              <div
                key={appointment.id}
                className="grid grid-cols-[1fr_1.2fr_1fr_100px] items-center gap-3 border-b px-5 py-4 text-sm last:border-0"
              >
                <p className="flex items-center gap-2">
                  <CalendarDays size={14} />
                  {toBusinessTime(appointment.startAt, timezone).toFormat("dd LLL yyyy")}
                </p>
                <p>{appointment.serviceName}</p>
                <p className="text-slate-600">{appointment.staffName}</p>
                <span className="w-fit rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold capitalize text-emerald-700">
                  {appointment.status.replaceAll("_", " ")}
                </span>
              </div>
            )) : (
              <p className="p-6 text-sm text-slate-500">No appointments recorded yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
