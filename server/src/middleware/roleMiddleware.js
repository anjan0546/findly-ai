import { AppError } from './errorMiddleware.js';

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions for this action', 403, 'FORBIDDEN_ROLE'));
    }
    return next();
  };
}

/**
 * Ensures any client-supplied organizationId (body, query, or params) matches
 * the authenticated user's organizationId to prevent cross-tenant access.
 */
export function enforceOrganizationScope(req, _res, next) {
  if (!req.organizationId) {
    return next(new AppError('Missing organization context', 401, 'UNAUTHORIZED'));
  }

  const candidateOrgId =
    req.body?.organizationId || req.query?.organizationId || req.params?.organizationId;

  if (candidateOrgId && String(candidateOrgId) !== String(req.organizationId)) {
    return next(
      new AppError('Cross-organization access is forbidden', 403, 'FORBIDDEN_ORG_SCOPE')
    );
  }

  return next();
}
