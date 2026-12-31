import { createContext, useContext, useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import api from "../api/axiosInstance";
import {
  loginApi,
  verify2FAApi,
  type loginData,
  type TwoFactorChallengeResponse,
} from "../api/loginAPi/login";
import { getPublicGeneralSettingsApi } from "../api/settingApi/generalSettingsApi/generalSettingsApi";
import { decodeJwtPayload, isTokenExpired } from "../helper/decrypt";

// Define the shape of the user data (from the token)
interface AuthPayload {
  user_id: number;
  username: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  userType: string;
}

// Define the shape of the context
interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  payload: AuthPayload | null;
  login: (loginData: loginData) => Promise<TwoFactorChallengeResponse | void>;
  verify2FA: (challengeToken: string, otp: string) => Promise<void>;
  logout: () => void;
}

// Create the context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// No mouse/keyboard activity for this long -> force logout, even if background
// polling has kept the access token refreshed the whole time.
const IDLE_LOGOUT_ENABLED = true;
const DEFAULT_IDLE_TIMEOUT_MINUTES = 15;
const IDLE_CHECK_INTERVAL_MS = 15 * 1000;
// Lightweight presence heartbeat (45s) — updates Redis presence TTL (90s)
// so Admin Session Control knows this tab is open. Does NOT extend idle timeout.
const SESSION_HEARTBEAT_INTERVAL_MS = 45 * 1000;
// send ping to backend redis to reset the timer because the timer in backend will keep counting
// if we dont send ping it will log us out. so we send ping to reset the timer.
// comfortably below IDLE_TIMEOUT_MS / the server's JWT_IDLE_TIMEOUT so a
// missed ping or two never causes a false idle-logout.
const ACTIVITY_PING_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const ACTIVITY_EVENTS = [
  "mousemove",
  "mousedown",
  "keydown",
  "wheel",
  "touchstart",
  "scroll",
] as const;

