import { create } from "zustand";

export const STEP_ORDER = ["service", "staff", "date", "time", "details", "done"];

export const useBookingStore = create((set, get) => ({
  step: "service",
  service: null,
  staff: null,
  date: null,
  slot: null,
  customer: null,
  booking: null,
  choose: (values, step) => set({ ...values, ...(step ? { step } : {}) }),
  goBack: () => {
    const index = STEP_ORDER.indexOf(get().step);
    if (index > 0) set({ step: STEP_ORDER[index - 1] });
  },
  reset: () => set({
    step: "service",
    service: null,
    staff: null,
    date: null,
    slot: null,
    customer: null,
    booking: null,
  }),
}));
