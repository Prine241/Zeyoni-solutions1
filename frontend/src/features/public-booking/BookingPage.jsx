import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useBookingStore, STEP_ORDER } from "./bookingStore";
import { useBusinessPublic } from "./hooks/useBusinessPublic";
import ServiceStep from "./steps/ServiceStep";
import StaffStep from "./steps/StaffStep";
import DateStep from "./steps/DateStep";
import TimeStep from "./steps/TimeStep";
import DetailsStep from "./steps/DetailsStep";
import ConfirmationStep from "./steps/ConfirmationStep";
import { getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE } from "@/lib/dates";

const STEP_LABELS = {
  service: "Service",
  staff: "Staff",
  date: "Date",
  time: "Time",
  details: "Details",
};

export default function BookingPage() {
  const { slug } = useParams();
  const { data, isLoading, isError, error, refetch } = useBusinessPublic(slug);

  const step = useBookingStore((s) => s.step);
  const goBack = useBookingStore((s) => s.goBack);
  const reset = useBookingStore((s) => s.reset);

  // Start every booking from a clean state
  useEffect(() => {
    reset();
  }, [slug, reset]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-400">
        Loading...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center text-center">
        <div>
          <h1 className="text-xl font-semibold">Booking page unavailable</h1>
          <p className="mt-2 text-gray-500">{getApiErrorMessage(error, "Check the booking link and try again.")}</p>
          <button onClick={() => refetch()} className="mt-4 text-sm font-semibold text-violet-700 underline">Try again</button>
        </div>
      </div>
    );
  }

  const { business, services, staff } = data;
  const currentIndex = STEP_ORDER.indexOf(step);

  if (!data.bookingEnabled) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="border-b bg-white">
          <div className="mx-auto max-w-xl px-4 py-4"><h1 className="font-semibold">{business.name}</h1></div>
        </header>
        <main className="mx-auto max-w-xl p-4">
          <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h2 className="text-lg font-semibold">Online booking is temporarily unavailable</h2>
            <p className="mt-2 text-sm text-slate-500">Please contact the business directly to arrange an appointment.</p>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-4">
          {business.branding?.logoUrl && (
            <img src={business.branding.logoUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
          )}
          <div>
            <h1 className="font-semibold">{business.name}</h1>
            <p className="text-sm text-gray-500">{business.name} · Book a session</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-6 p-4">
        {step !== "done" && (
          <nav className="flex items-center gap-2 text-xs text-gray-500">
            {STEP_ORDER.slice(0, -1).map((s, i) => (
              <span
                key={s}
                className={`flex-1 border-t-2 pt-1 ${
                  i <= currentIndex ? "border-violet-600 text-violet-700" : "border-gray-200"
                }`}
              >
                {STEP_LABELS[s]}
              </span>
            ))}
          </nav>
        )}

        {step !== "service" && step !== "done" && (
          <button onClick={goBack} className="text-sm text-violet-700 hover:underline">
            ← Back
          </button>
        )}

        {step === "service" && <ServiceStep services={services} currency={business.currency} industry={business.industry} />}
        {step === "staff" && <StaffStep staff={staff} />}
        {step === "date" && <DateStep timezone={business.timezone || DEFAULT_TIMEZONE} />}
        {step === "time" && (
          <TimeStep
            slug={slug}
            timezone={business.timezone || DEFAULT_TIMEZONE}
            industry={business.industry}
          />
        )}
        {step === "details" && <DetailsStep slug={slug} currency={business.currency} industry={business.industry} />}
        {step === "done" && (
          <ConfirmationStep business={business} staff={staff} />
        )}
      </main>
    </div>
  );
}