// Create the "Provider" component
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [payload, setPayload] = useState<AuthPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true); // Start in loading state
  const authGenerationRef = useRef(0);
  const authChannelRef = useRef<BroadcastChannel | null>(null);
  const lastActivityRef = useRef(Date.now());
  const lastActivityPingRef = useRef(0);
  const logoutRef = useRef<() => void>(() => { });
  const navigate = useNavigate();

  // This effect runs ONCE when the app loads
  useEffect(() => {
    const checkAuth = async () => {
      const generation = ++authGenerationRef.current;
      setIsLoading(true);
      try {
        const accessToken = localStorage.getItem("accessToken");
        const refreshToken = localStorage.getItem("refreshToken");

        if (!accessToken && !refreshToken) {
          setIsAuthenticated(false);
          setPayload(null);
          return;
        }

        // 1. If access token is still valid, authenticate immediately
        if (accessToken && !isTokenExpired(accessToken)) {
          const { payload } = decodeJwtPayload(accessToken);
          if (payload) {
            setIsAuthenticated(true);
            setPayload(payload as AuthPayload);
            return;
          }
        }

        // 2. If access token is expired, check if refresh token is valid
        if (refreshToken && !isTokenExpired(refreshToken)) {
          try {
            const refreshResponse = await axios.post(
              `${import.meta.env.VITE_API_BASE_URL}refresh/`,
              { refresh: refreshToken }
            );
            // Abort if user logged out or another auth transition occurred while refreshing
            if (
              generation !== authGenerationRef.current ||
              localStorage.getItem("refreshToken") !== refreshToken
            ) {
              return;
            }
            const newAccessToken = refreshResponse.data.access;
            localStorage.setItem("accessToken", newAccessToken);
            if (refreshResponse.data.refresh) {
              localStorage.setItem("refreshToken", refreshResponse.data.refresh);
            }
            const { payload } = decodeJwtPayload(newAccessToken);
            if (payload) {
              setIsAuthenticated(true);
              setPayload(payload as AuthPayload);
              return;
            }
          } catch (refreshErr) {
            if (generation !== authGenerationRef.current) {
              return;
            }
            console.error("Auto refresh on startup failed:", refreshErr);
          }
        }

        if (generation !== authGenerationRef.current) {
          return;
        }

        // 3. If neither token is valid, wipe credentials cleanly
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        localStorage.removeItem("sidebar_collapsed");
        setIsAuthenticated(false);
        setPayload(null);
      } catch (error) {
        if (generation !== authGenerationRef.current) {
          return;
        }
        console.error("Auth check failed", error);
        setIsAuthenticated(false);
        setPayload(null);
      } finally {
        if (generation === authGenerationRef.current) {
          setIsLoading(false);
        }
      }
    };

    checkAuth();

    // Listen for auth token changes in other tabs sharing localStorage
    const handleStorage = (e: Event) => {
      if (e instanceof StorageEvent) {
        if (e.key !== null && e.key !== "accessToken" && e.key !== "refreshToken") {
          return;
        }
      }
      if (!localStorage.getItem("accessToken") && !localStorage.getItem("refreshToken")) {
        authGenerationRef.current += 1;
        setIsAuthenticated(false);
        setPayload(null);
        setIsLoading(false);
        navigate("/login");
        return;
      }
      checkAuth();
    };
    window.addEventListener("storage", handleStorage);

    // Explicit cross-tab channel so logout in any tab immediately logs out all tabs
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("xenon_auth_sync");
      authChannelRef.current = channel;
      channel.onmessage = (event) => {
        if (event.data?.type === "LOGOUT") {
          authGenerationRef.current += 1;
          setIsAuthenticated(false);
          setPayload(null);
          setIsLoading(false);
          navigate("/login");
        } else if (event.data?.type === "LOGIN") {
          checkAuth();
        }
      };
    }

    return () => {
      window.removeEventListener("storage", handleStorage);
      if (channel) {
        channel.close();
        authChannelRef.current = null;
      }
    };
  }, []);

  const finalizeLogin = (response: any) => {
    const accessToken = response.access;
    const refreshToken = response.refresh;
    if (accessToken && refreshToken) {
      authGenerationRef.current += 1;
      localStorage.setItem("accessToken", accessToken);
      localStorage.setItem("refreshToken", refreshToken);
      localStorage.setItem("user", JSON.stringify(response.user));
      lastActivityRef.current = Date.now();
      const { payload } = decodeJwtPayload();
      setIsAuthenticated(true);
      setPayload(payload as AuthPayload);
      authChannelRef.current?.postMessage({ type: "LOGIN" });
      navigate("/dashboard");
    } else {
      throw new Error("Login failed: No token received.");
    }
  };

  // Create the LOGIN function
  const login = async (loginData: loginData) => {
    const response = await loginApi(loginData); // Throws error on failure
    if (response?.requires2FA) {
      return response as TwoFactorChallengeResponse;
    }
    finalizeLogin(response);
  };

  const verify2FA = async (challengeToken: string, otp: string) => {
    const response = await verify2FAApi(challengeToken, otp);
    finalizeLogin(response);
  };

  // Create the LOGOUT function
  const logout = () => {
    const accessToken = localStorage.getItem("accessToken");
    const refreshToken = localStorage.getItem("refreshToken");
    if (accessToken || refreshToken) {
      const baseUrl = String(import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
      axios
        .post(
          `${baseUrl}/logout/`,
          { refresh: refreshToken },
          {
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          }
        )
        .catch(() => {
          // Best-effort server-side revocation; never block local logout
        });
    }
    authGenerationRef.current += 1;
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
    localStorage.removeItem("sidebar_collapsed");
    sessionStorage.removeItem("app_open_tabs");
    setIsAuthenticated(false);
    setPayload(null);
    authChannelRef.current?.postMessage({ type: "LOGOUT" });
    navigate("/login"); // Redirect to login
  };

  // Keep a stable ref to the latest logout so the idle-check interval below
  // (set up once per auth session) always calls the current implementation.
  logoutRef.current = logout;

  // Idle-timeout: force logout after IDLE_TIMEOUT_MS with no real mouse/keyboard
  // activity. Background polling (dashboard metrics, websockets, etc.) does NOT
  // count as activity and must not keep an unattended session alive.
  useEffect(() => {
    if (!IDLE_LOGOUT_ENABLED || !isAuthenticated) {
      return;
    }

    const getIdleTimeoutMs = () => {
      const savedMins = Number(localStorage.getItem("app_idle_timeout_minutes") || 0);
      const mins = savedMins > 0 ? savedMins : DEFAULT_IDLE_TIMEOUT_MINUTES;
      return mins * 60 * 1000;
    };

    const syncIdleTimeout = () => {
      getPublicGeneralSettingsApi()
        .then((res) => {
          const mins = Number(res?.jwtIdleTimeoutMinutes || 0);
          if (mins > 0) {
            localStorage.setItem("app_idle_timeout_minutes", String(mins));
          }
        })
        .catch(() => {});
    };

    syncIdleTimeout();
    window.addEventListener("sessionSettingsChanged", syncIdleTimeout);

    const initNow = Date.now();
    lastActivityRef.current = initNow;
    localStorage.setItem("app_last_activity", String(initNow));
    let lastStorageWrite = initNow;

    const markActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      // Share latest real user activity across all open tabs (throttled every 10s)
      // so an idle background tab never logs out a user actively working in another tab.
      if (now - lastStorageWrite >= 10_000) {
        lastStorageWrite = now;
        localStorage.setItem("app_last_activity", String(now));
      }

      // Tell the backend a real interaction happened, throttled so every
      // mousemove doesn't hit the network. This is what the server-side idle
      // check (JWT_IDLE_TIMEOUT) actually keys off -- background polling
      // never calls this, so it cannot keep an unattended session alive.
      if (now - lastActivityPingRef.current >= ACTIVITY_PING_INTERVAL_MS) {
        lastActivityPingRef.current = now;
        api
          .post("/session/activity/", {})
          .catch(() => {
            // Reset throttle on failure so the next interaction retries the ping
            lastActivityPingRef.current = 0;
          });
      }
    };

    ACTIVITY_EVENTS.forEach((evt) =>
      window.addEventListener(evt, markActivity, { passive: true })
    );

    const intervalId = window.setInterval(() => {
      const sharedLast = Number(localStorage.getItem("app_last_activity") || 0);
      const effectiveLastActivity = Math.max(lastActivityRef.current, sharedLast);
      if (Date.now() - effectiveLastActivity >= getIdleTimeoutMs()) {
        toast.dismiss();
        toast.warning("Session expired due to inactivity. Please log in again.", {
          toastId: "session-expired",
          autoClose: 5000,
        });
        logoutRef.current();
      }
    }, IDLE_CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener("sessionSettingsChanged", syncIdleTimeout);
      ACTIVITY_EVENTS.forEach((evt) =>
        window.removeEventListener(evt, markActivity)
      );
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated]);

  // Presence heartbeat: sends lightweight POST /sessions/heartbeat/ every 45s
  // while the app tab is visible. Separate from human activity / idle timeout.
  // Coordinated across all tabs via localStorage so opening N tabs still sends
  // only ~1 heartbeat per 45s for the browser session.
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    const HEARTBEAT_STORAGE_KEY = "lastHeartbeatSentAt";
    const MIN_HEARTBEAT_GAP_MS = 35 * 1000;

    const sendHeartbeat = () => {
      if (document.hidden || !localStorage.getItem("accessToken")) {
        return;
      }
      const now = Date.now();
      try {
        const lastSent = Number(localStorage.getItem(HEARTBEAT_STORAGE_KEY) || 0);
        if (now - lastSent < MIN_HEARTBEAT_GAP_MS) {
          return;
        }
        localStorage.setItem(HEARTBEAT_STORAGE_KEY, String(now));
      } catch {
        // Ignore storage errors and proceed
      }
      api.post("/sessions/heartbeat/", {}).catch(() => {
        // Non-blocking; 401/revocation is already handled by axiosInstance interceptor
      });
    };

    sendHeartbeat();
    const heartbeatInterval = window.setInterval(
      sendHeartbeat,
      SESSION_HEARTBEAT_INTERVAL_MS
    );

    const handleVisibility = () => {
      if (!document.hidden) {
        sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(heartbeatInterval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isAuthenticated]);

  // Provide all values to children
  return (
    <AuthContext.Provider
      value={{ isAuthenticated, isLoading, payload, login, verify2FA, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// Create a custom hook to easily use the context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
