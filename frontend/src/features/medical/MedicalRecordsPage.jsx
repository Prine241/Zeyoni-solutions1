import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DateTime } from "luxon";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { dataApi, getApiErrorMessage } from "@/features/api";
import { useAuthStore } from "@/store/auth.store";

const infectionLabels = {
  positive: "Positive",
  negative: "Negative",
  not_tested: "Not tested",
  unknown: "Unknown",
};

function displayVisitDate(value, timezone) {
  return DateTime.fromISO(value, { zone: "utc" })
    .setZone(timezone)
    .toLocaleString(DateTime.DATETIME_MED);
}

export default function MedicalRecordsPage() {
  const [patientId, setPatientId] = useState("");
  const [visitAt, setVisitAt] = useState("");
  const role = useAuthStore((state) => state.user?.role);
  const queryClient = useQueryClient();
  const patientsQuery = useQuery({
    queryKey: ["medical-record-patients"],
    queryFn: dataApi.getMedicalRecordPatients,
  });
  const recordsQuery = useQuery({
    queryKey: ["medical-records"],
    queryFn: dataApi.getMedicalRecords,
    enabled: Boolean(patientsQuery.data),
  });
  const createRecord = useMutation({
    mutationFn: dataApi.createMedicalRecord,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["medical-records"] });
      toast.success("Patient record saved securely.");
      setPatientId("");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to save patient record.")),
  });
  const timezone = patientsQuery.data?.timezone || "Asia/Kolkata";
  const defaultVisitAt = DateTime.now().setZone(timezone).toFormat("yyyy-MM-dd'T'HH:mm");

  function submit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const visit = DateTime.fromISO(visitAt || defaultVisitAt, { zone: timezone });
    if (!visit.isValid) {
      toast.error("Enter a valid visit date and time.");
      return;
    }
    createRecord.mutate({
      customerId: patientId,
      visitAt: visit.toISO(),
      diagnosis: formData.get("diagnosis").trim(),
      infectionStatus: formData.get("infectionStatus"),
      symptoms: formData.get("symptoms").trim(),
      treatment: formData.get("treatment").trim(),
      notes: formData.get("notes").trim(),
      allergies: formData.get("allergies").trim(),
    });
  }

  const patients = patientsQuery.data?.items || [];
  const records = recordsQuery.data || [];

  return <div className="mx-auto max-w-6xl space-y-6">
    <header><p className="text-sm text-slate-500">Private clinical notes</p><h1 className="mt-1 text-2xl font-bold">Patient records</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Diagnosis, symptoms, treatment, infection status, notes, and allergies are encrypted before storage.</p></header>
    {patientsQuery.isLoading && <p className="rounded-xl border bg-white p-6 text-sm text-slate-500">Loading clinic records...</p>}
    {patientsQuery.isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{getApiErrorMessage(patientsQuery.error, "Unable to load clinic patients.")}</p>}
    {patientsQuery.data && patients.length === 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><p className="font-semibold">No patient profiles found</p><p className="mt-1">Patient records attach to existing customer profiles. {role === "owner" ? "Add a patient from Customers, then return here." : "Ask the clinic owner to add the patient in Customers."}</p>{role === "owner" && <Link to="/customers" className="mt-3 inline-block font-semibold text-violet-700 underline">Open Customers</Link>}</div>}
    {patientsQuery.data && <form onSubmit={submit} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
      <div className="md:col-span-2"><h2 className="font-semibold">Add clinical visit</h2><p className="mt-1 text-sm text-slate-500">Use an existing customer profile to attach a record.</p></div>
      <label className="text-sm font-medium">Patient<select required value={patientId} onChange={(event) => setPatientId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"><option value="">Select a patient</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.name}</option>)}</select></label>
      <label className="text-sm font-medium">Visit date and time<input required type="datetime-local" value={visitAt || defaultVisitAt} onChange={(event) => setVisitAt(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
      <label className="text-sm font-medium">Diagnosis<input required name="diagnosis" maxLength="500" placeholder="Diagnosis or assessment" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
      <label className="text-sm font-medium">Infection status<select name="infectionStatus" defaultValue="unknown" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"><option value="positive">Positive</option><option value="negative">Negative</option><option value="not_tested">Not tested</option><option value="unknown">Unknown</option></select></label>
      <label className="text-sm font-medium">Symptoms<textarea name="symptoms" maxLength="2000" rows="2" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
      <label className="text-sm font-medium">Treatment<textarea name="treatment" maxLength="2000" rows="2" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
      <label className="text-sm font-medium">Allergies<textarea name="allergies" maxLength="2000" rows="2" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
      <label className="text-sm font-medium">Clinical notes<textarea name="notes" maxLength="4000" rows="2" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"/></label>
      <button disabled={!patients.length || createRecord.isPending} className="w-fit rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{createRecord.isPending ? "Saving securely..." : "Save patient record"}</button>
    </form>}
    {recordsQuery.isLoading && <p className="rounded-xl border bg-white p-6 text-sm text-slate-500">Loading patient history...</p>}
    {recordsQuery.isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{getApiErrorMessage(recordsQuery.error, "Unable to load patient history.")}</p>}
    {!recordsQuery.isLoading && !recordsQuery.isError && <section className="space-y-3"><h2 className="font-semibold">Recent clinical records</h2>{!records.length && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">No patient records have been added.</p>}{records.map((record) => <article key={record.id} className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{record.patientName}</h3><p className="mt-1 text-sm text-slate-500">{displayVisitDate(record.visitAt, timezone)}</p></div><span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">Infection: {infectionLabels[record.infectionStatus] || record.infectionStatus}</span></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Diagnosis</dt><dd className="mt-1 whitespace-pre-wrap">{record.diagnosis}</dd></div><div><dt className="text-slate-500">Symptoms</dt><dd className="mt-1 whitespace-pre-wrap">{record.symptoms || "—"}</dd></div><div><dt className="text-slate-500">Treatment</dt><dd className="mt-1 whitespace-pre-wrap">{record.treatment || "—"}</dd></div><div><dt className="text-slate-500">Allergies</dt><dd className="mt-1 whitespace-pre-wrap">{record.allergies || "—"}</dd></div><div className="sm:col-span-2"><dt className="text-slate-500">Clinical notes</dt><dd className="mt-1 whitespace-pre-wrap">{record.notes || "—"}</dd></div></dl></article>)}</section>}
  </div>;
}
