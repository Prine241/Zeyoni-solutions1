import { api } from "@/lib/api";

export const authApi = {
  createClinicianInvitation: (staffId) =>
    api.post("/auth/clinician-invitations", { staffId }).then((response) => response.data),
  acceptInvitation: (payload) =>
    api.post("/auth/accept-invitation", payload).then((response) => response.data),
};