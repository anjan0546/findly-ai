import { AgentJob } from '../models/AgentJob.js';
import { runMatcherAgent } from '../agents/matcherAgent.js';
import { coordinatorAgent } from '../agents/coordinatorAgent.js';

async function executeMatchingJob({ organizationId, eventId, eventType, targetItem }) {
  let job = await AgentJob.findOne({ eventId });

  // Prevent duplicate execution for already completed or currently running events
  if (job && (job.status === 'completed' || job.status === 'running')) {
    return { skipped: true, job, matches: [] };
  }

  if (!job) {
    try {
      job = await AgentJob.create({
        organizationId,
        eventId,
        eventType,
        agentName: 'MatcherAgent',
        targetItemId: targetItem._id || targetItem.id,
        status: 'running',
        attempts: 1,
      });
    } catch (err) {
      if (err.code === 11000) {
        return { skipped: true, job: null, matches: [] };
      }
      throw err;
    }
  } else {
    job.status = 'running';
    job.attempts += 1;
    job.lastError = null;
    await job.save();
  }

  try {
    const result = await runMatcherAgent(targetItem);
    job.status = 'completed';
    job.resultSummary = `Evaluated item ${result.evaluatedItemId}; upserted ${result.matchesUpserted} match(es).`;
    job.completedAt = new Date();
    await job.save();

    return { skipped: false, job, ...result };
  } catch (error) {
    job.status = 'failed';
    job.lastError = error?.message || 'MatcherAgent execution failed';
    await job.save();

    console.error(`[Orchestrator] ${eventType} failed for event ${eventId}:`, job.lastError);
    return { skipped: false, error: job.lastError, job, matches: [] };
  }
}

