import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";

const statuses = [
  ["present", "Present"],
  ["absent", "Absent"],
  ["half_day", "Half day"],
  ["paid_leave", "Paid leave"],
  ["unpaid_leave", "Unpaid leave"],
];
const statusNames = Object.fromEntries(statuses);

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function money(amountPaise) {
  if (amountPaise == null) return "Pending attendance";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountPaise / 100);
}

export default function AttendancePage() {
  const [month, setMonth] = useState(currentMonth);
  const [date, setDate] = useState(todayString);
  const [staffId, setStaffId] = useState("");
  const [status, setStatus] = useState("present");
  const queryClient = useQueryClient();
  const staffQuery = useQuery({ queryKey: ["staff"], queryFn: dataApi.getStaff });
  const attendanceQuery = useQuery({
    queryKey: ["attendance", month],
    queryFn: () => dataApi.getAttendance({ month }),
  });
  const payrollQuery = useQuery({
    queryKey: ["payroll", month],
    queryFn: () => dataApi.getPayroll({ month }),
  });
  const recordAttendance = useMutation({
    mutationFn: dataApi.recordAttendance,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attendance"] }),
        queryClient.invalidateQueries({ queryKey: ["payroll"] }),
      ]);
      toast.success("Attendance saved.");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to save attendance.")),
  });

  function submit(event) {
    event.preventDefault();
    if (!staffId) {
      toast.error("Add a team member before marking attendance.");
      return;
    }
    recordAttendance.mutate({ staffId, date, status });
  }

  const payrollItems = payrollQuery.data?.items || [];
  const staff = staffQuery.data || [];
  const monthStart = `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const monthEnd = `${month}-${String(new Date(year, monthNumber, 0).getDate()).padStart(2, "0")}`;

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Staff time and monthly pay</p><h1 className="mt-1 text-2xl font-bold">Attendance & payroll</h1></div><label className="text-sm font-medium">Month<input type="month" max={currentMonth()} value={month} onChange={(event) => { const nextMonth = event.target.value; setMonth(nextMonth); if (nextMonth) setDate((current) => current.startsWith(nextMonth) ? current : nextMonth === currentMonth() ? todayString() : `${nextMonth}-01`); }} className="ml-3 rounded-lg border border-slate-300 px-3 py-2"/></label></header>
    {staffQuery.isError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{getApiErrorMessage(staffQuery.error, "Unable to load team members.")}</p>}
    {staff.length > 0 && <form onSubmit={submit} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm font-medium">Team member<select required value={staffId} onChange={(event) => setStaffId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"><option value="">Select team member</option>{staff.filter((member) => member.active !== false).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label><label className="text-sm font-medium">Work date<input required type="date" min={monthStart} max={month === currentMonth() ? todayString() : monthEnd} value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label><label className="text-sm font-medium">Attendance status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5">{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="flex items-end"><button disabled={recordAttendance.isPending} className="w-full rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{recordAttendance.isPending ? "Saving..." : "Save attendance"}</button></div><p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">Attendance can be marked on scheduled workdays only. Paid leave is not deducted; unpaid leave and absence reduce pay, and half days are deducted at half rate.</p></form>}
    {staffQuery.isLoading && <p className="rounded-lg border bg-white p-5 text-sm text-slate-500">Loading team...</p>}
    {!staffQuery.isLoading && !staffQuery.isError && staff.length === 0 && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Add staff profiles before recording attendance.</p>}
    <section className="space-y-3"><h2 className="font-semibold">Monthly attendance</h2>{attendanceQuery.isLoading && <p className="rounded-lg border bg-white p-5 text-sm text-slate-500">Loading attendance...</p>}{attendanceQuery.isError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{getApiErrorMessage(attendanceQuery.error, "Unable to load attendance.")}</p>}{!attendanceQuery.isLoading && !attendanceQuery.isError && <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3 font-medium">Staff member</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{(attendanceQuery.data || []).map((item) => <tr key={item.id}><td className="px-4 py-3">{staff.find((member) => member.id === item.staffId)?.name || "Staff member"}</td><td className="px-4 py-3">{item.date}</td><td className="px-4 py-3">{statusNames[item.status] || item.status}</td></tr>)}{attendanceQuery.data?.length === 0 && <tr><td colSpan="3" className="px-4 py-8 text-center text-slate-500">No attendance recorded for this month.</td></tr>}</tbody></table></div>}</section>
    <section className="space-y-3"><div><h2 className="font-semibold">Payroll estimate</h2><p className="mt-1 text-sm text-slate-500">Gross pay is prorated across scheduled workdays. Net pay stays pending until all elapsed scheduled days have attendance marks.</p></div>{payrollQuery.isLoading && <p className="rounded-lg border bg-white p-5 text-sm text-slate-500">Calculating payroll...</p>}{payrollQuery.isError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{getApiErrorMessage(payrollQuery.error, "Unable to calculate payroll.")}</p>}{!payrollQuery.isLoading && !payrollQuery.isError && <div className="grid gap-3 md:grid-cols-2">{payrollItems.map((item) => <article key={item.staffId} className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{item.name}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.missingAttendanceDays.length ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{item.missingAttendanceDays.length ? `${item.missingAttendanceDays.length} mark(s) missing` : "Attendance complete"}</span></div><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-slate-500">Monthly salary</dt><dd className="mt-1 font-medium">{money(item.monthlySalaryPaise)}</dd></div><div><dt className="text-slate-500">Gross earned</dt><dd className="mt-1 font-medium">{money(item.grossEarnedPaise)}</dd></div><div><dt className="text-slate-500">Deductions</dt><dd className="mt-1 font-medium">{money(item.deductionPaise)}</dd></div><div><dt className="text-slate-500">Net pay</dt><dd className="mt-1 font-semibold">{money(item.netPayPaise)}</dd></div></dl>{item.missingAttendanceDays.length > 0 && <p className="mt-3 text-xs text-amber-700">Missing: {item.missingAttendanceDays.join(", ")}</p>}</article>)}{payrollItems.length === 0 && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">No team payroll for this month.</p>}</div>}</section>
  </div>;
}
