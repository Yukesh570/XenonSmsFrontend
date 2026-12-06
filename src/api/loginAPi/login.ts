import api from "../axiosInstance";

export interface registerData {
  username: string;
  email: string;
  password: string;
  confirm_password: string;
  phone: string;
  userType: string;
}

export interface loginData {
  username: string;
  password: string;
}



export interface TwoFactorChallengeResponse {
  requires2FA: true;
  method?: "EMAIL" | "TOTP";
  challengeToken: string;
  maskedEmail: string;
  expiresInSeconds: number;
}

export interface TotpSetupResponse {
  secret: string;
  otpauthUrl: string;
}

export const registerApi = async (registerData:registerData): Promise<any> => {
  const response = await api.post("/register/",registerData);
  console.log("response.data===",response.data);
  return response.data;
};
export const loginApi = async (loginData:loginData): Promise<any> => {
  const response = await api.post("/login/",loginData);
  console.log("response.data===",response.data);
  return response.data;
};

export const verify2FAApi = async (challengeToken: string, otp: string): Promise<any> => {
  const response = await api.post("/login/verify-2fa/", { challengeToken, otp });
  return response.data;
};

export const resend2FAApi = async (challengeToken: string): Promise<any> => {
  const response = await api.post("/login/resend-2fa/", { challengeToken });
  return response.data;
};

export const toggle2FAApi = async (enabled: boolean, password: string): Promise<any> => {
  const response = await api.post("/2fa/toggle/", { enabled, password });
  return response.data;
};

export const setupTOTPApi = async (password: string): Promise<TotpSetupResponse> => {
  const response = await api.post("/2fa/totp/setup/", { password });
  return response.data;
};

export const confirmTOTPApi = async (otp: string): Promise<any> => {
  const response = await api.post("/2fa/totp/confirm/", { otp });
  return response.data;
};


