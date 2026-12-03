import { useBookingStore } from "../bookingStore";

export default function StaffStep({ staff }) {
  const service = useBookingStore((s) => s.service);
  const choose = useBookingStore((s) => s.choose);

  const eligible = staff.filter((member) => member.active !== false
    && (!member.serviceIds || member.serviceIds.includes(service.id)));

  const pick = (choice) =>
    choose({ staff: choice, date: null, slot: null }, "date");

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Choose a team member</h2>

      <button
        onClick={() => pick("any")}
        className="flex w-full items-center gap-3 rounded-xl border bg-white p-4 text-left hover:border-violet-400"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700">
          ✦
        </div>
        <div>
          <p className="font-medium">Any available team member</p>
          <p className="text-sm text-gray-500">Get the earliest available time</p>
        </div>
      </button>

      {!eligible.length && (
        <p className="rounded-xl border bg-white p-4 text-sm text-gray-500">
          No team members are available for this service right now.
        </p>
      )}

      {eligible.map((member) => (
        <button
          key={member.id}
          onClick={() => pick(member)}
          className="flex w-full items-center gap-3 rounded-xl border bg-white p-4 text-left hover:border-violet-400"
        >
          {member.photoUrl ? (
            <img src={member.photoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-200 font-medium text-gray-600">
              {member.name.charAt(0)}
            </div>
          )}
          <div>
            <p className="font-medium">{member.name}</p>
            {member.title && <p className="text-sm text-gray-500">{member.title}</p>}
          </div>
        </button>
      ))}
    </section>
  );
}