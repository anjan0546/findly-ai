import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { AppError } from '../middleware/errorMiddleware.js';

function signToken(user) {
  return jwt.sign(
    {
      userId: String(user._id),
      organizationId: String(user.organizationId),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    organizationId: String(user.organizationId),
    name: user.name,
    email: user.email,
    role: user.role,
    campusId: user.campusId,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

export async function register(req, res, next) {
  try {
    const { organizationId, organizationSlug, name, email, password, role, campusId, phone } =
      req.body;

    if (!name || !email || !password) {
      throw new AppError('Name, email, and password are required', 400, 'MISSING_FIELDS');
    }
    if (password.length < 6) {
      throw new AppError('Password must be at least 6 characters', 400, 'WEAK_PASSWORD');
    }

    // Resolve organization dynamically by ID or slug (never hardcoded)
    let org = null;
    if (organizationId) {
      org = await Organization.findOne({ _id: organizationId, isActive: true });
    } else if (organizationSlug) {
      org = await Organization.findOne({ slug: organizationSlug.toLowerCase(), isActive: true });
    }

    if (!org) {
      throw new AppError('Valid active organization is required', 400, 'INVALID_ORG');
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (org.allowedEmailDomains.length > 0) {
      const domain = normalizedEmail.split('@')[1];
      if (!org.allowedEmailDomains.includes(domain)) {
        throw new AppError(
          `Email domain must belong to ${org.name}`,
          403,
          'EMAIL_DOMAIN_NOT_ALLOWED'
        );
      }
    }

    const existingUser = await User.findOne({
      organizationId: org._id,
      email: normalizedEmail,
    });
    if (existingUser) {
      throw new AppError('An account with this email already exists in this organization', 409, 'EMAIL_EXISTS');
    }

    // Self-registration is restricted to student or staff; admin must be provisioned separately
    const safeRole = role === 'staff' ? 'staff' : 'student';
    const passwordHash = await User.hashPassword(password);

    const user = await User.create({
      organizationId: org._id,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: safeRole,
      campusId: campusId?.trim() || '',
      phone: phone?.trim() || '',
    });

    const token = signToken(user);

    res.status(201).json({
      success: true,
      data: {
        token,
        user: sanitizeUser(user),
        organization: {
          id: String(org._id),
          name: org.name,
          slug: org.slug,
          campusZones: org.campusZones,
          dropoffLocations: org.dropoffLocations,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { organizationId, organizationSlug, email, password } = req.body;

    if (!email || !password) {
      throw new AppError('Email and password are required', 400, 'MISSING_FIELDS');
    }

    let org = null;
    if (organizationId) {
      org = await Organization.findOne({ _id: organizationId, isActive: true });
    } else if (organizationSlug) {
      org = await Organization.findOne({ slug: organizationSlug.toLowerCase(), isActive: true });
    }

    if (!org) {
      throw new AppError('Valid active organization is required', 400, 'INVALID_ORG');
    }

    const user = await User.findOne({
      organizationId: org._id,
      email: email.trim().toLowerCase(),
    }).select('+passwordHash');

    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken(user);

    res.json({
      success: true,
      data: {
        token,
        user: sanitizeUser(user),
        organization: {
          id: String(org._id),
          name: org.name,
          slug: org.slug,
          campusZones: org.campusZones,
          dropoffLocations: org.dropoffLocations,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    res.json({
      success: true,
      data: {
        user: req.user,
        organization: {
          id: String(req.organization._id),
          name: req.organization.name,
          slug: req.organization.slug,
          campusZones: req.organization.campusZones,
          dropoffLocations: req.organization.dropoffLocations,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
