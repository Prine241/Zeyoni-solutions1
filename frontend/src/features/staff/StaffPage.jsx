import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { DateTime } from "luxon";
import { authApi } from "@/features/auth/api";
import { dataApi, getApiErrorMessage } from "@/features/api";

const avatarColors = ["bg-violet-100 text-violet-700", "bg-sky-100 text-sky-700", "bg-amber-100 text-amber-700"];
const weekdays = [
  ["monday", "Monday"],
  ["tuesday", "Tuesday"],
  ["wednesday", "Wednesday"],
  ["thursday", "Thursday"],
  ["friday", "Friday"],
  ["saturday", "Saturday"],
  ["sunday", "Sunday"],
];

function defaultDoctorHours(businessHours = {}) {
  return Object.fromEntries(weekdays.map(([day]) => {
    const intervals = businessHours[day] || [];
    if (!intervals.length) return [day, []];

    const firstOpen = intervals[0].open;
    const lastClose = intervals[intervals.length - 1].close;
    const openHour = Number(firstOpen.slice(0, 2)) + (firstOpen.slice(3, 5) === "00" ? 0 : 1);
    const closeHour = Number(lastClose.slice(0, 2));
    if (openHour >= closeHour || openHour > 23) return [day, []];

    return [day, [{
      open: `${String(openHour).padStart(2, "0")}:00`,
      close: `${String(closeHour).padStart(2, "0")}:00`,
    }]];
  }));
}

