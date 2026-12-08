import { axiosInstance } from './axiosInstance';

export async function createClaim(matchId) {
  const { data } = await axiosInstance.post('/claims', { matchId });
  return data.data;
}

export async function listClaims() {
  const { data } = await axiosInstance.get('/claims');
  return data.data;
}

export async function getClaimById(id) {
  const { data } = await axiosInstance.get(`/claims/${id}`);
  return data.data;
}

export async function submitClaimAnswers(id, answers) {
  const { data } = await axiosInstance.post(`/claims/${id}/answers`, { answers });
  return data.data;
}

export async function getClaimForReview(id) {
  const { data } = await axiosInstance.get(`/claims/${id}/review`);
  return data.data;
}

export async function reviewClaim(id, payload) {
  const { data } = await axiosInstance.patch(`/claims/${id}/review`, payload);
  return data.data;
}
