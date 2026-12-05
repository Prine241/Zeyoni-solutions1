import { useMemo, useState } from "react";
import { DateTime } from "luxon";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import CreateAppointmentDialog from "@/features/appointments/CreateAppointmentDialog";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, toBusinessTime } from "@/lib/dates";

const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CalendarPage() {
  const [month, setMonth] = useState(() => DateTime.now().setZone(DEFAULT_TIMEZONE).startOf("month"));
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data: appointments = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["appointments"],
    queryFn: () => dataApi.getAppointments(),
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const today = DateTime.now().setZone(timezone);
  const firstDay = month.setZone(timezone).startOf("month");
  const monthLabel = firstDay.toFormat("LLLL yyyy");
  const days = useMemo(() => {
    const cells = Array.from({ length: firstDay.weekday % 7 }, () => null);
    for (let day = 1; day <= firstDay.daysInMonth; day += 1) cells.push(day);
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [firstDay]);
  const appointmentsByDay = useMemo(() => appointments.reduce((result, appointment) => {
    const date = toBusinessTime(appointment.startAt, timezone);
    if (date.year === firstDay.year && date.month === firstDay.month) {
      result[date.day] = [...(result[date.day] || []), appointment];
    }
    return result;
  }, {}), [appointments, firstDay, timezone]);

  function changeMonth(amount) {
    setMonth((value) => value.setZone(timezone).plus({ months: amount }).startOf("month"));
  }

  return (
    <div className="calendar-page mx-auto max-w-7xl space-y-5">
      <CreateAppointmentDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Schedule</p><h1 className="mt-1 text-2xl font-bold">Calendar</h1></div><div className="flex gap-2"><button aria-label="Previous month" onClick={() => changeMonth(-1)} className="rounded-lg border bg-white p-2.5"><ChevronLeft size={18}/></button><button onClick={() => setMonth(today.startOf("month"))} className="rounded-lg border bg-white px-3 text-sm">Today</button><button aria-label="Next month" onClick={() => changeMonth(1)} className="rounded-lg border bg-white p-2.5"><ChevronRight size={18}/></button><button onClick={() => setDialogOpen(true)} className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={17}/>Appointment</button></div></div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-sm">
        <div className="flex items-center justify-between border-b px-5 py-4"><h2 className="font-semibold">{monthLabel}</h2><span className="text-sm text-slate-500">{isLoading ? "Loading bookings..." : isError ? "Bookings unavailable" : `${appointments.length} bookings`}</span></div>
        {isLoading && <p className="p-8 text-center text-sm text-slate-500">Loading calendar...</p>}
        {isError && <div className="p-8 text-center"><p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load calendar data.")}</p><button onClick={() => refetch()} className="mt-3 text-sm font-semibold text-violet-700">Try again</button></div>}
        {!isLoading && !isError && <>
          <div className="grid grid-cols-7 border-b text-center text-xs font-semibold uppercase text-slate-400">{weekdayNames.map((day) => <span key={day} className="py-3">{day}</span>)}</div>
          <div className="grid grid-cols-7">{days.map((day, index) => {
            const isToday = day === today.day && firstDay.month === today.month && firstDay.year === today.year;
            const dayAppointments = appointmentsByDay[day] || [];
            return <div key={`${firstDay.year}-${firstDay.month}-${index}`} className="min-h-28 border-b border-r p-2">
              {day && <><span className={`grid h-7 w-7 place-items-center rounded-full text-sm ${isToday ? "bg-violet-700 font-semibold text-white" : ""}`}>{day}</span><div className="mt-1 space-y-1">
                {dayAppointments.slice(0, 3).map((appointment) => <div key={appointment.id} title={`${appointment.customerName} · ${appointment.serviceName}`} className="truncate rounded-md border-l-2 border-violet-500 bg-violet-50 px-1.5 py-1 text-[11px] text-violet-800">{toBusinessTime(appointment.startAt, timezone).toFormat(business?.industry === "clinic" ? "h a" : "h:mm a")} {appointment.customerName}</div>)}
                {dayAppointments.length > 3 && <p className="text-[11px] text-slate-500">+{dayAppointments.length - 3} more</p>}
              </div></>}
            </div>;
          })}</div>
        </>}
      </div>
    </div>
  );
}
