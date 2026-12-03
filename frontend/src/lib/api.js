import axios from "axios";

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true, // sends the httpOnly refresh cookie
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