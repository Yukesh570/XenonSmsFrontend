import api from "../../api/axiosInstance";
import type { ContactType } from "../notificationRuleApi/notificationRuleApi";

export interface ClientContactData {
  id?: number;
  client: number | null;
  client_name?: string;
  name: string;
  designation?: string;
  email?: string;
  phone?: string;
  contactType: ContactType;
  isPrimary: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// GET
export const getClientContactsApi = async (
  module: string,
  page: number = 1,
  pageSize: number = 10,
  searchParams?: Record<string, any>
): Promise<PaginatedResponse<ClientContactData>> => {
  const params: any = {
    page: page,
    page_size: pageSize,
    ...searchParams,
  };
  const response = await api.get(`/clientcontact/${module}/`, { params });
  return response.data;
};

// GET single
export const getClientContactApi = async (
  id: number,
  module: string
): Promise<ClientContactData> => {
  const response = await api.get(`/clientcontact/${module}/${id}/`);
  return response.data;
};

// POST
export const createClientContactApi = async (
  data: any,
  module: string
): Promise<ClientContactData> => {
  const response = await api.post(`/clientcontact/${module}/`, data);
  return response.data;
};

// PUT
export const updateClientContactApi = async (
  id: number,
  data: any,
  module: string
): Promise<ClientContactData> => {
  const response = await api.put(`/clientcontact/${module}/${id}/`, data);
  return response.data;
};

// PATCH
export const patchClientContactApi = async (
  id: number,
  data: any,
  module: string
): Promise<ClientContactData> => {
  const response = await api.patch(`/clientcontact/${module}/${id}/`, data);
  return response.data;
};

// DELETE
export const deleteClientContactApi = async (
  id: number,
  module: string
): Promise<void> => {
  await api.delete(`/clientcontact/${module}/${id}/`);
};
