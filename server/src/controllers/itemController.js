import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Item } from '../models/Item.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { UPLOADS_DIR } from '../middleware/uploadMiddleware.js';
import { runIntakeAgent } from '../agents/intakeAgent.js';
import { orchestrator } from '../orchestrator/orchestrator.js';
import { canAccessPrivateEvidence, serializeItem } from '../utils/itemSerializer.js';

function parsePrivateEvidenceInput(rawInput) {
  if (!rawInput) return [];

  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new AppError('privateEvidence must be valid JSON', 400, 'INVALID_PRIVATE_EVIDENCE');
    }
  }

  if (!Array.isArray(parsed)) {
    throw new AppError('privateEvidence must be an array', 400, 'INVALID_PRIVATE_EVIDENCE');
  }

  const allowedTypes = ['exact_text', 'serial_or_id', 'descriptive_fact'];
  return parsed
    .filter((entry) => entry && (entry.label || entry.expectedValue))
    .map((entry) => {
      const label = String(entry.label || '').trim();
      const expectedValue = String(entry.expectedValue || '').trim();
      if (!label || !expectedValue) {
        throw new AppError(
          'Each private evidence item requires both a label and expectedValue',
          400,
          'INVALID_PRIVATE_EVIDENCE'
        );
      }
      return {
        evidenceId: entry.evidenceId || crypto.randomUUID(),
        label,
        type: allowedTypes.includes(entry.type) ? entry.type : 'descriptive_fact',
        expectedValue,
      };
    });
}

export async function createItem(req, res, next) {
  try {
    const { type, title, description, category, date } = req.body;
    const locationZone = req.body.locationZone || req.body.location?.zone;
    const locationDetails = req.body.locationDetails || req.body.location?.details || '';

    if (!type || !['lost', 'found'].includes(type)) {
      throw new AppError('Item type must be "lost" or "found"', 400, 'INVALID_TYPE');
    }
    if (!title || !description || !locationZone || !date) {
      throw new AppError(
        'title, description, locationZone, and date are required',
        400,
        'MISSING_FIELDS'
      );
    }

    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError('Invalid date format', 400, 'INVALID_DATE');
    }

    let privateEvidence = [];
    if (req.body.privateEvidence) {
      const parsedEvidence = parsePrivateEvidenceInput(req.body.privateEvidence);
      if (type !== 'found' && parsedEvidence.length > 0) {
        throw new AppError(
          'privateEvidence can only be attached to found-item reports',
          400,
          'PRIVATE_EVIDENCE_NOT_ALLOWED'
        );
      }
      privateEvidence = parsedEvidence;
    }

    const image = req.file
      ? {
          url: `/uploads/${req.file.filename}`,
          filename: req.file.filename,
          mimeType: req.file.mimetype,
          size: req.file.size,
        }
      : undefined;

    const item = await Item.create({
      organizationId: req.organizationId,
      reportedBy: req.user.id,
      type,
      title: title.trim(),
      description: description.trim(),
      category: category?.trim() || 'Other',
      image,
      location: {
        zone: locationZone.trim(),
        details: locationDetails.trim(),
      },
      date: parsedDate,
      privateEvidence,
      analysisStatus: 'pending',
      status: 'open',
    });

    // Run Gemini Intake Agent (non-fatal if Gemini fails; item stays saved)
    await runIntakeAgent(item, req.file || null);

    // Trigger event-driven matching via centralized orchestrator (non-fatal if matching fails)
    await orchestrator.onItemReported(item);

    await item.populate('reportedBy', 'name role');

    res.status(201).json({
      success: true,
      data: serializeItem(item, req.user, { includePrivateIfAuthorized: true }),
    });
  } catch (err) {
    next(err);
  }
}

