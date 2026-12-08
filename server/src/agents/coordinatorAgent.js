import { Notification } from '../models/Notification.js';
import { createRecoverySession } from '../services/recoveryService.js';

async function sendIdempotentNotification({
  organizationId,
  userId,
  eventKey,
  type,
  title,
  message,
  relatedClaimId = null,
  relatedRecoveryId = null,
}) {
  try {
    await Notification.findOneAndUpdate(
      { userId, eventKey },
      {
        $setOnInsert: {
          organizationId,
          userId,
          eventKey,
          type,
          title,
          message,
          relatedClaimId,
          relatedRecoveryId,
          deliveryStatus: 'sent',
          deliveredAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.error(`[CoordinatorAgent] Notification failed (${eventKey}):`, err.message);
  }
}

export const coordinatorAgent = {
  async initiateRecoveryForApprovedClaim(claim, actorId) {
    const { recovery, created } = await createRecoverySession({ claim, actorId });

    if (created) {
      await Promise.all([
        sendIdempotentNotification({
          organizationId: claim.organizationId,
          userId: claim.claimantId,
          eventKey: `recovery_ready:${recovery.recoveryId}:receiver`,
          type: 'recovery_ready',
          title: 'Claim approved — QR handover ready',
          message: `Recovery ${recovery.recoveryId} is ready. Open your recovery pass to show the QR code to the finder.`,
          relatedClaimId: claim._id,
          relatedRecoveryId: recovery.recoveryId,
        }),
        sendIdempotentNotification({
          organizationId: claim.organizationId,
          userId: claim.finderId,
          eventKey: `recovery_ready:${recovery.recoveryId}:finder`,
          type: 'recovery_ready',
          title: 'Handover ready — Scan receiver QR',
          message: `Claim approved. Use the Finder Scanner (${recovery.recoveryId}) when handing over the item.`,
          relatedClaimId: claim._id,
          relatedRecoveryId: recovery.recoveryId,
        }),
      ]);
    }

    return recovery;
  },

  async notifyHandoverVerified(recovery) {
    await Promise.all([
      sendIdempotentNotification({
        organizationId: recovery.organizationId,
        userId: recovery.receiverId,
        eventKey: `handover_verified:${recovery.recoveryId}:receiver`,
        type: 'handover_verified',
        title: 'Handover credential verified',
        message: `Finder verified your ${recovery.verifiedMethod?.toUpperCase()} code for ${recovery.recoveryId}. Please confirm receipt.`,
        relatedClaimId: recovery.claimId,
        relatedRecoveryId: recovery.recoveryId,
      }),
      sendIdempotentNotification({
        organizationId: recovery.organizationId,
        userId: recovery.finderId,
        eventKey: `handover_verified:${recovery.recoveryId}:finder`,
        type: 'handover_verified',
        title: 'Credential verified — Confirm handover',
        message: `Credential verified for ${recovery.recoveryId}. Confirm physical handover to complete recovery.`,
        relatedClaimId: recovery.claimId,
        relatedRecoveryId: recovery.recoveryId,
      }),
    ]);
  },

  async notifyRecoveryCompleted(recovery) {
    await Promise.all([
      sendIdempotentNotification({
        organizationId: recovery.organizationId,
        userId: recovery.receiverId,
        eventKey: `recovery_completed:${recovery.recoveryId}:receiver`,
        type: 'recovery_completed',
        title: 'Item recovery completed',
        message: `Recovery ${recovery.recoveryId} is complete. Your item has been marked recovered.`,
        relatedClaimId: recovery.claimId,
        relatedRecoveryId: recovery.recoveryId,
      }),
      sendIdempotentNotification({
        organizationId: recovery.organizationId,
        userId: recovery.finderId,
        eventKey: `recovery_completed:${recovery.recoveryId}:finder`,
        type: 'recovery_completed',
        title: 'Item recovery completed',
        message: `Thank you! Recovery ${recovery.recoveryId} is complete and recorded.`,
        relatedClaimId: recovery.claimId,
        relatedRecoveryId: recovery.recoveryId,
      }),
    ]);
  },
};
