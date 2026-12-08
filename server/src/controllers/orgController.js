import { Organization } from '../models/Organization.js';

export async function getPublicOrganizations(_req, res, next) {
  try {
    const organizations = await Organization.find({ isActive: true })
      .select('name slug campusZones dropoffLocations')
      .sort({ name: 1 })
      .lean();

    res.json({
      success: true,
      data: organizations,
    });
  } catch (err) {
    next(err);
  }
}

export async function getCurrentOrganization(req, res, next) {
  try {
    res.json({
      success: true,
      data: req.organization,
    });
  } catch (err) {
    next(err);
  }
}
