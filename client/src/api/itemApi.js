import { axiosInstance } from './axiosInstance';

export async function createItem(formData) {
  const { data } = await axiosInstance.post('/items', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data.data;
}

export async function listItems(params = {}) {
  const { data } = await axiosInstance.get('/items', { params });
  return data.data;
}

export async function getItemById(id) {
  const { data } = await axiosInstance.get(`/items/${id}`);
  return data.data;
}

export async function updateItem(id, payload) {
  const { data } = await axiosInstance.patch(`/items/${id}`, payload);
  return data.data;
}

export async function retryItemAnalysis(id) {
  const { data } = await axiosInstance.post(`/items/${id}/retry-analysis`);
  return data.data;
}