function WeeklyAvailabilityFields({ initialHours }) {
  const [hours, setHours] = useState(initialHours || {});

  const serializedHours = Object.fromEntries(
    weekdays.map(([day]) => [day, hours[day]?.length ? [hours[day][0]] : []]),
  );

  return (
    <fieldset className="rounded-lg border border-slate-200 p-3 sm:col-span-2">
      <legend className="px-1 text-sm font-semibold text-slate-700">Doctor weekly availability</legend>
      <p className="mb-3 text-xs text-slate-500">Appointments are offered on the hour within these working windows.</p>
      <input type="hidden" name="workingHours" value={JSON.stringify(serializedHours)} />
      <div className="grid gap-2 sm:grid-cols-2">
        {weekdays.map(([day, label]) => {
          const interval = hours[day]?.[0];
          const enabled = Boolean(interval);
          return (
            <div key={day} className="flex items-center gap-2 rounded-md bg-slate-50 p-2">
              <label className="flex w-28 shrink-0 items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => {
                    setHours((current) => ({
                      ...current,
                      [day]: event.target.checked
                        ? [{
                            open: current[day]?.[0]?.open || "09:00",
                            close: current[day]?.[0]?.close || "17:00",
                          }]
                        : [],
                    }));
                  }}
                />
                {label}
              </label>
              {enabled ? (
                <>
                  <input
                    type="time"
                    step="3600"
                    required
                    aria-label={`${label} start time`}
                    value={interval.open}
                    onChange={(event) => setHours((current) => ({
                      ...current,
                      [day]: [{ ...current[day][0], open: event.target.value }],
                    }))}
                    className="min-w-0 flex-1 rounded border px-2 py-1 text-xs"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="time"
                    step="3600"
                    required
                    aria-label={`${label} end time`}
                    value={interval.close}
                    onChange={(event) => setHours((current) => ({
                      ...current,
                      [day]: [{ ...current[day][0], close: event.target.value }],
                    }))}
                    className="min-w-0 flex-1 rounded border px-2 py-1 text-xs"
                  />
                </>
              ) : <span className="text-xs text-slate-400">Not available</span>}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function salaryLabel(amountPaise) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format((amountPaise || 0) / 100);
}

function ageLabel(dateOfBirth) {
  if (!dateOfBirth) return "—";
  const birthDate = DateTime.fromISO(dateOfBirth);
  if (!birthDate.isValid) return "—";
  return `${Math.floor(DateTime.now().diff(birthDate, "years").years)} years`;
}

export default function StaffPage() {
  const [showForm, setShowForm] = useState(false);
  const [inviteLinks, setInviteLinks] = useState({});
  const [editingStaffId, setEditingStaffId] = useState(null);
  const [today] = useState(() => DateTime.now().toISODate());
  const queryClient = useQueryClient();
  const { data: staff = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["staff"],
    queryFn: dataApi.getStaff,
  });
  const { data: business } = useQuery({ queryKey: ["business"], queryFn: dataApi.getBusiness });
  const { data: appointments, isError: appointmentsError, error: appointmentsQueryError } = useQuery({
    queryKey: ["appointments"],
    queryFn: () => dataApi.getAppointments(),
  });
  const createStaff = useMutation({
    mutationFn: dataApi.createStaff,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Team member added.");
      setShowForm(false);
    },
    onError: (createError) => toast.error(getApiErrorMessage(createError, "Unable to add team member.")),
  });
  const createInvitation = useMutation({
    mutationFn: authApi.createClinicianInvitation,
    onSuccess: (invitation, staffId) => {
      setInviteLinks((current) => ({ ...current, [staffId]: invitation.inviteUrl }));
      toast.success("Invitation link created. Share it directly with the clinician.");
    },
    onError: (inviteError) => toast.error(getApiErrorMessage(inviteError, "Unable to create invitation.")),
  });
  const updateStaff = useMutation({
    mutationFn: ({ id, payload }) => dataApi.updateStaff(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Staff profile updated.");
      setEditingStaffId(null);
    },
    onError: (updateError) => toast.error(getApiErrorMessage(updateError, "Unable to update staff profile.")),
  });

  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createStaff.mutate({
      name: data.get("name").trim(),
      email: data.get("email").trim(),
      role: data.get("role").trim(),
      qualification: data.get("qualification").trim(),
      employeeId: data.get("employeeId").trim(),
      dateOfBirth: data.get("dateOfBirth"),
      monthlySalaryPaise: Math.round(Number(data.get("monthlySalary")) * 100),
      ...(business?.industry === "clinic"
        ? { workingHours: JSON.parse(data.get("workingHours")) }
        : {}),
    });
  }

  function submitUpdate(event, member) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    updateStaff.mutate({
      id: member.id,
      payload: {
        name: data.get("name").trim(),
        email: data.get("email").trim(),
        role: data.get("role").trim(),
        qualification: data.get("qualification").trim(),
        employeeId: data.get("employeeId").trim(),
        dateOfBirth: data.get("dateOfBirth"),
        monthlySalaryPaise: Math.round(Number(data.get("monthlySalary")) * 100),
        active: data.get("active") === "true",
        ...(business?.industry === "clinic"
          ? { workingHours: JSON.parse(data.get("workingHours")) }
          : {}),
      },
    });
  }

  async function copyInvitation(staffId) {
    try {
      await navigator.clipboard.writeText(inviteLinks[staffId]);
      toast.success("Invitation link copied.");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to copy the invitation link."));
    }
  }

  return <div className="mx-auto max-w-6xl space-y-6"><div className="flex items-end justify-between"><div><p className="text-sm text-slate-500">Manage your team</p><h1 className="mt-1 text-2xl font-bold">Team members</h1></div><button onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={17}/>Add team member</button></div>
    {showForm && <form onSubmit={submit} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2"><input name="name" required minLength="2" placeholder="Team member name" className="rounded-lg border px-3 py-2"/><input name="email" required type="email" placeholder="Email address" className="rounded-lg border px-3 py-2"/><input name="role" required placeholder="Role / position" className="rounded-lg border px-3 py-2"/><input name="qualification" required placeholder="Qualification" className="rounded-lg border px-3 py-2"/><input name="employeeId" required placeholder="Employee ID" className="rounded-lg border px-3 py-2"/><label className="text-sm text-slate-600">Date of birth<input name="dateOfBirth" required type="date" max={today} className="mt-1 w-full rounded-lg border px-3 py-2"/></label><label className="text-sm text-slate-600">Monthly salary (INR)<input name="monthlySalary" required type="number" min="0" step="0.01" className="mt-1 w-full rounded-lg border px-3 py-2"/></label>{business?.industry === "clinic" && <WeeklyAvailabilityFields initialHours={defaultDoctorHours(business.openingHours)}/>}<div className="flex items-center gap-2"><button disabled={createStaff.isPending} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{createStaff.isPending ? "Saving..." : "Save member"}</button><button type="button" aria-label="Cancel" onClick={() => setShowForm(false)} className="rounded-lg border p-2"><X size={18}/></button></div></form>}
    {isLoading && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Loading team...</p>}
    {isError && <div className="rounded-xl border bg-white p-8 text-center"><p className="text-sm text-rose-700">{getApiErrorMessage(error, "Unable to load team members.")}</p><button onClick={() => refetch()} className="mt-3 text-sm font-semibold text-violet-700">Try again</button></div>}
    {!isLoading && !isError && !staff.length && <div className="rounded-xl border bg-white p-10 text-center"><p className="font-medium">No team members yet</p><p className="mt-1 text-sm text-slate-500">Add your team to assign appointments.</p></div>}
    {!isLoading && !isError && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{staff.map((member, index) => {
      const assigned = appointments?.filter((appointment) => appointment.staffId === member.id).length;
      return <article key={member.id} className="rounded-xl border border-slate-200 bg-white/95 p-5 shadow-sm"><div className="flex items-center gap-4"><div className={`grid h-12 w-12 place-items-center rounded-full text-sm font-bold ${avatarColors[index % avatarColors.length]}`}>{member.name.split(" ").map((part) => part[0]).join("")}</div><div><h2 className="font-semibold">{member.name}</h2><p className="text-sm text-slate-500">{member.role || "Team member"}</p><p className="text-xs text-slate-400">{member.email}</p></div></div><dl className="mt-5 grid grid-cols-2 gap-3 border-t pt-4 text-sm"><div><dt className="text-slate-500">Employee ID</dt><dd className="mt-1 font-medium">{member.employeeId || "—"}</dd></div><div><dt className="text-slate-500">Qualification</dt><dd className="mt-1 font-medium">{member.qualification || "—"}</dd></div><div><dt className="text-slate-500">Age</dt><dd className="mt-1 font-medium">{ageLabel(member.dateOfBirth)}</dd></div><div><dt className="text-slate-500">Monthly salary</dt><dd className="mt-1 font-medium">{salaryLabel(member.monthlySalaryPaise)}</dd></div><div><dt className="text-slate-500">Bookings</dt><dd className="mt-1 font-medium">{appointmentsError ? "—" : assigned ?? "…"}</dd></div><div><dt className="text-slate-500">Status</dt><dd className={`mt-1 font-semibold ${member.active === false ? "text-slate-500" : "text-emerald-600"}`}>{member.active === false ? "Inactive" : "Active"}</dd></div></dl>
        <button onClick={() => setEditingStaffId(editingStaffId === member.id ? null : member.id)} className="mt-4 flex items-center gap-2 text-sm font-semibold text-violet-700"><Pencil size={15}/>Edit profile</button>
        {editingStaffId === member.id && <form onSubmit={(event) => submitUpdate(event, member)} className="mt-4 grid gap-2 border-t pt-4"><input name="name" required defaultValue={member.name} aria-label="Name" className="rounded-lg border px-3 py-2 text-sm"/><input name="email" required type="email" defaultValue={member.email || ""} aria-label="Email" className="rounded-lg border px-3 py-2 text-sm"/><input name="role" required defaultValue={member.role || ""} aria-label="Role" className="rounded-lg border px-3 py-2 text-sm"/><input name="qualification" required defaultValue={member.qualification || ""} aria-label="Qualification" className="rounded-lg border px-3 py-2 text-sm"/><input name="employeeId" required defaultValue={member.employeeId || ""} aria-label="Employee ID" className="rounded-lg border px-3 py-2 text-sm"/><label className="text-xs text-slate-500">Date of birth<input name="dateOfBirth" required type="date" max={today} defaultValue={member.dateOfBirth || ""} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/></label><label className="text-xs text-slate-500">Monthly salary (INR)<input name="monthlySalary" required type="number" min="0" step="0.01" defaultValue={(member.monthlySalaryPaise || 0) / 100} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/></label>{business?.industry === "clinic" && <WeeklyAvailabilityFields key={member.id} initialHours={member.workingHours ?? defaultDoctorHours(business.openingHours)}/>}<select name="active" defaultValue={member.active === false ? "false" : "true"} aria-label="Active status" className="rounded-lg border px-3 py-2 text-sm"><option value="true">Active</option><option value="false">Inactive</option></select><div className="flex gap-2"><button disabled={updateStaff.isPending} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{updateStaff.isPending ? "Updating..." : "Update profile"}</button><button type="button" onClick={() => setEditingStaffId(null)} className="rounded-lg border p-2" aria-label="Cancel edit"><X size={16}/></button></div></form>}
        {business?.industry === "clinic" && member.active !== false && <div className="mt-4 border-t pt-4">{inviteLinks[member.id] ? <div className="flex gap-2"><input readOnly value={inviteLinks[member.id]} className="min-w-0 flex-1 rounded-lg border px-2 py-2 text-xs"/><button onClick={() => copyInvitation(member.id)} aria-label="Copy invitation link" className="rounded-lg border px-3 text-violet-700"><Copy size={16}/></button></div> : <button disabled={createInvitation.isPending} onClick={() => createInvitation.mutate(member.id)} className="w-full rounded-lg border border-violet-200 py-2 text-sm font-semibold text-violet-700 disabled:opacity-60">Create clinician invitation</button>}</div>}
      </article>;
    })}</div>}
    {appointmentsError && <p className="text-xs text-rose-700">{getApiErrorMessage(appointmentsQueryError, "Unable to load appointment counts.")}</p>}
  </div>;
}
