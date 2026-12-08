import { createContext, useContext, useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  loginApi,
  verify2FAApi,
  type loginData,
  type TwoFactorChallengeResponse,
} from "../api/loginAPi/login";
import { decodeJwtPayload, isTokenExpired } from "../helper/decrypt";

// Define the shape of the user data (from the token)
interface AuthPayload {
  user_id: number;
  username: string;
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

// Create the "Provider" component
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [payload, setPayload] = useState<AuthPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true); // Start in loading state
  const authGenerationRef = useRef(0);
  const authChannelRef = useRef<BroadcastChannel | null>(null);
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

    // Listen for auth token changes in other tabs via storage event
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
      axios
        .post(
          `${import.meta.env.VITE_API_BASE_URL}logout/`,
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
