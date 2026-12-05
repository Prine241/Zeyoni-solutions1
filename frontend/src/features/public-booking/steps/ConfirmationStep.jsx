import { useBookingStore } from "../bookingStore";
import { formatDate, formatTime, toBusinessTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export default function ConfirmationStep({ business, staff }) {
  const service = useBookingStore((s) => s.service);
  const staffChoice = useBookingStore((s) => s.staff);
  const slot = useBookingStore((s) => s.slot);
  const customer = useBookingStore((s) => s.customer);
  const booking = useBookingStore((s) => s.booking);
  const reset = useBookingStore((s) => s.reset);

  // Works for both a chosen specialist and "any available"
  const specialist =
    staffChoice === "any"
      ? staff.find((m) => m.id === slot.staffId)
      : staffChoice;
  const passExpiry = booking?.fitnessPassExpiresAt
    ? toBusinessTime(booking.fitnessPassExpiresAt, business.timezone).toFormat("dd LLL yyyy, h:mm a")
    : null;
  const passPendingPayment = booking?.fitnessPassStatus === "pending_payment";

  return (
    <section className="space-y-5 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl text-green-600">
        ✓
      </div>
      <div>
        <h2 className="text-xl font-semibold">You're booked, {customer.name.split(" ")[0]}!</h2>
        <p className="text-gray-500">Your appointment has been recorded. Keep these details for your visit.</p>
      </div>

      <div className="space-y-2 rounded-xl border bg-white p-5 text-left text-sm">
        {booking?.id && <Row label="Booking reference" value={booking.id} />}
        <Row label="Business" value={business.name} />
        <Row label="Service" value={service.name} />
        <Row label="Specialist" value={specialist?.name ?? "Any available"} />
        <Row label="Date" value={formatDate(slot.startAt, business.timezone)} />
        <Row
          label="Time"
          value={business.industry === "clinic"
            ? toBusinessTime(slot.startAt, business.timezone).toFormat("h a")
            : formatTime(slot.startAt, business.timezone)}
        />
        {service.billingType === "30_day_pass" && (
          <Row
            label={booking?.includedInFitnessPass ? "Pass coverage" : "One-time 30-day pass"}
            value={booking?.includedInFitnessPass
              ? `Included${passExpiry ? ` through ${passExpiry}` : ""}`
              : passPendingPayment
                ? `${formatMoney(service.pricePaise, business.currency || "INR")} · pay in full to activate`
              : `${formatMoney(service.pricePaise, business.currency || "INR")}${passExpiry ? ` · valid through ${passExpiry}` : ""}`}
          />
        )}
      </div>

      <button
        onClick={reset}
        className="text-sm font-medium text-violet-700 hover:underline"
      >
        Book another appointment
      </button>
    </section>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}