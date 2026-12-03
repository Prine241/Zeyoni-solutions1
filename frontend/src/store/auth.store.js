import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: null,
  businessId: null,
  isReady: false,
  setSession: (user) => set({
    user,
    businessId: user?.businessId ?? null,
    isReady: true,
  }),
  setReady: (isReady) => set({ isReady }),
  logout: () => set({ user: null, businessId: null, isReady: true }),
}));