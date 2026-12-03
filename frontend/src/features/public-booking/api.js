import { dataApi } from "@/features/api";

export async function createBooking(slug, payload) {
  return dataApi.createPublicBooking(slug, payload);
}