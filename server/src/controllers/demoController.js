import {
  clearPersonalDemoData,
  getPersonalDemoStatus,
  seedPersonalDemoData,
} from '../services/demoSeedService.js';

export async function getDemoStatus(req, res, next) {
  try {
    const status = await getPersonalDemoStatus(req.user);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

export async function seedDemoData(req, res, next) {
  try {
    // Strictly uses req.user and req.organization from verified JWT — never trusts body userId/email
    const result = await seedPersonalDemoData(req.user, req.organization);
    res.status(result.alreadySeeded ? 200 : 201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function clearDemoData(req, res, next) {
  try {
    const result = await clearPersonalDemoData(req.user);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
