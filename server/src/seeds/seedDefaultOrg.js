import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Organization } from '../models/Organization.js';

const DEFAULT_ORGANIZATIONS = [
  {
    name: 'NXTWave',
    slug: 'nxtwave',
    allowedEmailDomains: [], // Empty allows any email during hackathon testing; configure domains in production
    campusZones: [
      'Main Academic Block',
      'Innovation Lab',
      'Central Library',
      'Cafeteria & Food Court',
      'Auditorium',
      'Hostel Block A',
      'Hostel Block B',
      'Sports Complex',
      'Parking & Main Gate',
    ],
    dropoffLocations: [
      'Security Desk - Main Gate',
      'Student Affairs Office (Ground Floor)',
      'Central Library Helpdesk',
    ],
    isActive: true,
  },
];

async function seedDefaultOrganizations() {
  try {
    await connectDB();

    for (const orgData of DEFAULT_ORGANIZATIONS) {
      const existing = await Organization.findOne({ slug: orgData.slug });
      if (existing) {
        console.log(`Organization "${orgData.name}" (${orgData.slug}) already exists. Skipping.`);
      } else {
        const created = await Organization.create(orgData);
        console.log(`Seeded organization "${created.name}" with id ${created._id}`);
      }
    }
  } catch (error) {
    console.error('Failed to seed default organizations:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedDefaultOrganizations();
