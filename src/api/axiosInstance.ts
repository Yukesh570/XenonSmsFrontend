import axios from "axios";
import { toast } from "react-toastify";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 15000,
});

// Helper to clear credentials and redirect to login
export const handleLogout = (reason?: string) => {
  const hadSession = Boolean(
    localStorage.getItem("accessToken") || localStorage.getItem("refreshToken")
  );
  delete api.defaults.headers.common.Authorization;
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
  localStorage.removeItem("sidebar_collapsed");
  window.dispatchEvent(new Event("storage"));

  if (hadSession) {
    toast.dismiss();
    if (reason) {
      toast.warning(reason, { toastId: "session-expired", autoClose: 5000 });
    }
  }

  if (window.location.pathname !== "/login") {
    window.location.href = "/login";
  }
};

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// 1. Request Interceptor (Adds token)
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let originalToastSuccess: typeof toast.success | null = null;
let originalToastError: typeof toast.error | null = null;
let restoreToastTimer: ReturnType<typeof setTimeout> | null = null;

// 2. Response Interceptor
api.interceptors.response.use(
  (response) => {
    if (response.data?.governanceIntercepted || response.data?.governance_intercepted) {
      const id = response.data.changeRequestId ?? response.data.change_request_id;
      const reqId = id ? ` (#${id})` : "";
      toast.info(`Sent to Approval Queue${reqId} — pending approval.`, {
        toastId: id ? `governance-intercept-${id}` : "governance-intercept",
        autoClose: 4000,
      });

      // Suppress redundant immediate success/error toasts from callers when governance intercepted the mutation
      try {
        if (!originalToastSuccess) {
          originalToastSuccess = toast.success;
          (toast as any).success = (() => "") as unknown as typeof toast.success;
        }
        if (!originalToastError) {
          originalToastError = toast.error;
          (toast as any).error = (() => "") as unknown as typeof toast.error;
        }
        if (restoreToastTimer) clearTimeout(restoreToastTimer);
        restoreToastTimer = setTimeout(() => {
          try {
            if (originalToastSuccess) {
              (toast as any).success = originalToastSuccess;
              originalToastSuccess = null;
            }
            if (originalToastError) {
              (toast as any).error = originalToastError;
              originalToastError = null;
            }
          } finally {
            restoreToastTimer = null;
          }
        }, 0);
      } catch {
        // Ignore if toast object is immutable
      }
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }
    if (!error.response) {
      if (error.code === "ECONNABORTED") {
        toast.error("Connection timed out. Backend is not responding.", {
          toastId: "backend-timeout",
        });
      } else {
        toast.error("Cannot connect to server. Is the Backend running?", {
          toastId: "backend-unreachable",
        });
      }
      return Promise.reject(error);
    }

    const isLoginRequest = originalRequest?.url?.includes("login/");

    // Check if error is an authentication failure (401, or legacy 403 with auth error detail)
    const responseDataStr = JSON.stringify(error.response.data || "").toLowerCase();
    const isHardSessionEnd =
      responseDataStr.includes("session expired") ||
      responseDataStr.includes("inactivity") ||
      responseDataStr.includes("ended by an administrator") ||
      responseDataStr.includes("account disabled") ||
      responseDataStr.includes("has been revoked") ||
      responseDataStr.includes("has been logged out") ||
      responseDataStr.includes("user not found");

    const isTokenExpired =
      error.response.status === 401 ||
      (error.response.status === 403 &&
        (responseDataStr.includes("token expired") ||
          responseDataStr.includes("invalid token") ||
          responseDataStr.includes("token verification failed") ||
          responseDataStr.includes("token decode failed") ||
          isHardSessionEnd));

    // Hard session termination (admin revoke, idle timeout, 12h cap, revoked) -> log out immediately
    if (!isLoginRequest && isTokenExpired && isHardSessionEnd) {
      const logoutReason = responseDataStr.includes("ended by an administrator") || responseDataStr.includes("account disabled")
        ? "Your session was ended by an administrator."
        : responseDataStr.includes("inactivity")
        ? "Session expired due to inactivity. Please log in again."
        : responseDataStr.includes("has been revoked")
        ? "Your session was ended. Please log in again."
        : "Your session has expired. Please log in again.";
      handleLogout(logoutReason);
      // Keep the promise pending so in-flight page handlers don't fire
      // confusing "Failed to fetch ..." toasts on top of the login screen.
      return new Promise(() => {});
    }

    // Handle token expiration -> Refresh or Redirect to /login
    if (!isLoginRequest && isTokenExpired) {
      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem("refreshToken");
      if (!refreshToken) {
        isRefreshing = false;
        handleLogout("Your session has expired. Please log in again.");
        return new Promise(() => {});
      }

      try {
        const baseUrl = String(import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
        const refreshResponse = await axios.post(
          `${baseUrl}/refresh/`,
          { refresh: refreshToken }
        );

        // If user logged out while refresh was in flight, do not restore tokens
        if (localStorage.getItem("refreshToken") !== refreshToken) {
          const logoutError = new Error("Session cleared during token refresh.");
          processQueue(logoutError, null);
          return Promise.reject(logoutError);
        }

        const newAccessToken = refreshResponse.data.access;

        localStorage.setItem("accessToken", newAccessToken);
        if (refreshResponse.data.refresh) {
          localStorage.setItem("refreshToken", refreshResponse.data.refresh);
        }

        api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

        processQueue(null, newAccessToken);
        return api(originalRequest);
      } catch (refreshError) {
        failedQueue = [];
        let logoutReason = "Your session has expired. Please log in again.";
        if (axios.isAxiosError(refreshError)) {
          console.error(
            "Refresh API failed:",
            refreshError.response?.data || refreshError.message
          );
          const refreshErrStr = JSON.stringify(refreshError.response?.data || "").toLowerCase();
          if (refreshErrStr.includes("ended by an administrator") || refreshErrStr.includes("account disabled")) {
            logoutReason = "Your session was ended by an administrator.";
          } else if (refreshErrStr.includes("inactivity")) {
            logoutReason = "Session expired due to inactivity. Please log in again.";
          }
        } else {
          console.error("An unexpected error occurred during refresh:", refreshError);
        }

        handleLogout(logoutReason);
        return new Promise(() => {});
      } finally {
        isRefreshing = false;
      }
    }

    // Handle genuine 403 Forbidden (Only permission errors, NOT token expired)
    if (!isLoginRequest && error.response.status === 403 && !isTokenExpired) {
      const permissionMsg =
        error.response?.data?.detail ||
        error.response?.data?.error ||
        "You do not have permission to access this resource.";
      toast.error(permissionMsg, { toastId: "permission-denied" });
      (error as any).__permissionToastShown = true;
    }

    return Promise.reject(error);
  }
);

export default api;