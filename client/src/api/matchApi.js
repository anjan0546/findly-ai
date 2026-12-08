import { axiosInstance } from './axiosInstance';

export async function listMatches(params = {}) {
  const { data } = await axiosInstance.get('/matches', { params });
  return data;
}

export async function getMatchById(id) {
  const { data } = await axiosInstance.get(`/matches/${id}`);
  return data.data;
}

export async function rematchItem(itemId) {
  const { data } = await axiosInstance.post(`/matches/rematch/${itemId}`);
  return data.data;
}

export async function dismissMatch(id) {
  const { data } = await axiosInstance.patch(`/matches/${id}/dismiss`);
  return data.data;
}
