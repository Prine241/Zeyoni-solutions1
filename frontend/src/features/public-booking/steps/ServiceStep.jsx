import { useBookingStore } from "../bookingStore";
import { formatMoney } from "@/lib/money";

export default function ServiceStep({ services, currency, industry }) {
  const choose = useBookingStore((s) => s.choose);

  if (!services?.length) {
    return <p className="text-gray-500">No services are available right now.</p>;
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Choose a service</h2>
      {services.map((svc) => (
        <button
          key={svc.id}
          onClick={() =>
            choose({ service: svc, staff: null, date: null, slot: null }, "staff")
          }
          className="flex w-full items-start justify-between gap-4 rounded-xl border bg-white p-4 text-left transition hover:border-violet-400 hover:shadow-sm"
        >
          <div>
            <p className="font-medium">{svc.name}</p>
            {svc.description && (
              <p className="mt-1 text-sm text-gray-500">{svc.description}</p>
            )}
            <p className="mt-1 text-sm text-gray-500">
              {industry === "clinic"
                ? "Available appointment times depend on your doctor's schedule."
                : `${svc.durationMin} min per session`}
              {svc.billingType === "30_day_pass" && " · one-time fee covers sessions for 30 days"}
            </p>
          </div>
          <span className="shrink-0 font-semibold text-violet-700">
            {formatMoney(svc.pricePaise, currency || "INR")}
            <span className="mt-1 block text-right text-xs font-normal text-gray-500">
              {svc.billingType === "30_day_pass" ? "30-day pass" : "per session"}
            </span>
          </span>
        </button>
      ))}
    </section>
  );
}