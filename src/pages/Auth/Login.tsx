import React, { useState, useContext, useEffect } from "react";
import { Eye, EyeOff, AlertCircle, Sun, Moon, Palette, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import { useAuth } from "../../context/AuthContext";
import { ThemeContext } from "../../context/themeContext";
import FullLogo from "../../assets/logos/logo.svg";
import { resend2FAApi, type TwoFactorChallengeResponse } from "../../api/loginAPi/login";

import { 
  getPublicGeneralSettingsApi, 
  getPublicDashboardImageApi 
} from "../../api/settingApi/generalSettingsApi/generalSettingsApi";

const Login = () => {
  const { theme, toggleTheme, primaryColor, changePrimaryColor } = useContext(ThemeContext);

  const [formData, setFormData] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [twoFactor, setTwoFactor] = useState<TwoFactorChallengeResponse | null>(null);
  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState("");

  const [companyName, setCompanyName] = useState(() => localStorage.getItem("app_login_name") || "Xenon SMS");
  const [logoUrl, setLogoUrl] = useState(() => localStorage.getItem("app_login_logo") || FullLogo);

  const { login, verify2FA } = useAuth();
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    document.title = `${companyName} Login`;

    const handleBrandingUpdate = () => {
       const cachedName = localStorage.getItem("app_login_name");
       const cachedLogo = localStorage.getItem("app_login_logo");
       if (cachedName) setCompanyName(cachedName);
       if (cachedLogo) {
           setLogoUrl(cachedLogo);
       }
    };
    window.addEventListener("BrandingUpdated", handleBrandingUpdate);

    getPublicGeneralSettingsApi()
      .then((res) => {
        if (res && res.companyName && res.companyName !== companyName) {
          setCompanyName(res.companyName);
          localStorage.setItem("app_login_name", res.companyName);
          document.title = `${res.companyName} Login`;
        }
        if (res?.defaultTimezone) localStorage.setItem("app_timezone", res.defaultTimezone);
        if (res?.dateFormat) localStorage.setItem("app_date_format", res.dateFormat);
        if (res?.datetimeFormat) localStorage.setItem("app_datetime_format", res.datetimeFormat);
      })
      .catch(() => {
        console.warn("Backend unreachable. Using cached branding.");
      });

    getPublicDashboardImageApi()
      .then((res) => {
        if (res && res.image) {
          const imageBase = import.meta.env.VITE_IMAGE_URL || "";
          const fullImageUrl = `${imageBase}${res.image}`;
          if (fullImageUrl !== logoUrl) {
            setLogoUrl(fullImageUrl);
            localStorage.setItem("app_login_logo", fullImageUrl);
          }
        }
      })
      .catch(() => {});
      
    return () => window.removeEventListener("BrandingUpdated", handleBrandingUpdate);
  }, [companyName, logoUrl]); 

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (errorMessage) setErrorMessage("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.username.trim()) {
      toast.error("Username is required.");
      return;
    }
    if (!formData.password.trim()) {
      toast.error("Password is required.");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    setInfoMessage("");
    try {
      const result = await login({ username: formData.username, password: formData.password });
      if (result && result.requires2FA) {
        setTwoFactor(result);
        setOtp("");
        if (result.method === "TOTP") {
          setResendCooldown(0);
          setInfoMessage("Open your Authenticator app (Google Authenticator / Authy) and enter the 6-digit code.");
        } else {
          setResendCooldown(60);
          setInfoMessage(`We sent a 6-digit verification code to ${result.maskedEmail}`);
        }
      }
    } catch (error: any) {
      if (!error?.response) {
        if (error?.code === "ECONNABORTED") {
          setErrorMessage("Connection timed out. The server is not responding.");
        } else {
          setErrorMessage("Unable to connect to the server. Please verify the backend is running.");
        }
      } else if (error.response.status >= 500 || error.response.status === 404) {
        setErrorMessage(
          error.response?.data?.detail ||
            "Server is currently unavailable. Please try again later."
        );
      } else {
        const backendMessage =
          error.response?.data?.detail || error.response?.data?.error;
        setErrorMessage(
          backendMessage || "Invalid username or password. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactor) return;
    if (!otp.trim() || otp.trim().length !== 6) {
      toast.error("Please enter the 6-digit verification code.");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      await verify2FA(twoFactor.challengeToken, otp.trim());
    } catch (error: any) {
      const backendMessage =
        error?.response?.data?.detail || error?.response?.data?.error;
      setErrorMessage(backendMessage || "Invalid or expired verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!twoFactor || resendCooldown > 0) return;
    setErrorMessage("");
    setInfoMessage("");
    try {
      const res = await resend2FAApi(twoFactor.challengeToken);
      setResendCooldown(60);
      setInfoMessage(
        `A new 6-digit code was sent to ${res.maskedEmail || twoFactor.maskedEmail}`
      );
    } catch (error: any) {
      setErrorMessage(
        error?.response?.data?.detail || "Could not resend verification code."
      );
    }
  };

  const handleColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    changePrimaryColor(e.target.value);
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-secondary dark:bg-gray-900 relative overflow-hidden transition-colors duration-300">
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 rounded-full mix-blend-multiply filter blur-[100px] opacity-20 animate-pulse dark:opacity-10" style={{ backgroundColor: primaryColor }} />
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full mix-blend-multiply filter blur-[100px] opacity-20 animate-pulse dark:opacity-10" style={{ backgroundColor: primaryColor, animationDelay: "2s" }} />

      <div className="absolute top-6 right-6 flex items-center gap-3 z-20">
        <div className="relative group">
          <div className="h-10 w-10 rounded-full bg-white dark:bg-gray-800 shadow-md flex items-center justify-center border border-gray-200 dark:border-gray-700 cursor-pointer hover:scale-105 transition-transform">
            <Palette size={20} className="text-gray-600 dark:text-gray-300" />
            <input type="color" value={primaryColor} onChange={handleColorChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" title="Change Theme Color" />
          </div>
        </div>

        <button onClick={toggleTheme} className="h-10 w-10 rounded-full bg-white dark:bg-gray-800 shadow-md flex items-center justify-center border border-gray-200 dark:border-gray-700 hover:scale-105 transition-transform text-gray-600 dark:text-gray-300" title="Toggle Dark Mode">
          {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </div>

      <div className="w-full max-w-md p-8 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 z-10 relative animate-in fade-in zoom-in-95 duration-300">
        <div className="text-center mb-6">
          <div className="flex justify-center -mb-3 h-24">
            <img src={logoUrl} alt={`${companyName} Logo`} className="h-full w-auto max-w-[250px] object-contain transition-transform hover:scale-105 duration-300" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          </div>

          <h1 className="text-2xl font-bold text-gray-900 dark:text-white relative z-10 mt-3">
            {twoFactor ? "Two-Step Verification" : `${companyName} Login`}
          </h1>
          <p className="text-sm text-text-secondary dark:text-gray-400 mt-2">
            {twoFactor
              ? twoFactor.method === "TOTP"
                ? "Enter the 6-digit code from your Authenticator app"
                : "Enter the 6-digit code sent to your email"
              : "Enter your credentials to access your account"}
          </p>
        </div>

        {twoFactor ? (
          <form className="space-y-6" onSubmit={handleVerifyOtp} noValidate>
            {infoMessage && (
              <div className="flex items-start p-4 text-sm bg-blue-50 border border-blue-200 rounded-lg dark:bg-blue-900/10 dark:border-blue-800 animate-in fade-in slide-in-from-top-2">
                <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 mr-3 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-medium text-blue-800 dark:text-blue-300">
                    {twoFactor.method === "TOTP" ? "Authenticator App" : "Verification Code Sent"}
                  </h3>
                  <p className="mt-1 text-blue-700 dark:text-blue-400">{infoMessage}</p>
                </div>
              </div>
            )}
            {errorMessage && (
              <div className="flex items-start p-4 text-sm bg-red-50 border border-red-200 rounded-lg dark:bg-red-900/10 dark:border-red-800 animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 mr-3 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-medium text-red-800 dark:text-red-300">Verification Failed</h3>
                  <p className="mt-1 text-red-700 dark:text-red-400">{errorMessage}</p>
                </div>
              </div>
            )}

            <Input
              label="Verification Code"
              type="text"
              name="otp"
              id="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                if (errorMessage) setErrorMessage("");
              }}
              placeholder="000000"
              required
              className="py-3 text-center tracking-[0.3em] text-base font-mono font-semibold"
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full py-3 text-base font-semibold transition-all duration-200"
              style={{ boxShadow: `0 8px 20px -6px ${primaryColor}80` }}
              disabled={loading || otp.length !== 6}
            >
              {loading ? "Verifying..." : "Verify & Sign In"}
            </Button>

            <div className="flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                onClick={() => {
                  setTwoFactor(null);
                  setOtp("");
                  setErrorMessage("");
                  setInfoMessage("");
                  setResendCooldown(0);
                }}
                className="text-text-secondary hover:text-text-primary dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              >
                ← Back to Login
              </button>

              {twoFactor.method !== "TOTP" && (
                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={handleResendOtp}
                  className="text-primary font-medium hover:underline disabled:opacity-50 disabled:no-underline transition-colors"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend Code"}
                </button>
              )}
            </div>
          </form>
        ) : (
        <form className="space-y-6" onSubmit={handleSubmit} noValidate>
          {errorMessage && (
            <div className="flex items-start p-4 text-sm bg-red-50 border border-red-200 rounded-lg dark:bg-red-900/10 dark:border-red-800 animate-in fade-in slide-in-from-top-2">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 mr-3 flex-shrink-0" />
              <div className="flex-1">
                <h3 className="font-medium text-red-800 dark:text-red-300">Login Failed</h3>
                <p className="mt-1 text-red-700 dark:text-red-400">{errorMessage}</p>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <Input label="Username" type="text" name="username" id="username" value={formData.username} onChange={handleChange} placeholder="Enter your username" required className="py-3" />

            <Input label="Password" type={showPassword ? "text" : "password"} name="password" id="password" value={formData.password} onChange={handleChange} placeholder="Enter your password" required className="py-3" rightIcon={
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 focus:outline-none transition-colors">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              }
            />
          </div>

          <Button type="submit" variant="primary" className="w-full py-3 text-base font-semibold transition-all duration-200" style={{ boxShadow: `0 8px 20px -6px ${primaryColor}80` }} disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </form>
        )}

        <div className="mt-8 text-center">
          <p className="text-xs text-gray-400 dark:text-gray-500">
            © {currentYear} {companyName}. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;