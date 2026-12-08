import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { AppError } from './errorMiddleware.js';

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, env.jwtSecret);

    const user = await User.findById(decoded.userId).lean();
    if (!user) {
      throw new AppError('User account no longer exists', 401, 'UNAUTHORIZED');
    }

    // Ensure token organizationId matches user's persisted organizationId
    if (String(user.organizationId) !== String(decoded.organizationId)) {
      throw new AppError('Organization context mismatch', 403, 'FORBIDDEN_ORG');
    }

    const org = await Organization.findById(user.organizationId).lean();
    if (!org || !org.isActive) {
      throw new AppError('Organization is inactive or unavailable', 403, 'ORG_INACTIVE');
    }

    req.user = {
      id: String(user._id),
      organizationId: String(user.organizationId),
      name: user.name,
      email: user.email,
      role: user.role,
      campusId: user.campusId,
    };
    req.organizationId = String(user.organizationId);
    req.organization = org;

    next();
  } catch (err) {
    next(err);
  }
}
