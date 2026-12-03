import { useState } from "react";
import { DateTime } from "luxon";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

const inputClass = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100";

export default function CreateAppointmentDialog({ open, onClose }) {
  const [serviceId, setServiceId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const { data: services = [], isLoading: servicesLoading, isError: servicesError } = useQuery({
    queryKey: ["services"],
    queryFn: dataApi.getServices,
    enabled: open,
  });
  const { data: staff = [], isLoading: staffLoading, isError: staffError } = useQuery({
    queryKey: ["staff"],
    queryFn: dataApi.getStaff,
    enabled: open,
  });
  const { data: business } = useQuery({
    queryKey: ["business"],
    queryFn: dataApi.getBusiness,
    enabled: open,
  });
  const activeServices = services.filter((service) => service.active);
  const activeStaff = staff.filter((member) => member.active !== false);
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const today = DateTime.now().setZone(timezone).toISODate();

  if (!open) return null;

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const localStart = DateTime.fromISO(`${data.get("date")}T${data.get("time")}`, { zone: timezone });
    if (!localStart.isValid) {
      toast.error("Choose a valid appointment date and time.");
      return;
    }

    setIsSubmitting(true);
    try {
      await dataApi.createAppointment({
        serviceId: data.get("serviceId"),
        staffId: data.get("staffId"),
        startAt: localStart.toUTC().toISO(),
        status: "confirmed",
        customer: {
          name: data.get("customer").trim(),
          email: data.get("email").trim(),
          phone: data.get("phone").trim(),
        },
      });
      await queryClient.invalidateQueries();
      toast.success("Appointment added to your schedule.");
      setServiceId("");
      form.reset();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to create appointment."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="appointment-dialog-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-start justify-between">
          <div><p className="text-sm text-slate-500">Schedule a new booking</p><h2 id="appointment-dialog-title" className="mt-1 text-xl font-bold">New appointment</h2></div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button>
        </div>
        {(servicesError || staffError) && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Unable to load services or team members. Close and try again after checking your connection.</p>}
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">Customer name<input name="customer" required minLength="2" className={inputClass} placeholder="Customer name"/></label>
          <label className="block text-sm font-medium">Email address<input name="email" type="email" required className={inputClass} placeholder="customer@example.in"/></label>
          <label className="block text-sm font-medium">Phone number<input name="phone" type="tel" required minLength="7" className={inputClass} placeholder="+91"/></label>
          <label className="block text-sm font-medium">Service<select name="serviceId" required value={serviceId} onChange={(event) => setServiceId(event.target.value)} disabled={servicesLoading || servicesError} className={inputClass}><option value="">{servicesLoading ? "Loading services..." : "Select a service"}</option>{activeServices.map((service) => <option key={service.id} value={service.id}>{service.name} · {formatMoney(service.pricePaise, business?.currency || "INR")}</option>)}</select></label>
          <label className="block text-sm font-medium">Team member<select name="staffId" required disabled={staffLoading || staffError} className={inputClass}><option value="">{staffLoading ? "Loading team..." : "Select a team member"}</option>{activeStaff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
          {!servicesLoading && !servicesError && !activeServices.length && <p className="text-xs text-amber-700">Add an active service before scheduling an appointment.</p>}
          {!staffLoading && !staffError && !activeStaff.length && <p className="text-xs text-amber-700">Add an active team member before scheduling an appointment.</p>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium">Date<input name="date" type="date" required min={today} defaultValue={today} className={inputClass}/></label>
            <label className="block text-sm font-medium">Time<input name="time" type="time" required defaultValue="09:00" className={inputClass}/></label>
          </div>
          <div className="flex justify-end gap-3 pt-2"><button type="button" onClick={onClose} className="rounded-lg border px-4 py-2.5 text-sm font-semibold">Cancel</button><button disabled={isSubmitting || !activeServices.length || !activeStaff.length || servicesError || staffError} className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? "Saving..." : "Create appointment"}</button></div>
        </form>
      </section>
    </div>
  );
}