async function recordWorkflowEvent({
  organizationId,
  eventId,
  eventType,
  agentName,
  targetItemId = null,
  targetClaimId = null,
  summary,
}) {
  try {
    await AgentJob.findOneAndUpdate(
      { eventId },
      {
        $setOnInsert: {
          organizationId,
          eventId,
          eventType,
          agentName,
          targetItemId,
          targetClaimId,
          status: 'completed',
          attempts: 1,
          resultSummary: summary,
          completedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.error(`[Orchestrator] Failed to record ${eventType} (${eventId}):`, err.message);
  }
}

export const orchestrator = {
  async onItemReported(item) {
    const eventId = `item_reported:${String(item._id)}`;
    const result = await executeMatchingJob({
      organizationId: item.organizationId,
      eventId,
      eventType: 'onItemReported',
      targetItem: item,
    });
    for (const match of result.matches || []) {
      await orchestrator.onMatchCreated(match);
    }
    return result;
  },

  async onItemUpdated(item) {
    const version = item.updatedAt ? new Date(item.updatedAt).getTime() : Date.now();
    const eventId = `item_updated:${String(item._id)}:${version}`;
    const result = await executeMatchingJob({
      organizationId: item.organizationId,
      eventId,
      eventType: 'onItemUpdated',
      targetItem: item,
    });
    for (const match of result.matches || []) {
      await orchestrator.onMatchCreated(match);
    }
    return result;
  },

  async onRematchRequested(item) {
    const eventId = `rematch:${String(item._id)}:${Date.now()}`;
    const result = await executeMatchingJob({
      organizationId: item.organizationId,
      eventId,
      eventType: 'onRematchRequested',
      targetItem: item,
    });
    for (const match of result.matches || []) {
      await orchestrator.onMatchCreated(match);
    }
    return result;
  },

  async onMatchCreated(match) {
    const eventId = `match_created:${String(match._id)}`;
    await recordWorkflowEvent({
      organizationId: match.organizationId,
      eventId,
      eventType: 'onMatchCreated',
      agentName: 'MatcherAgent',
      targetItemId: match.lostItemId,
      summary: `Match ${match._id} recorded (similarity=${match.similarityScore}%, visualConsistency=${match.visualConsistency}).`,
    });
  },

  async onClaimInitiated(claim) {
    const eventId = `claim_initiated:${String(claim._id)}`;
    await recordWorkflowEvent({
      organizationId: claim.organizationId,
      eventId,
      eventType: 'onClaimInitiated',
      agentName: 'VerifierAgent',
      targetItemId: claim.foundItemId,
      targetClaimId: claim._id,
      summary: `Claim ${claim._id} initiated with ${claim.questions?.length || 0} verification question(s); status=${claim.status}.`,
    });
  },

  async onVerificationSubmitted(claim) {
    const eventId = `verification_submitted:${String(claim._id)}`;
    await recordWorkflowEvent({
      organizationId: claim.organizationId,
      eventId,
      eventType: 'onVerificationSubmitted',
      agentName: 'VerifierAgent',
      targetItemId: claim.foundItemId,
      targetClaimId: claim._id,
      summary: `Answers evaluated (${claim.deterministicResult?.matchedChecks || 0}/${claim.deterministicResult?.totalChecks || 0} deterministic checks); routed to ${claim.status}.`,
    });
  },

  async onClaimReviewed(claim) {
    const eventId = `claim_reviewed:${String(claim._id)}:${claim.humanReview?.decision || 'pending'}`;
    await recordWorkflowEvent({
      organizationId: claim.organizationId,
      eventId,
      eventType: 'onClaimReviewed',
      agentName: 'HumanReviewer',
      targetItemId: claim.foundItemId,
      targetClaimId: claim._id,
      summary: `Claim ${claim._id} ${claim.humanReview?.decision} by human reviewer.`,
    });

    if (claim.status === 'approved') {
      return orchestrator.onRecoveryInitiated(claim, claim.humanReview?.reviewedBy);
    }
    return null;
  },

  async onRecoveryInitiated(claim, actorId) {
    const recovery = await coordinatorAgent.initiateRecoveryForApprovedClaim(claim, actorId);
    await recordWorkflowEvent({
      organizationId: claim.organizationId,
      eventId: `recovery_initiated:${recovery.recoveryId}`,
      eventType: 'onRecoveryInitiated',
      agentName: 'CoordinatorAgent',
      targetItemId: claim.foundItemId,
      targetClaimId: claim._id,
      summary: `Recovery session ${recovery.recoveryId} created for approved claim ${claim._id}.`,
    });
    return recovery;
  },

  async onHandoverVerified(recovery) {
    await coordinatorAgent.notifyHandoverVerified(recovery);
    await recordWorkflowEvent({
      organizationId: recovery.organizationId,
      eventId: `handover_verified:${recovery.recoveryId}`,
      eventType: 'onHandoverVerified',
      agentName: 'CoordinatorAgent',
      targetItemId: recovery.foundItemId?._id || recovery.foundItemId,
      targetClaimId: recovery.claimId,
      summary: `Handover ${recovery.recoveryId} verified via ${recovery.verifiedMethod}.`,
    });
  },

  async onRecoveryCompleted(recovery) {
    await coordinatorAgent.notifyRecoveryCompleted(recovery);
    await recordWorkflowEvent({
      organizationId: recovery.organizationId,
      eventId: `recovery_completed:${recovery.recoveryId}`,
      eventType: 'onRecoveryCompleted',
      agentName: 'CoordinatorAgent',
      targetItemId: recovery.foundItemId?._id || recovery.foundItemId,
      targetClaimId: recovery.claimId,
      summary: `Recovery ${recovery.recoveryId} completed with mutual confirmation.`,
    });
  },

  /**
   * Picks up any pending/interrupted matching jobs after a server restart.
   */
  async recoverPendingJobs() {
    try {
      const staleJobs = await AgentJob.find({
        eventType: { $in: ['onItemReported', 'onItemUpdated', 'onRematchRequested'] },
        status: { $in: ['pending', 'running'] },
        attempts: { $lt: 3 },
      })
        .sort({ createdAt: 1 })
        .limit(20);

      for (const job of staleJobs) {
        await executeMatchingJob({
          organizationId: job.organizationId,
          eventId: job.eventId,
          eventType: job.eventType,
          targetItem: { _id: job.targetItemId, organizationId: job.organizationId },
        });
      }
    } catch (err) {
      console.error('[Orchestrator] Failed to recover pending jobs:', err.message);
    }
  },
};
