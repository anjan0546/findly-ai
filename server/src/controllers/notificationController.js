import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function listNotifications(req, res, next) {
  try {
    const filter = {
      organizationId: req.organizationId,
      userId: req.user.id,
    };
    if (req.query.unreadOnly === 'true') {
      filter.isRead = false;
    }

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    res.json({
      success: true,
      data: notifications.map((n) => ({
        id: String(n._id),
        type: n.type,
        title: n.title,
        message: n.message,
        relatedClaimId: n.relatedClaimId ? String(n.relatedClaimId) : null,
        relatedRecoveryId: n.relatedRecoveryId || null,
        isRead: Boolean(n.isRead),
        createdAt: n.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid notification id', 400, 'INVALID_ID');
    }

    const updated = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId: req.organizationId,
        userId: req.user.id,
      },
      { $set: { isRead: true } },
      { new: true }
    ).lean();

    if (!updated) {
      throw new AppError('Notification not found', 404, 'NOT_FOUND');
    }

    res.json({
      success: true,
      data: { id: String(updated._id), isRead: updated.isRead },
    });
  } catch (err) {
    next(err);
  }
}
