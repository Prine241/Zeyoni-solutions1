import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DateTime } from "luxon";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock3, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { DEFAULT_TIMEZONE, formatTime, toBusinessTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

const inputClass = "appointment-dialog-input mt-1 w-full rounded-xl px-3 py-3 text-sm outline-none";

export default function CreateAppointmentDialog({ open, onClose }) {
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [customerMode, setCustomerMode] = useState("existing");
  const [customerSearchInput, setCustomerSearchInput] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [date, setDate] = useState("");
  const [startAt, setStartAt] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const modalFrameRef = useRef(null);
  const formBodyRef = useRef(null);
  const customerSearchTimerRef = useRef(null);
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
  const {
    data: customerMatches = [],
    isFetching: customersFetching,
    isError: customersError,
    error: customersQueryError,
    refetch: refetchCustomers,
  } = useQuery({
    queryKey: ["customers-search", customerSearch],
    queryFn: () => dataApi.getCustomers({ search: customerSearch }),
    enabled: open && customerMode === "existing" && customerSearch.length >= 2,
  });
  const activeServices = services.filter((service) => service.active);
  const activeStaff = staff.filter((member) => member.active !== false);
  const timezone = business?.timezone || DEFAULT_TIMEZONE;
  const formatSlotTime = (slotStart) => business?.industry === "clinic"
    ? toBusinessTime(slotStart, timezone).toFormat("h a")
    : formatTime(slotStart, timezone);
  const today = DateTime.now().setZone(timezone).toISODate();
  const appointmentDate = date || today;
  const {
    data: availableSlots = [],
    isFetching: availabilityFetching,
    isError: availabilityError,
    error: availabilityQueryError,
    refetch: refetchAvailability,
  } = useQuery({
    queryKey: ["appointment-availability", appointmentDate, serviceId, staffId],
    queryFn: () => dataApi.getAppointmentAvailability({
      date: appointmentDate,
      serviceId,
      ...(staffId ? { staffId } : {}),
    }),
    enabled: open && Boolean(appointmentDate && serviceId),
  });
  const slotsByStart = new Map();
  for (const slot of availableSlots) {
    if (!slotsByStart.has(slot.startAt)) slotsByStart.set(slot.startAt, slot);
  }
  const selectedSlot = slotsByStart.get(startAt);
  const customerSearchSettled = customerSearch === customerSearchInput.trim();

  const closeDialog = useCallback(() => {
    setServiceId("");
    setStaffId("");
    setCustomerMode("existing");
    setCustomerSearchInput("");
    setCustomerSearch("");
    setSelectedCustomer(null);
    setDate("");
    setStartAt("");
    window.clearTimeout(customerSearchTimerRef.current);
    onClose();
  }, [onClose]);

  useEffect(() => () => {
    window.clearTimeout(customerSearchTimerRef.current);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;

    if (modalFrameRef.current) modalFrameRef.current.scrollTop = 0;
    if (formBodyRef.current) {
      const formBody = formBodyRef.current;
      formBody.style.scrollBehavior = "auto";
      formBody.scrollTop = 0;
      formBody.style.scrollBehavior = "";
    }
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return undefined;

    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    const previousOverscrollBehavior = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.overscrollBehavior = previousOverscrollBehavior;
      document.documentElement.style.overflow = previousRootOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !isSubmitting) closeDialog();
    };
    window.addEventListener("keydown", closeOnEscape);

    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, isSubmitting, closeDialog]);

  if (!open) return null;

  async function submit(event) {
    event.preventDefault();
    if (!selectedSlot) {
      toast.error("Choose an available appointment time.");
      return;
    }
    if (customerMode === "existing" && !selectedCustomer) {
      toast.error("Select an existing customer or add a new customer.");
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);
    const appointmentCustomer = customerMode === "existing"
      ? { customerId: selectedCustomer.id }
      : {
          customer: {
            name: data.get("customer").trim(),
            email: data.get("email").trim() || null,
            phone: data.get("phone").trim() || null,
          },
        };

    setIsSubmitting(true);
    try {
      await dataApi.createAppointment({
        serviceId: data.get("serviceId"),
        staffId: selectedSlot.staffId,
        startAt: selectedSlot.startAt,
        status: "confirmed",
        ...appointmentCustomer,
      });
      await queryClient.invalidateQueries();
      toast.success("Appointment added to your schedule.");
      form.reset();
      setServiceId("");
      setStaffId("");
      setDate("");
      setStartAt("");
      closeDialog();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to create appointment."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return createPortal(
    <div
      ref={modalFrameRef}
      className="appointment-create-backdrop fixed inset-0 z-50 flex items-center justify-center p-3"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) closeDialog();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="appointment-dialog-title" className="appointment-dialog appointment-create-dialog w-full max-w-lg rounded-3xl p-5 sm:p-6">
        <div className="appointment-dialog-header mb-5 flex shrink-0 items-start justify-between gap-4">
          <div><p className="appointment-dialog-kicker text-[11px] font-bold uppercase tracking-[0.16em]">Schedule a new booking</p><h2 id="appointment-dialog-title" className="mt-2 text-xl font-bold">New appointment</h2></div>
          <button type="button" onClick={closeDialog} disabled={isSubmitting} aria-label="Close dialog" className="appointment-dialog-close grid h-10 w-10 shrink-0 place-items-center rounded-xl"><X size={18}/></button>
        </div>
        <form onSubmit={submit} className="appointment-dialog-form">
          <div ref={formBodyRef} className="appointment-dialog-fields space-y-4">
            <div className="appointment-form-section">
              <p className="appointment-form-section-title">Customer details</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  aria-pressed={customerMode === "existing"}
                  onClick={() => {
                    window.clearTimeout(customerSearchTimerRef.current);
                    setCustomerMode("existing");
                    setCustomerSearchInput("");
                    setCustomerSearch("");
                    setSelectedCustomer(null);
                  }}
                  className={`rounded-lg border px-3 py-2 text-sm font-semibold ${customerMode === "existing" ? "border-violet-300 bg-violet-50 text-violet-800" : "border-slate-200 text-slate-600"}`}
                >
                  Select existing
                </button>
                <button
                  type="button"
                  aria-pressed={customerMode === "new"}
                  onClick={() => {
                    window.clearTimeout(customerSearchTimerRef.current);
                    setCustomerMode("new");
                    setCustomerSearchInput("");
                    setCustomerSearch("");
                    setSelectedCustomer(null);
                  }}
                  className={`rounded-lg border px-3 py-2 text-sm font-semibold ${customerMode === "new" ? "border-violet-300 bg-violet-50 text-violet-800" : "border-slate-200 text-slate-600"}`}
                >
                  Add new customer
                </button>
              </div>
              {customerMode === "existing" ? (
                <div className="mt-3 space-y-3">
                  {selectedCustomer && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <div className="min-w-0 text-sm">
                        <p className="truncate font-semibold text-emerald-900">{selectedCustomer.name}</p>
                        <p className="truncate text-xs text-emerald-800">
                          {[selectedCustomer.email, selectedCustomer.phone].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(null)}
                        className="shrink-0 text-xs font-semibold text-emerald-800 underline"
                      >
                        Change
                      </button>
                    </div>
                  )}
                  <label className="block text-sm font-medium">
                    Search customers
                    <input
                      type="search"
                      value={customerSearchInput}
                      onChange={(event) => {
                        const value = event.target.value;
                        setCustomerSearchInput(value);
                        setSelectedCustomer(null);
                        window.clearTimeout(customerSearchTimerRef.current);
                        customerSearchTimerRef.current = window.setTimeout(
                          () => setCustomerSearch(value.trim()),
                          250,
                        );
                      }}
                      className={inputClass}
                      placeholder="Name, email, or phone"
                      autoComplete="off"
                    />
                  </label>
                  {customerSearchInput.trim().length < 2 && (
                    <p className="text-xs text-slate-500">Enter at least 2 characters to search.</p>
                  )}
                  {customerSearchInput.trim().length >= 2 && !customerSearchSettled && (
                    <p className="text-xs text-slate-500">Searching customers...</p>
                  )}
                  {customerSearchSettled && customersFetching && (
                    <p className="text-xs text-slate-500">Searching customers...</p>
                  )}
                  {customersError && (
                    <div className="appointment-form-alert flex items-center justify-between gap-2 rounded-xl p-3 text-sm" role="alert">
                      <span>{getApiErrorMessage(customersQueryError, "Unable to search customers.")}</span>
                      <button type="button" onClick={() => refetchCustomers()} className="font-semibold underline">Try again</button>
                    </div>
                  )}
                  {customerSearchSettled && customerSearchInput.trim().length >= 2 && !customersFetching && !customersError && (
                    customerMatches.length ? (
                      <div className="max-h-44 space-y-2 overflow-y-auto">
                        {customerMatches.slice(0, 8).map((customer) => (
                          <button
                            key={customer.id}
                            type="button"
                            aria-pressed={selectedCustomer?.id === customer.id}
                            onClick={() => setSelectedCustomer(customer)}
                            className={`w-full rounded-xl border p-3 text-left ${selectedCustomer?.id === customer.id ? "border-violet-400 bg-violet-50" : "border-slate-200 bg-white hover:border-violet-300"}`}
                          >
                            <span className="block text-sm font-semibold">{customer.name}</span>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">
                              {[customer.email, customer.phone].filter(Boolean).join(" · ") || "No contact details"}
                            </span>
                          </button>
                        ))}
                        {customerMatches.length > 8 && (
                          <p className="text-xs text-slate-500">Showing the first 8 matches. Refine your search to see others.</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No matching customers. Choose “Add new customer” to create one.</p>
                    )
                  )}
                </div>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium sm:col-span-2">
                    Customer name
                    <input name="customer" required minLength="2" className={inputClass} placeholder="Customer name" autoComplete="name"/>
                  </label>
                  <label className="block text-sm font-medium">
                    Email address
                    <input name="email" type="email" className={inputClass} placeholder="customer@example.in" autoComplete="email"/>
                  </label>
                  <label className="block text-sm font-medium">
                    Phone number
                    <input name="phone" type="tel" className={inputClass} placeholder="+91" autoComplete="tel"/>
                  </label>
                </div>
              )}
            </div>
            <div className="appointment-form-section">
              <p className="appointment-form-section-title">Service and team</p>
              {(servicesError || staffError) && <p className="appointment-form-alert mt-3 rounded-xl p-3 text-sm" role="alert">Unable to load services or team members. Close and try again after checking your connection.</p>}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium sm:col-span-2">Service<select name="serviceId" required value={serviceId} onChange={(event) => { setServiceId(event.target.value); setStartAt(""); }} disabled={servicesLoading || servicesError} className={inputClass}><option value="">{servicesLoading ? "Loading services..." : "Select a service"}</option>{activeServices.map((service) => <option key={service.id} value={service.id}>{service.name} · {service.billingType === "30_day_pass" ? "30-day pass" : "per session"} · {formatMoney(service.pricePaise, business?.currency || "INR")}</option>)}</select></label>
                <label className="block text-sm font-medium sm:col-span-2">Team member<div className="appointment-select-wrap"><UserRound size={17} aria-hidden="true"/><select name="staffId" value={staffId} onChange={(event) => { setStaffId(event.target.value); setStartAt(""); }} disabled={staffLoading || staffError} className={`${inputClass} appointment-icon-input`}><option value="">Any available team member</option>{activeStaff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></div></label>
              </div>
            </div>
            {!servicesLoading && !servicesError && !activeServices.length && <p className="text-xs text-amber-700">Add an active service before scheduling an appointment.</p>}
            {!staffLoading && !staffError && !activeStaff.length && <p className="text-xs text-amber-700">No active team members found. An appointment can still be booked without assigning a team member.</p>}
            <div className="appointment-form-section">
              <p className="appointment-form-section-title">Date and available time</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">Date<div className="appointment-select-wrap"><CalendarDays size={17} aria-hidden="true"/><input name="date" type="date" required min={today} value={appointmentDate} onChange={(event) => { setDate(event.target.value); setStartAt(""); }} className={`${inputClass} appointment-icon-input`}/></div></label>
                <label className="block text-sm font-medium">Available time<div className="appointment-select-wrap"><Clock3 size={17} aria-hidden="true"/><select name="time" required value={startAt} onChange={(event) => setStartAt(event.target.value)} disabled={!serviceId || availabilityFetching || availabilityError || !availableSlots.length} className={`${inputClass} appointment-icon-input`}><option value="">{!serviceId ? "Choose a service first" : availabilityFetching ? "Checking availability..." : availabilityError ? "Availability unavailable" : availableSlots.length ? "Select an available time" : "No times available"}</option>{[...slotsByStart.keys()].map((slotStart) => <option key={slotStart} value={slotStart}>{formatSlotTime(slotStart)}</option>)}</select></div></label>
              </div>
              {availabilityError && <div className="appointment-form-alert mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm" role="alert"><span>{getApiErrorMessage(availabilityQueryError, "Unable to check appointment availability.")}</span><button type="button" onClick={() => refetchAvailability()} className="font-semibold underline underline-offset-2">Try again</button></div>}
              {serviceId && !availabilityFetching && !availabilityError && availableSlots.length === 0 && <p className="appointment-form-empty mt-3 rounded-xl p-3 text-sm">No available times for this date. Choose another date or team member.</p>}
            </div>
          </div>
          <div className="appointment-form-actions flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end"><button type="button" onClick={closeDialog} disabled={isSubmitting} className="appointment-cancel-button rounded-xl px-5 py-3 text-sm font-semibold">Cancel</button><button disabled={isSubmitting || servicesLoading || staffLoading || !activeServices.length || servicesError || staffError || !selectedSlot || (customerMode === "existing" && !selectedCustomer) || availabilityFetching || availabilityError} className="appointment-submit-button rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{isSubmitting ? "Saving appointment..." : "Create appointment"}</button></div>
        </form>
      </section>
    </div>,
    document.body,
  );
}
