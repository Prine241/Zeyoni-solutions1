import { useQuery } from "@tanstack/react-query";
import { dataApi } from "@/features/api";

export function useAvailability(slug, { date, serviceId, staffId, timezone }) {
  return useQuery({
    queryKey: ["availability", slug, date, serviceId, staffId, timezone],
    enabled: Boolean(slug && date && serviceId),
    queryFn: () => dataApi.getAvailability(slug, {
      date,
      serviceId,
      ...(staffId ? { staffId } : {}),
    }),
  });
}
