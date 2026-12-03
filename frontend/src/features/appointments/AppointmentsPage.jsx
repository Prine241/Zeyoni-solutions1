import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, CalendarDays, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import CreateAppointmentDialog from "./CreateAppointmentDialog";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, toBusinessTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadCsv } from "@/lib/csv";

const statuses = ["all", "confirmed", "in_progress", "pending", "completed", "cancelled"];

function formatDate(value, timezone) {
  return toBusinessTime(value, timezone).toFormat("dd LLL yyyy, h:mm a");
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
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries();
      if (variables.isPaymentUpdate) {
        setPaymentAppointment(null);
        toast.success("Payment details saved.");
      }
    },
    onError: (updateError) => toast.error(getApiErrorMessage(updateError, "Unable to update appointment.")),
  });
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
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
  const visible = useMemo(() => appointments
    .filter((appointment) => status === "all" || appointment.status === status)
    .filter((appointment) => `${appointment.customerName} ${appointment.serviceName} ${appointment.staffName}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.startAt.localeCompare(b.startAt)), [appointments, search, status]);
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
        toBusinessTime(appointment.startAt, timezone).toFormat("yyyy-LL-dd HH:mm"),
        appointment.status.replaceAll("_", " "),
        currentPaymentStatus,
        (appointment.pricePaise / 100).toFixed(2),
        (paidAmountPaise / 100).toFixed(2),
        appointment.paymentMethod || "",
      ];
    }),
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <CreateAppointmentDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      {paymentAppointment && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
        <form role="dialog" aria-modal="true" aria-labelledby="payment-title" onSubmit={savePayment} className="w-full max-w-md space-y-5 rounded-2xl bg-white p-6 shadow-xl">
          <div><h2 id="payment-title" className="text-lg font-bold">Payment details</h2><p className="mt-1 text-sm text-slate-500">{paymentAppointment.customerName} · Appointment total {formatMoney(paymentAppointment.pricePaise, business?.currency || "INR")}</p></div>
          <fieldset className="space-y-2"><legend className="text-sm font-semibold">Has the client paid?</legend><div className="grid grid-cols-2 gap-3">
            {["paid", "unpaid"].map((value) => <button key={value} type="button" aria-pressed={paymentStatus === value} onClick={() => setPaymentStatus(value)} className={`rounded-lg border px-4 py-3 text-sm font-semibold capitalize ${paymentStatus === value ? "border-violet-700 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600"}`}>{value}</button>)}
          </div></fieldset>
          {paymentStatus === "paid" && <>
            <label className="block text-sm font-semibold">Amount received ({business?.currency || "INR"})
              <input type="number" min="0" step="0.01" required value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"/>
            </label>
            <fieldset className="space-y-2"><legend className="text-sm font-semibold">Payment method</legend><div className="grid grid-cols-2 gap-3">
              {["cash", "upi"].map((method) => <button key={method} type="button" aria-pressed={paymentMethod === method} onClick={() => setPaymentMethod(method)} className={`rounded-lg border px-4 py-3 text-sm font-semibold capitalize ${paymentMethod === method ? "border-violet-700 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600"}`}>{method}</button>)}
            </div></fieldset>
          </>}
          <div className="flex justify-end gap-2"><button type="button" disabled={updateAppointment.isPending} onClick={() => setPaymentAppointment(null)} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-60">Cancel</button><button type="submit" disabled={updateAppointment.isPending} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{updateAppointment.isPending ? "Saving..." : "Save payment"}</button></div>
        </form>
      </div>}
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Manage bookings</p><h1 className="mt-1 text-2xl font-bold">Appointments</h1></div><div className="flex flex-wrap gap-2"><button onClick={exportAppointments} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ArrowDownToLine size={17}/>Export CSV</button><button onClick={() => setDialogOpen(true)} className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"><Plus size={17}/>New appointment</button></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">{statuses.map((name) => <button key={name} onClick={() => setStatus(name)} className={`rounded-lg px-3 py-2 text-sm capitalize ${status === name ? "bg-violet-100 font-semibold text-violet-700" : "border border-slate-200 bg-white text-slate-600"}`}>{name.replaceAll("_", " ")}</button>)}</div>
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3"><Search size={16} className="text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bookings" className="w-44 py-2 text-sm outline-none"/></label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white/95 shadow-sm">
        <div className="min-w-[1000px]">
        <div className="grid grid-cols-[1fr_1.2fr_1fr_1.2fr_140px_130px] gap-3 border-b px-5 py-3 text-xs font-semibold uppercase text-slate-400"><span>Customer</span><span>Service</span><span>Team member</span><span>Date & time</span><span>Status</span><span>Price / payment</span></div>
          {isLoading && <p className="p-8 text-center text-sm text-slate-500">Loading appointments...</p>}
          {isError && <div className="p-8 text-center"><p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load appointments.")}</p><button onClick={() => refetch()} className="mt-3 text-sm font-semibold text-violet-700">Try again</button></div>}
          {!isLoading && !isError && visible.map((appointment) => {
            const currentPaymentStatus = appointment.paymentStatus || (appointment.status === "completed" ? "paid" : "unpaid");
            const paidAmountPaise = appointment.paidAmountPaise ?? (currentPaymentStatus === "paid" ? appointment.pricePaise : 0);
            return <div key={appointment.id} className="grid grid-cols-[1fr_1.2fr_1fr_1.2fr_140px_130px] items-center gap-3 border-b px-5 py-4 text-sm last:border-0">
            <div><p className="font-semibold">{appointment.customerName}</p><p className="text-xs text-slate-400">{appointment.id}</p></div>
            <p>{appointment.serviceName}</p><p className="text-slate-600">{appointment.staffName}</p>
            <p className="flex items-center gap-1 text-slate-600"><CalendarDays size={14}/>{formatDate(appointment.startAt, timezone)}</p>
            <select aria-label={`Status for ${appointment.customerName}`} value={appointment.status} disabled={updateAppointment.isPending} onChange={(event) => {
              const nextStatus = event.target.value;
              updateAppointment.mutate({ id: appointment.id, changes: { status: nextStatus } });
            }} className={`w-fit rounded-full border-0 px-2 py-1 text-xs font-semibold capitalize outline-none ${appointment.status === "confirmed" ? "bg-emerald-100 text-emerald-700" : appointment.status === "pending" ? "bg-amber-100 text-amber-700" : appointment.status === "cancelled" ? "bg-rose-100 text-rose-700" : "bg-sky-100 text-sky-700"}`}>
              {statuses.slice(1).map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
            </select>
            <div><p className="font-semibold">{formatMoney(appointment.pricePaise, business?.currency || "INR")}</p><button type="button" disabled={updateAppointment.isPending} onClick={() => openPaymentDialog({ ...appointment, paymentStatus: currentPaymentStatus, paidAmountPaise })} className={`mt-1 text-left text-xs font-semibold capitalize ${currentPaymentStatus === "paid" ? "text-emerald-700" : "text-amber-700"}`}>{currentPaymentStatus === "paid" ? `Paid · ${formatMoney(paidAmountPaise, business?.currency || "INR")} · ${appointment.paymentMethod || "method not set"}` : "Unpaid · record payment"}</button></div>
          </div>;
          })}
          {!isLoading && !isError && !visible.length && <div className="p-10 text-center"><p className="font-medium">No appointments found</p><p className="mt-1 text-sm text-slate-500">{appointments.length ? "Change your filters." : "Appointments will appear here when customers book."}</p></div>}
        </div>
      </div>
    </div>
  );
}
