import { axiosInstance } from './axiosInstance';

export async function fetchDemoStatus() {
  const { data } = await axiosInstance.get('/demo/status');
  return data.data;
}

export async function seedPersonalDemo() {
  const { data } = await axiosInstance.post('/demo/seed');
  return data.data;
}

export async function clearPersonalDemo() {
  const { data } = await axiosInstance.delete('/demo');
  return data.data;
}
