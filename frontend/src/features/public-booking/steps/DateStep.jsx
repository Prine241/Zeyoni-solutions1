import { DateTime } from "luxon";
import { useBookingStore } from "../bookingStore";

const DAYS_AHEAD = 14;

export default function DateStep({ timezone }) {
  const choose = useBookingStore((s) => s.choose);

  // Build the next 14 days in the business's timezone
  const today = DateTime.now().setZone(timezone).startOf("day");
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => today.plus({ days: i }));

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Choose a date</h2>
      <div className="grid grid-cols-4 gap-2">
        {days.map((day) => (
          <button
            key={day.toISODate()}
            onClick={() => choose({ date: day.toISODate(), slot: null }, "time")}
            className="flex flex-col items-center rounded-xl border bg-white py-3 transition hover:border-violet-400 hover:bg-violet-50"
          >
            <span className="text-xs uppercase text-gray-500">{day.toFormat("ccc")}</span>
            <span className="text-lg font-semibold">{day.toFormat("d")}</span>
            <span className="text-xs text-gray-500">{day.toFormat("LLL")}</span>
          </button>
        ))}
      </div>
    </section>
  );
}