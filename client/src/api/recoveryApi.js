import { axiosInstance } from './axiosInstance';

export async function initiateRecoverySession(claimId) {
  const { data } = await axiosInstance.post(`/recovery/claim/${claimId}/session`);
  return data.data;
}

export async function getRecoveryForClaim(claimId) {
  const { data } = await axiosInstance.get(`/recovery/claim/${claimId}`);
  return data.data;
}

export async function issueReceiverCredentials(claimId) {
  const { data } = await axiosInstance.post(`/recovery/claim/${claimId}/credentials`);
  return data.data;
}

export async function verifyHandover(payload) {
  const { data } = await axiosInstance.post('/recovery/verify', payload);
  return data.data;
}

export async function confirmRecoveryHandover(recoveryId) {
  const { data } = await axiosInstance.post(`/recovery/${recoveryId}/confirm`);
  return data.data;
}
