import { api } from "@/lib/api";

const request = (promise) => promise.then((response) => response.data);
const items = (data, resource) => {
  if (!Array.isArray(data.items)) {
    throw new Error(`The server returned an invalid ${resource} list.`);
  }
  return data.items;
};

export const dataApi = {
  getDashboard: () => request(api.get("/data/dashboard")),
  getBusiness: async () => {
    const data = await request(api.get("/data/business/me"));
    return data.business ?? data;
  },
  updateBusiness: (payload) => request(api.patch("/data/business/me", payload)),
  getBusinessSubscription: () => request(api.get("/data/business/subscription")),
  recordSubscriptionPayment: (payload) => request(api.post("/data/business/subscription/payments", payload)),
  getServices: async () => items(await request(api.get("/data/services")), "services"),
  createService: (payload) => request(api.post("/data/services", payload)),
  updateService: (id, payload) => request(api.patch(`/data/services/${id}`, payload)),
  getStaff: async () => items(await request(api.get("/data/staff")), "team"),
  createStaff: (payload) => request(api.post("/data/staff", payload)),
  updateStaff: (id, payload) => request(api.patch(`/data/staff/${id}`, payload)),
  getAttendance: async (params) => items(await request(api.get("/data/attendance", { params })), "attendance"),
  recordAttendance: (payload) => request(api.post("/data/attendance", payload)),
  getPayroll: (params) => request(api.get("/data/payroll", { params })),
  getMedicalRecords: async (params) => items(await request(api.get("/data/medical-records", { params })), "medical records"),
  getMedicalRecordPatients: () => request(api.get("/data/medical-records/patients")),
  createMedicalRecord: (payload) => request(api.post("/data/medical-records", payload)),
  getCustomers: async (params) => items(await request(api.get("/data/customers", { params })), "customers"),
  createCustomer: (payload) => request(api.post("/data/customers", payload)),
  getCustomer: async (id) => {
    const data = await request(api.get(`/data/customers/${id}`));
    return data.customer ?? data;
  },
  getAppointments: async (params) => items(await request(api.get("/data/appointments", { params })), "appointments"),
  createAppointment: (payload) => request(api.post("/data/appointments", payload)),
  updateAppointment: (id, payload) => request(api.patch(`/data/appointments/${id}`, payload)),
  getAppointmentAvailability: async (params) => {
    const data = await request(api.get("/data/availability", { params }));
    if (!Array.isArray(data.slots)) throw new Error("The server returned invalid appointment availability.");
    return data.slots;
  },
  getAvailability: async (slug, params) => {
    const data = await request(api.get(`/data/public/businesses/${encodeURIComponent(slug)}/availability`, { params }));
    if (!Array.isArray(data.slots)) throw new Error("The server returned invalid availability data.");
    return data;
  },
  getReports: (params) => request(api.get("/data/reports", { params })),
  getPublicBusiness: (slug) =>
    request(api.get(`/data/public/businesses/${encodeURIComponent(slug)}`)),
  createPublicBooking: (slug, payload) =>
    request(api.post(`/data/public/bookings/${encodeURIComponent(slug)}`, payload)),
};

export function getApiErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail;
  const message = error.response?.data?.message;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((item) => item?.msg).filter((item) => typeof item === "string");
    if (messages.length) return messages.join(". ");
  }
  if (typeof message === "string") return message;
  if (typeof error.message === "string") return error.message;
  return fallback;
}