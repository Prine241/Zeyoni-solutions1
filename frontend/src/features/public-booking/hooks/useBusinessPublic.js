import { useQuery } from "@tanstack/react-query";
import { dataApi } from "@/features/api";

export function useBusinessPublic(slug) {
  return useQuery({
    queryKey: ["public-business", slug],
    queryFn: () => dataApi.getPublicBusiness(slug),
    enabled: Boolean(slug),
  });
}
