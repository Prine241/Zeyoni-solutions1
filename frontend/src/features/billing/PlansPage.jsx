import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, toBusinessTime } from "@/lib/dates";

function formatDate(value, timezone) {
  return value ? toBusinessTime(value, timezone).toFormat("dd LLL yyyy") : "No payment recorded";
}

export default function PlansPage() {
  const [paymentReference, setPaymentReference] = useState("");
  const queryClient = useQueryClient();
  const { data: subscription, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["business-subscription"],
    queryFn: dataApi.getBusinessSubscription,
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const recordPayment = useMutation({
    mutationFn: dataApi.recordSubscriptionPayment,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["business-subscription"] });
      setPaymentReference("");
      toast.success("Monthly payment recorded.");
    },
    onError: (paymentError) => toast.error(getApiErrorMessage(paymentError, "Unable to record subscription payment.")),
  });
  const timezone = business?.timezone || DEFAULT_TIMEZONE;

  if (isLoading) return <p className="text-sm text-slate-500">Loading subscription...</p>;
  if (isError) return <div className="rounded-xl border border-rose-200 bg-white p-8 text-center"><h1 className="font-semibold">Subscription unavailable</h1><p className="mt-2 text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load subscription details.")}</p><button onClick={() => refetch()} className="mt-4 font-semibold text-violet-700">Try again</button></div>;

  const statusLabel = subscription.status === "grace_period"
    ? "Grace period"
    : subscription.status.replaceAll("_", " ");
  const statusColor = subscription.status === "active"
    ? "bg-emerald-100 text-emerald-700"
    : subscription.status === "grace_period"
      ? "bg-amber-100 text-amber-700"
      : "bg-rose-100 text-rose-700";

  function submit(event) {
    event.preventDefault();
    recordPayment.mutate({ paymentReference: paymentReference.trim() });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div><p className="text-sm text-slate-500">Subscription</p><h1 className="mt-1 text-2xl font-bold">Plans & billing</h1></div>
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700"><CreditCard size={24}/></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Monthly subscription</h2><span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusColor}`}>{statusLabel}</span></div>
            <p className="mt-2 text-sm text-slate-600">Booking stays available through the paid month and a {subscription.gracePeriodDays}-day grace period. Existing appointments are kept if the subscription expires.</p>
            <p className="mt-4 text-sm text-slate-600">Paid through: <span className="font-semibold text-slate-900">{formatDate(subscription.paidThrough, timezone)}</span></p>
          </div>
        </div>
        <form onSubmit={submit} className="mt-6 border-t border-slate-100 pt-6">
          <label className="block text-sm font-medium">Payment reference
            <input required maxLength={120} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Bank transfer or receipt reference" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5"/>
          </label>
          <p className="mt-2 text-xs text-slate-500">This records a monthly payment and extends the paid period. The reference is entered manually and is not verified by a payment provider.</p>
          <button disabled={recordPayment.isPending || !paymentReference.trim()} className="mt-4 rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{recordPayment.isPending ? "Recording..." : "Record monthly payment"}</button>
        </form>
        {subscription.payments.length > 0 && <div className="mt-8 border-t border-slate-100 pt-5"><h3 className="text-sm font-semibold">Payment history</h3><div className="mt-3 divide-y">{[...subscription.payments].reverse().map((payment, index) => <div key={`${payment.paymentReference}-${index}`} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="text-slate-600">{payment.paymentReference}</span><span className="text-slate-500">{formatDate(payment.paidAt, timezone)} · paid through {formatDate(payment.paidThrough, timezone)}</span></div>)}</div></div>}
      </section>
    </div>
  );
}