export async function listItems(req, res, next) {
  try {
    const { type, status, category, zone, mine, q } = req.query;

    const filter = {
      organizationId: req.organizationId,
    };

    if (type && ['lost', 'found'].includes(type)) {
      filter.type = type;
    }
    if (status && ['open', 'matched', 'recovered', 'closed'].includes(status)) {
      filter.status = status;
    }
    if (category) {
      filter.category = category;
    }
    if (zone) {
      filter['location.zone'] = zone;
    }
    if (mine === 'true') {
      filter.reportedBy = req.user.id;
    }
    const andClauses = [
      {
        $or: [
          { isDemo: { $ne: true } },
          { isDemo: true, reportedBy: req.user.id },
        ],
      },
    ];

    if (q && q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      andClauses.push({
        $or: [
          { title: regex },
          { description: regex },
          { 'aiAnalysis.tags': regex },
          { 'aiAnalysis.brand': regex },
        ],
      });
    }

    filter.$and = andClauses;

    const items = await Item.find(filter)
      .populate('reportedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(100);

    // Public list endpoints NEVER include privateEvidence
    const serialized = items.map((item) =>
      serializeItem(item, req.user, { includePrivateIfAuthorized: false })
    );

    res.json({
      success: true,
      data: serialized,
    });
  } catch (err) {
    next(err);
  }
}

export async function getItemById(req, res, next) {
  try {
    // First fetch without privateEvidence, scoped strictly to organizationId
    const item = await Item.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    }).populate('reportedBy', 'name role');

    if (!item) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    if (item.isDemo && String(item.reportedBy?._id || item.reportedBy) !== String(req.user.id)) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    const authorizedForPrivate = canAccessPrivateEvidence(item, req.user);
    if (authorizedForPrivate) {
      const withPrivate = await Item.findOne({
        _id: item._id,
        organizationId: req.organizationId,
      })
        .select('+privateEvidence')
        .populate('reportedBy', 'name role');

      return res.json({
        success: true,
        data: serializeItem(withPrivate, req.user, { includePrivateIfAuthorized: true }),
      });
    }

    return res.json({
      success: true,
      data: serializeItem(item, req.user, { includePrivateIfAuthorized: false }),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateItem(req, res, next) {
  try {
    const item = await Item.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    }).select('+privateEvidence');

    if (!item) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    if (item.isDemo && String(item.reportedBy) !== String(req.user.id)) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    const isOwner = String(item.reportedBy) === String(req.user.id);
    const isStaffOrAdmin = req.user.role === 'staff' || req.user.role === 'admin';
    if (!isOwner && !isStaffOrAdmin) {
      throw new AppError('You are not authorized to update this item', 403, 'FORBIDDEN');
    }

    const { title, description, category, status, date } = req.body;
    const locationZone = req.body.locationZone || req.body.location?.zone;
    const locationDetails = req.body.locationDetails ?? req.body.location?.details;

    if (title !== undefined) item.title = String(title).trim();
    if (description !== undefined) item.description = String(description).trim();
    if (category !== undefined) item.category = String(category).trim();
    if (locationZone !== undefined) item.location.zone = String(locationZone).trim();
    if (locationDetails !== undefined) item.location.details = String(locationDetails).trim();

    if (date !== undefined) {
      const parsedDate = new Date(date);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new AppError('Invalid date format', 400, 'INVALID_DATE');
      }
      item.date = parsedDate;
    }

    if (status !== undefined) {
      if (!['open', 'closed'].includes(status)) {
        throw new AppError(
          'Status can only be updated to open or closed in this stage',
          400,
          'INVALID_STATUS'
        );
      }
      item.status = status;
    }

    if (req.body.privateEvidence !== undefined) {
      if (item.type !== 'found') {
        throw new AppError(
          'privateEvidence is only supported on found-item reports',
          400,
          'PRIVATE_EVIDENCE_NOT_ALLOWED'
        );
      }
      item.privateEvidence = parsePrivateEvidenceInput(req.body.privateEvidence);
    }

    await item.save();

    if (item.status === 'open') {
      await orchestrator.onItemUpdated(item);
    }

    await item.populate('reportedBy', 'name role');

    res.json({
      success: true,
      data: serializeItem(item, req.user, { includePrivateIfAuthorized: true }),
    });
  } catch (err) {
    next(err);
  }
}

export async function retryItemAnalysis(req, res, next) {
  try {
    const item = await Item.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    });

    if (!item) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    if (item.isDemo && String(item.reportedBy) !== String(req.user.id)) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    const isOwner = String(item.reportedBy) === String(req.user.id);
    const isStaffOrAdmin = req.user.role === 'staff' || req.user.role === 'admin';
    if (!isOwner && !isStaffOrAdmin) {
      throw new AppError('You are not authorized to retry AI analysis for this item', 403, 'FORBIDDEN');
    }

    item.analysisStatus = 'pending';
    item.analysisError = null;
    await item.save();

    let fileMeta = null;
    if (item.image?.filename && item.image?.mimeType) {
      const safeFilename = path.basename(item.image.filename);
      const resolvedPath = path.join(UPLOADS_DIR, safeFilename);
      if (fs.existsSync(resolvedPath)) {
        fileMeta = {
          path: resolvedPath,
          mimetype: item.image.mimeType,
        };
      }
    }

    await runIntakeAgent(item, fileMeta);
    await item.populate('reportedBy', 'name role');

    res.json({
      success: true,
      data: serializeItem(item, req.user, { includePrivateIfAuthorized: false }),
    });
  } catch (err) {
    next(err);
  }
}
