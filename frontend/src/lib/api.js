import axios from "axios";

function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (!configured) {
    return import.meta.env.PROD
      ? "https://zeyoni-solutions1-6.onrender.com/api"
      : "/api";
  }

  const baseUrl = configured.replace(/\/+$/, "");
  return /\/api$/i.test(baseUrl) ? baseUrl : `${baseUrl}/api`;
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 15000,
});

let refreshPromise = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const url = original?.url || "";
    const isSessionMutation = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"]
      .some((path) => url.endsWith(path));

    if (error.response?.status === 401 && original && !original._retry && !isSessionMutation) {
      original._retry = true;
      refreshPromise ??= api
        .post("/auth/refresh")
        .finally(() => {
          refreshPromise = null;
        });
      await refreshPromise;
      return api(original);
    }
    return Promise.reject(error);
  }
);