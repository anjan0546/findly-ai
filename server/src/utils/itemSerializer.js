/**
 * Determines whether the authenticated viewer is allowed to see privateEvidence.
 * Only the finder (reportedBy) or campus staff/admin in the SAME organization may access it.
 */
export function canAccessPrivateEvidence(item, viewer) {
  if (!item || !viewer) return false;
  if (String(item.organizationId) !== String(viewer.organizationId)) return false;
  if (item.type !== 'found') return false;

  const reporterId = String(item.reportedBy?._id || item.reportedBy);
  const isFinder = reporterId === String(viewer.id);
  const isStaffOrAdmin = viewer.role === 'staff' || viewer.role === 'admin';

  return isFinder || isStaffOrAdmin;
}

/**
 * Reusable item serializer that strips privateEvidence from public/unauthorized responses
 * and ensures no internal filesystem paths are leaked.
 */
export function serializeItem(itemDoc, viewer = null, options = {}) {
  const { includePrivateIfAuthorized = false } = options;
  const raw = typeof itemDoc.toObject === 'function' ? itemDoc.toObject() : { ...itemDoc };

  const authorizedForPrivate =
    includePrivateIfAuthorized && canAccessPrivateEvidence(raw, viewer);

  const sanitized = {
    id: String(raw._id),
    organizationId: String(raw.organizationId),
    reportedBy:
      raw.reportedBy && typeof raw.reportedBy === 'object' && raw.reportedBy._id
        ? {
            id: String(raw.reportedBy._id),
            name: raw.reportedBy.name,
            role: raw.reportedBy.role,
          }
        : String(raw.reportedBy),
    type: raw.type,
    title: raw.title,
    description: raw.description,
    category: raw.category,
    image: raw.image?.url
      ? {
          url: raw.image.url,
          mimeType: raw.image.mimeType || null,
          size: raw.image.size || null,
        }
      : null,
    location: {
      zone: raw.location?.zone || '',
      details: raw.location?.details || '',
    },
    date: raw.date,
    aiAnalysis: {
      category: raw.aiAnalysis?.category ?? null,
      brand: raw.aiAnalysis?.brand ?? null,
      color: Array.isArray(raw.aiAnalysis?.color) ? raw.aiAnalysis.color : [],
      distinctiveFeatures: Array.isArray(raw.aiAnalysis?.distinctiveFeatures)
        ? raw.aiAnalysis.distinctiveFeatures
        : [],
      extractedText: raw.aiAnalysis?.extractedText ?? null,
      tags: Array.isArray(raw.aiAnalysis?.tags) ? raw.aiAnalysis.tags : [],
      analyzedAt: raw.aiAnalysis?.analyzedAt ?? null,
    },
    analysisStatus: raw.analysisStatus,
    status: raw.status,
    isDemo: Boolean(raw.isDemo),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };

  if (authorizedForPrivate && Array.isArray(raw.privateEvidence)) {
    sanitized.privateEvidence = raw.privateEvidence.map((ev) => ({
      evidenceId: ev.evidenceId,
      label: ev.label,
      type: ev.type,
      expectedValue: ev.expectedValue,
    }));
  }

  return sanitized;
}
