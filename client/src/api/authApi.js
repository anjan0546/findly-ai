import { axiosInstance } from './axiosInstance';

export async function fetchPublicOrganizations() {
  const { data } = await axiosInstance.get('/orgs/public');
  return data.data;
}

export async function registerUser(payload) {
  const { data } = await axiosInstance.post('/auth/register', payload);
  return data.data;
}

export async function loginUser(payload) {
  const { data } = await axiosInstance.post('/auth/login', payload);
  return data.data;
}

export async function fetchCurrentUser() {
  const { data } = await axiosInstance.get('/auth/me');
  return data.data;
}
