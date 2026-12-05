import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, CalendarDays, Clock3, Plus, Search, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import CreateAppointmentDialog from "./CreateAppointmentDialog";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, toBusinessTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadCsv } from "@/lib/csv";

const statuses = ["all", "confirmed", "in_progress", "pending", "completed", "cancelled"];

function formatDate(value, timezone, hideMinutes) {
  return toBusinessTime(value, timezone).toFormat(
    hideMinutes ? "dd LLL yyyy, h a" : "dd LLL yyyy, h:mm a",
  );
}

function statusClasses(status) {
  switch (status) {
    case "confirmed":
      return "bg-emerald-100 text-emerald-700";
    case "in_progress":
      return "bg-sky-100 text-sky-700";
    case "completed":
      return "bg-violet-100 text-violet-700";
    case "cancelled":
      return "bg-rose-100 text-rose-700";
    default:
      return "bg-amber-100 text-amber-700";
  }
}

export default function AppointmentsPage() {
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [paymentAppointment, setPaymentAppointment] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState("unpaid");
  const [paymentAmount, setPaymentAmount] = useState("0.00");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const queryClient = useQueryClient();
  const { data: appointments = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["appointments"],
    queryFn: () => dataApi.getAppointments(),
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const updateAppointment = useMutation({
    mutationFn: ({ id, changes }) => dataApi.updateAppointment(id, changes),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["appointments"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      if (variables.isPaymentUpdate) {
        setPaymentAppointment(null);
        toast.success("Payment details saved.");
      }
    },
    onError: (updateError) => toast.error(getApiErrorMessage(updateError, "Unable to update appointment.")),
  });
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const visible = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return appointments
      .filter((appointment) => status === "all" || appointment.status === status)
      .filter((appointment) => (
        `${appointment.customerName || ""} ${appointment.serviceName || ""} ${appointment.staffName || ""}`
          .toLowerCase()
          .includes(normalizedSearch)
      ))
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }, [appointments, search, status]);
  const statusCounts = useMemo(() => appointments.reduce((counts, appointment) => {
    counts[appointment.status] = (counts[appointment.status] || 0) + 1;
    return counts;
  }, { all: appointments.length }), [appointments]);

  useEffect(() => {
    if (!paymentAppointment) return undefined;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !updateAppointment.isPending) setPaymentAppointment(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [paymentAppointment, updateAppointment.isPending]);

  const openPaymentDialog = (appointment) => {
    const currentPaymentStatus = appointment.paymentStatus || (appointment.status === "completed" ? "paid" : "unpaid");
    const amountPaise = currentPaymentStatus === "paid"
      ? appointment.paidAmountPaise ?? appointment.pricePaise
      : appointment.pricePaise;
    setPaymentAppointment(appointment);
    setPaymentStatus(currentPaymentStatus);
    setPaymentAmount((amountPaise / 100).toFixed(2));
    setPaymentMethod(appointment.paymentMethod || "cash");
  };

  const savePayment = (event) => {
    event.preventDefault();
    if (!paymentAppointment) return;

    const amount = paymentStatus === "paid" ? Number(paymentAmount) : 0;
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }

    updateAppointment.mutate({
      id: paymentAppointment.id,
      isPaymentUpdate: true,
      changes: {
        paymentStatus,
        paidAmountPaise: Math.round(amount * 100),
        paymentMethod: paymentStatus === "paid" ? paymentMethod : null,
      },
    });
  };

  const exportAppointments = () => downloadCsv(
    `zeyoni-appointments-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Customer", "Service", "Team member", "Date and time", "Status", "Payment status", "Amount due", "Amount paid", "Payment method"],
    visible.map((appointment) => {
      const currentPaymentStatus = appointment.paymentStatus || (appointment.status === "completed" ? "paid" : "unpaid");
      const paidAmountPaise = appointment.paidAmountPaise ?? (currentPaymentStatus === "paid" ? appointment.pricePaise : 0);
      return [
        appointment.customerName,
        appointment.serviceName,
        appointment.staffName,
        toBusinessTime(appointment.startAt, timezone).toFormat(
          business?.industry === "clinic" ? "yyyy-LL-dd h a" : "yyyy-LL-dd HH:mm",
        ),
        appointment.status.replaceAll("_", " "),
        currentPaymentStatus,
        (appointment.pricePaise / 100).toFixed(2),
        (paidAmountPaise / 100).toFixed(2),
        appointment.paymentMethod || "",
      ];
    }),
  );

  return (
    <div className="appointments-page mx-auto max-w-7xl space-y-5">
      <CreateAppointmentDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />

      {paymentAppointment && (
        <div
          className="appointment-dialog-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain p-3"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !updateAppointment.isPending) setPaymentAppointment(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-title"
            aria-busy={updateAppointment.isPending}
            onSubmit={savePayment}
            className="appointment-dialog my-auto w-full max-w-md rounded-3xl p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="appointment-dialog-kicker text-[11px] font-bold uppercase tracking-[0.16em]">Appointment payment</p>
                <h2 id="payment-title" className="mt-2 text-xl font-bold">Payment details</h2>
              </div>
              <button
                type="button"
                aria-label="Close payment dialog"
                disabled={updateAppointment.isPending}
                onClick={() => setPaymentAppointment(null)}
                className="appointment-dialog-close grid h-10 w-10 shrink-0 place-items-center rounded-xl"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              {paymentAppointment.customerName} · Appointment total {formatMoney(paymentAppointment.pricePaise, business?.currency || "INR")}
            </p>
            <fieldset className="mt-5 space-y-2">
              <legend className="text-sm font-semibold">Has the client paid?</legend>
              <div className="grid grid-cols-2 gap-3">
                {["paid", "unpaid"].map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={updateAppointment.isPending}
                    aria-pressed={paymentStatus === value}
                    onClick={() => setPaymentStatus(value)}
                    className={`rounded-lg border px-4 py-3 text-sm font-semibold capitalize disabled:cursor-not-allowed disabled:opacity-60 ${paymentStatus === value ? "border-violet-700 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600"}`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
            {paymentStatus === "paid" && (
              <>
                <label className="mt-4 block text-sm font-semibold">
                  Amount received ({business?.currency || "INR"})
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    disabled={updateAppointment.isPending}
                    value={paymentAmount}
                    onChange={(event) => setPaymentAmount(event.target.value)}
                    className="appointment-dialog-input mt-1 w-full rounded-xl px-3 py-3 font-normal"
                  />
                </label>
                <fieldset className="mt-4 space-y-2">
                  <legend className="text-sm font-semibold">Payment method</legend>
                  <div className="grid grid-cols-2 gap-3">
                    {["cash", "upi"].map((method) => (
                      <button
                        key={method}
                        type="button"
                        disabled={updateAppointment.isPending}
                        aria-pressed={paymentMethod === method}
                        onClick={() => setPaymentMethod(method)}
                        className={`rounded-lg border px-4 py-3 text-sm font-semibold uppercase disabled:cursor-not-allowed disabled:opacity-60 ${paymentMethod === method ? "border-violet-700 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600"}`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={updateAppointment.isPending}
                onClick={() => setPaymentAppointment(null)}
                className="appointment-cancel-button rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateAppointment.isPending}
                className="appointment-submit-button rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {updateAppointment.isPending ? "Saving payment..." : "Save payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      <header className="appointments-toolbar flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-violet-700">Manage bookings</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Appointments</h1>
          <p className="mt-1 text-sm text-slate-500">Review bookings, update their status, and record payments.</p>
        </div>
        <div className="appointment-actions flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!visible.length || isLoading || isError}
            onClick={exportAppointments}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowDownToLine size={17} />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
          >
            <Plus size={17} />
            New appointment
          </button>
        </div>
      </header>

      <section className="appointments-filters space-y-4" aria-label="Filter appointments">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {statuses.map((name) => {
            const selected = status === name;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={selected}
                onClick={() => setStatus(name)}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm capitalize transition-colors ${selected ? "bg-violet-100 font-semibold text-violet-800 ring-1 ring-inset ring-violet-200" : "border border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:bg-violet-50/60"}`}
              >
                <span>{name.replaceAll("_", " ")}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${selected ? "bg-white/80 text-violet-800" : "bg-slate-100 text-slate-500"}`}>
                  {statusCounts[name] || 0}
                </span>
              </button>
            );
          })}
        </div>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100 sm:max-w-sm">
          <Search size={17} aria-hidden="true" className="shrink-0 text-slate-400" />
          <input
            type="search"
            aria-label="Search appointments"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customer, service, or team member"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-slate-400"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
              <X size={16} />
            </button>
          )}
        </label>
      </section>

      <section className="appointment-results overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm" aria-label="Appointment list">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className="text-sm font-semibold text-slate-800">
            {status === "all" ? "All appointments" : status.replaceAll("_", " ")}
          </h2>
          {!isLoading && !isError && (
            <p className="text-xs text-slate-500">{visible.length} {visible.length === 1 ? "booking" : "bookings"}</p>
          )}
        </div>
        <div className="hidden grid-cols-[minmax(125px,1.15fr)_minmax(100px,1fr)_minmax(105px,1fr)_minmax(145px,1.25fr)_115px_minmax(155px,1.2fr)] gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 xl:grid">
          <span>Customer</span>
          <span>Service</span>
          <span>Team member</span>
          <span>Date and time</span>
          <span>Status</span>
          <span>Price and payment</span>
        </div>

        {isLoading && <p className="p-10 text-center text-sm text-slate-500">Loading appointments...</p>}
        {isError && (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load appointments.")}</p>
            <button type="button" onClick={() => refetch()} className="mt-3 rounded-lg px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && visible.map((appointment) => {
          const currentPaymentStatus = appointment.paymentStatus || (appointment.status === "completed" ? "paid" : "unpaid");
          const paidAmountPaise = appointment.paidAmountPaise ?? (currentPaymentStatus === "paid" ? appointment.pricePaise : 0);
          return (
            <article
              key={appointment.id}
              className="grid gap-3 border-b border-slate-100 p-4 last:border-b-0 sm:grid-cols-2 xl:grid-cols-[minmax(125px,1.15fr)_minmax(100px,1fr)_minmax(105px,1fr)_minmax(145px,1.25fr)_115px_minmax(155px,1.2fr)] xl:items-center xl:gap-3 xl:px-5"
            >
              <div className="min-w-0">
                <p className="appointment-field-label xl:hidden">Customer</p>
                <p className="truncate text-sm font-semibold text-slate-900">{appointment.customerName || "Unnamed customer"}</p>
                <p className="mt-0.5 truncate text-xs text-slate-400">{appointment.id}</p>
              </div>
              <div className="min-w-0">
                <p className="appointment-field-label xl:hidden">Service</p>
                <p className="truncate text-sm text-slate-700">{appointment.serviceName || "Service unavailable"}</p>
              </div>
              <div className="min-w-0">
                <p className="appointment-field-label xl:hidden">Team member</p>
                <p className="flex items-center gap-1.5 truncate text-sm text-slate-600">
                  <UserRound size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
                  {appointment.staffName || "Unassigned"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="appointment-field-label xl:hidden">Date and time</p>
                <p className="flex items-center gap-1.5 text-sm text-slate-600">
                  <CalendarDays size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
                  <span>{formatDate(appointment.startAt, timezone, business?.industry === "clinic")}</span>
                </p>
              </div>
              <div>
                <p className="appointment-field-label xl:hidden">Status</p>
                <select
                  aria-label={`Status for ${appointment.customerName || "appointment"}`}
                  value={appointment.status}
                  disabled={updateAppointment.isPending}
                  onChange={(event) => updateAppointment.mutate({ id: appointment.id, changes: { status: event.target.value } })}
                  className={`w-full rounded-full border-0 px-3 py-1.5 text-xs font-semibold capitalize outline-none ring-1 ring-inset ring-black/5 focus-visible:ring-2 focus-visible:ring-violet-400 xl:w-fit ${statusClasses(appointment.status)}`}
                >
                  {statuses.slice(1).map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
                </select>
              </div>
              <div>
                <p className="appointment-field-label xl:hidden">Price and payment</p>
                <p className="text-sm font-semibold text-slate-900">{formatMoney(appointment.pricePaise, business?.currency || "INR")}</p>
                {appointment.includedInFitnessPass ? (
                  <p className="mt-1 text-xs font-semibold text-violet-700">
                    Included in 30-day pass
                    {appointment.fitnessPassExpiresAt
                      ? ` · until ${toBusinessTime(appointment.fitnessPassExpiresAt, timezone).toFormat("dd LLL yyyy, h:mm a")}`
                      : ""}
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={updateAppointment.isPending}
                    onClick={() => openPaymentDialog({ ...appointment, paymentStatus: currentPaymentStatus, paidAmountPaise })}
                    className={`mt-1 flex items-center gap-1 text-left text-xs font-semibold capitalize hover:underline disabled:opacity-50 ${currentPaymentStatus === "paid" ? "text-emerald-700" : "text-amber-700"}`}
                  >
                    {currentPaymentStatus === "paid"
                      ? `Paid · ${formatMoney(paidAmountPaise, business?.currency || "INR")} · ${appointment.paymentMethod || "method not set"}`
                      : <><Clock3 size={13} aria-hidden="true" />Record payment</>}
                  </button>
                )}
              </div>
            </article>
          );
        })}

        {!isLoading && !isError && !visible.length && (
          <div className="p-10 text-center">
            <CalendarDays size={28} aria-hidden="true" className="mx-auto text-violet-300" />
            <p className="mt-3 font-semibold text-slate-800">{appointments.length ? "No matching appointments" : "No appointments yet"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {appointments.length ? "Try a different status or search term." : "Create an appointment to add your first booking."}
            </p>
            {appointments.length > 0 && (search || status !== "all") && (
              <button type="button" onClick={() => { setSearch(""); setStatus("all"); }} className="mt-3 rounded-lg px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
                Clear filters
              </button>
            )}
            {!appointments.length && (
              <button type="button" onClick={() => setDialogOpen(true)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
                <Plus size={16} />
                New appointment
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
