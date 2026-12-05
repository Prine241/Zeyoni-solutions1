import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useBookingStore } from "../bookingStore";
import { createBooking } from "../api";
import { getApiErrorMessage } from "@/features/api";
import { formatMoney } from "@/lib/money";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name"),
  email: z.string().trim().email("Please enter a valid email"),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(20, "Phone number is too long"),
});

export default function DetailsStep({ slug, currency, industry }) {
  const service = useBookingStore((s) => s.service);
  const staff = useBookingStore((s) => s.staff);
  const slot = useBookingStore((s) => s.slot);
  const choose = useBookingStore((s) => s.choose);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });

  const mutation = useMutation({
    mutationFn: (customer) =>
      createBooking(slug, {
        serviceId: service.id,
        staffId: slot.staffId ?? (staff === "any" ? null : staff.id),
        startAt: slot.startAt,
        customer,
      }),
    onSuccess: (result, customer) => {
      choose({ customer, booking: result.appointment }, "done");
    },
    onError: (err) => {
      // 409 means someone else took the slot. Send the customer back to pick another time.
      if (err.response?.status === 409) {
        toast.error("That time was just booked. Please choose another.");
        choose({ slot: null }, "time");
        return;
      }
      toast.error(getApiErrorMessage(err, "Something went wrong. Please try again."));
    },
  });

  const inputClass =
    "w-full rounded-lg border bg-white px-3 py-2 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100";

  return (
    <section className="space-y-4">
      <div className="rounded-xl border bg-white p-4 text-sm">
        <p className="font-medium">{service.name}</p>
        <p className="text-gray-500">
          {industry === "clinic"
            ? "Time is selected from your doctor's available hours."
            : `${service.durationMin} min per session`}
        </p>
        {service.billingType === "30_day_pass" && (
          <>
            <p className="mt-1 font-medium text-violet-700">
              One-time 30-day pass fee: {formatMoney(service.pricePaise, currency || "INR")}
            </p>
            <p className="text-xs text-gray-500">
              If your account already has an active pass, this session is included.
            </p>
          </>
        )}
      </div>

      <form onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-4">
        <h2 className="text-lg font-semibold">Your details</h2>

        <div>
          <label className="mb-1 block text-sm font-medium">Full name</label>
          <input className={inputClass} {...register("name")} />
          {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name.message}</p>}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Email</label>
          <input type="email" className={inputClass} {...register("email")} />
          {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email.message}</p>}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Phone</label>
          <input type="tel" className={inputClass} {...register("phone")} />
          {errors.phone && <p className="mt-1 text-sm text-red-600">{errors.phone.message}</p>}
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded-xl bg-violet-600 py-3 font-semibold text-white transition hover:bg-violet-700 disabled:opacity-60"
        >
          {mutation.isPending ? "Confirming..." : "Confirm booking"}
        </button>
      </form>
    </section>
  );
}