import { DateTime } from "luxon";
import { useBookingStore } from "../bookingStore";
import { useAvailability } from "../hooks/useAvailability";
import { formatTime, toBusinessTime } from "@/lib/dates";

export default function TimeStep({ slug, timezone, industry }) {
  const service = useBookingStore((s) => s.service);
  const staff = useBookingStore((s) => s.staff);
  const date = useBookingStore((s) => s.date);
  const choose = useBookingStore((s) => s.choose);

  const { data, isLoading, isError, refetch } = useAvailability(slug, {
    serviceId: service.id,
    staffId: staff === "any" ? undefined : staff.id,
    date,
    timezone,
  });

  const slots = data?.slots ?? [];
  const visibleSlots = staff === "any"
    ? [...new Map(slots.map((slot) => [slot.startAt, slot])).values()]
    : slots;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Choose a time</h2>
        <p className="text-sm text-gray-500">
          {DateTime.fromISO(date, { zone: timezone }).toFormat("ccc, dd LLL yyyy")}
        </p>
      </div>

      {isLoading && <p className="text-gray-400">Checking availability...</p>}

      {isError && (
        <div className="rounded-xl border bg-white p-4">
          <p className="text-red-600">Couldn't load times.</p>
          <button onClick={() => refetch()} className="mt-2 text-sm text-violet-700 underline">
            Try again
          </button>
        </div>
      )}

      {!isLoading && !isError && visibleSlots.length === 0 && (
        <div className="rounded-xl border bg-white p-4 text-gray-600">
          No times available on this day. Please choose another date.
        </div>
      )}

      {visibleSlots.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {visibleSlots.map((slot) => (
            <button
              key={slot.startAt}
              onClick={() => choose({ slot }, "details")}
              className="rounded-lg border bg-white py-2 text-sm font-medium transition hover:border-violet-400 hover:bg-violet-50"
            >
              {industry === "clinic"
                ? toBusinessTime(slot.startAt, timezone).toFormat("h a")
                : formatTime(slot.startAt, timezone)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}