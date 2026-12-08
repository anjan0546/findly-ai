import crypto from 'crypto';
import { Item } from '../models/Item.js';
import { Match } from '../models/Match.js';
import { Claim } from '../models/Claim.js';
import { buildQuestionsFromPrivateEvidence } from '../agents/verifierAgent.js';
import { verifyClaimAnswersDeterministically } from './verificationService.js';

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function pickZone(zones, preferred, fallbackIndex = 0) {
  if (!Array.isArray(zones) || zones.length === 0) return preferred;
  const found = zones.find((z) => z.toLowerCase().includes(preferred.toLowerCase()));
  return found || zones[fallbackIndex % zones.length];
}

export async function getPersonalDemoStatus(user) {
  const [items, matches, claims] = await Promise.all([
    Item.countDocuments({
      organizationId: user.organizationId,
      reportedBy: user.id,
      isDemo: true,
    }),
    Match.countDocuments({
      organizationId: user.organizationId,
      demoOwnerId: user.id,
      isDemo: true,
    }),
    Claim.countDocuments({
      organizationId: user.organizationId,
      demoOwnerId: user.id,
      isDemo: true,
    }),
  ]);

  return {
    hasDemoData: items > 0 || matches > 0 || claims > 0,
    counts: { items, matches, claims },
  };
}

export async function seedPersonalDemoData(user, organization) {
  const existingStatus = await getPersonalDemoStatus(user);
  if (existingStatus.hasDemoData) {
    return {
      alreadySeeded: true,
      ...existingStatus,
    };
  }

  const zones = organization?.campusZones || [];
  const orgId = user.organizationId;
  const userId = user.id;

  // 1. Create 5 realistic Lost Items & 5 realistic Found Items
  const lostSpecs = [
    {
      title: 'HP Pavilion 14 Laptop (12th Gen)',
      description: 'Silver HP Pavilion 14-inch laptop with a small matte black sleeve, left near charging table.',
      category: 'Electronics',
      zone: pickZone(zones, 'Innovation Lab', 1),
      details: 'Row 2, near power strip',
      date: daysAgo(2),
      status: 'open',
      aiAnalysis: {
        category: 'Electronics',
        brand: 'HP',
        color: ['silver', 'black'],
        distinctiveFeatures: ['14-inch screen', 'matte black sleeve'],
        extractedText: null,
        tags: ['laptop', 'hp', 'silver', '12th-gen', 'electronics'],
        analyzedAt: daysAgo(2),
      },
    },
    {
      title: 'Sony Wireless Earbuds (WF-1000XM4)',
      description: 'Black Sony noise-canceling earbuds inside a compact matte charging case.',
      category: 'Electronics',
      zone: pickZone(zones, 'Central Library', 2),
      details: 'Silent reading section, Desk 14',
      date: daysAgo(1),
      status: 'open',
      aiAnalysis: {
        category: 'Electronics',
        brand: 'Sony',
        color: ['black'],
        distinctiveFeatures: ['matte charging case', 'in-ear buds'],
        extractedText: null,
        tags: ['earbuds', 'sony', 'wireless', 'black', 'audio'],
        analyzedAt: daysAgo(1),
      },
    },
    {
      title: 'Navy Blue Student Backpack',
      description: 'Water-resistant navy backpack with a silver zipper pull and side bottle pocket.',
      category: 'Bags & Accessories',
      zone: pickZone(zones, 'Main Academic Block', 0),
      details: 'Lecture Hall 204',
      date: daysAgo(3),
      status: 'open',
      aiAnalysis: {
        category: 'Bags & Accessories',
        brand: null,
        color: ['navy', 'blue'],
        distinctiveFeatures: ['silver zipper pull', 'side mesh pocket'],
        extractedText: null,
        tags: ['backpack', 'navy', 'bag', 'student'],
        analyzedAt: daysAgo(3),
      },
    },
    {
      title: 'Insulated Steel Water Bottle (750ml)',
      description: 'Brushed stainless steel insulated bottle with a black screw cap.',
      category: 'Other',
      zone: pickZone(zones, 'Sports Complex', 7),
      details: 'Near badminton court bench',
      date: daysAgo(4),
      status: 'recovered',
      aiAnalysis: {
        category: 'Other',
        brand: null,
        color: ['silver', 'black'],
        distinctiveFeatures: ['stainless steel', 'black screw cap'],
        extractedText: null,
        tags: ['water-bottle', 'steel', 'insulated'],
        analyzedAt: daysAgo(4),
      },
    },
    {
      title: 'Casio Scientific Calculator (fx-991EX)',
      description: 'Black and silver Casio ClassWiz scientific calculator without slide cover.',
      category: 'Electronics',
      zone: pickZone(zones, 'Auditorium', 4),
      details: 'Front row seats',
      date: daysAgo(5),
      status: 'open',
      aiAnalysis: {
        category: 'Electronics',
        brand: 'Casio',
        color: ['black', 'silver'],
        distinctiveFeatures: ['missing slide cover', 'solar panel'],
        extractedText: 'fx-991EX',
        tags: ['calculator', 'casio', 'scientific', 'electronics'],
        analyzedAt: daysAgo(5),
      },
    },
  ];

  const foundSpecs = [
    {
      title: 'Found Silver HP Laptop (12th Gen)',
      description: 'Silver HP laptop found on workbench in Innovation Lab; turned in to lab coordinator.',
      category: 'Electronics',
      zone: pickZone(zones, 'Innovation Lab', 1),
      details: 'Workbench B',
      date: daysAgo(1),
      status: 'open',
      aiAnalysis: {
        category: 'Electronics',
        brand: 'HP',
        color: ['silver'],
        distinctiveFeatures: ['12th Gen Intel badge', 'metallic body'],
        extractedText: 'HP',
        tags: ['laptop', 'hp', 'silver', '12th-gen', 'electronics'],
        analyzedAt: daysAgo(1),
      },
      privateEvidence: [
        {
          evidenceId: crypto.randomUUID(),
          label: 'Sticker on bottom lid',
          type: 'exact_text',
          expectedValue: 'DEV-2026',
        },
        {
          evidenceId: crypto.randomUUID(),
          label: 'Lockscreen wallpaper',
          type: 'descriptive_fact',
          expectedValue: 'blue mountain peaks',
        },
      ],
    },
    {
      title: 'Found Black Wireless Earbuds Case',
      description: 'Matte black Sony wireless earbuds charging case found under library study table.',
      category: 'Electronics',
      zone: pickZone(zones, 'Central Library', 2),
      details: '2nd floor study desk',
      date: daysAgo(1),
      status: 'open',
      aiAnalysis: {
        category: 'Electronics',
        brand: 'Sony',
        color: ['black'],
        distinctiveFeatures: ['compact matte case', 'USB-C port'],
        extractedText: 'SONY',
        tags: ['earbuds', 'sony', 'wireless', 'black', 'case'],
        analyzedAt: daysAgo(1),
      },
      privateEvidence: [
        {
          evidenceId: crypto.randomUUID(),
          label: 'Initials scratched inside lid',
          type: 'exact_text',
          expectedValue: 'AK',
        },
      ],
    },
    {
      title: 'Found Student ID Card & Lanyard',
      description: 'Campus student ID card with navy lanyard found near billing counter.',
      category: 'ID Card / Wallet',
      zone: pickZone(zones, 'Cafeteria & Food Court', 3),
      details: 'Counter 2',
      date: daysAgo(2),
      status: 'open',
      aiAnalysis: {
        category: 'ID Card / Wallet',
        brand: null,
        color: ['navy', 'white'],
        distinctiveFeatures: ['plastic card holder', 'navy lanyard'],
        extractedText: null,
        tags: ['id-card', 'lanyard', 'student-id'],
        analyzedAt: daysAgo(2),
      },
      privateEvidence: [
        {
          evidenceId: crypto.randomUUID(),
          label: 'Last 4 digits of campus ID',
          type: 'serial_or_id',
          expectedValue: '4821',
        },
      ],
    },
    {
      title: 'Found Spiral Data Structures Notebook',
      description: 'Hardcover A4 spiral notebook with handwritten algorithm notes and navy bookmark.',
      category: 'Books & Notes',
      zone: pickZone(zones, 'Main Academic Block', 0),
      details: 'Outside Room 204',
      date: daysAgo(2),
      status: 'open',
      aiAnalysis: {
        category: 'Books & Notes',
        brand: null,
        color: ['navy', 'white'],
        distinctiveFeatures: ['spiral binding', 'handwritten diagrams'],
        extractedText: 'DSA Notes',
        tags: ['notebook', 'notes', 'spiral', 'books'],
        analyzedAt: daysAgo(2),
      },
      privateEvidence: [
        {
          evidenceId: crypto.randomUUID(),
          label: 'Name written on inside cover',
          type: 'exact_text',
          expectedValue: 'Rohan K',
        },
      ],
    },
    {
      title: 'Found SanDisk 64GB USB Drive & Smartwatch Strap',
      description: 'Red-and-black SanDisk USB flash drive clipped with a spare dark smartwatch band.',
      category: 'Electronics',
      zone: pickZone(zones, 'Hostel Block A', 5),
      details: 'Common room table',
      date: daysAgo(3),
      status: 'open',
      aiAnalysis: {
        category: 'Electronics',
        brand: 'SanDisk',
        color: ['red', 'black'],
        distinctiveFeatures: ['retractable USB connector', 'silicone watch strap'],
        extractedText: 'SanDisk 64GB',
        tags: ['usb-drive', 'sandisk', 'smartwatch', 'electronics'],
        analyzedAt: daysAgo(3),
      },
      privateEvidence: [
        {
          evidenceId: crypto.randomUUID(),
          label: 'Top-level folder name on USB drive',
          type: 'exact_text',
          expectedValue: 'SEM5_PROJECTS',
        },
      ],
    },
  ];

  const lostItems = await Item.insertMany(
    lostSpecs.map((spec) => ({
      organizationId: orgId,
      reportedBy: userId,
      type: 'lost',
      title: spec.title,
      description: spec.description,
      category: spec.category,
      location: { zone: spec.zone, details: spec.details },
      date: spec.date,
      aiAnalysis: spec.aiAnalysis,
      analysisStatus: 'completed',
      status: spec.status,
      isDemo: true,
    }))
  );

  const foundItems = await Item.insertMany(
    foundSpecs.map((spec) => ({
      organizationId: orgId,
      reportedBy: userId,
      type: 'found',
      title: spec.title,
      description: spec.description,
      category: spec.category,
      location: { zone: spec.zone, details: spec.details },
      date: spec.date,
      aiAnalysis: spec.aiAnalysis,
      analysisStatus: 'completed',
      privateEvidence: spec.privateEvidence,
      status: spec.status,
      isDemo: true,
    }))
  );

  // 2. Create 4 realistic Demo Matches (varying scores, visualConsistency, and statuses)
  const matches = await Match.insertMany([
    {
      organizationId: orgId,
      lostItemId: lostItems[0]._id, // HP Laptop
      foundItemId: foundItems[0]._id, // Found HP Laptop
      similarityScore: 86,
      scoreBreakdown: { attributeScore: 88, locationTimeScore: 92, aiComparisonScore: 80 },
      visualConsistency: 'consistent',
      matchReason:
        'Strong overlap on brand (HP), 12th Gen silver chassis, and same campus zone (Innovation Lab) within 24 hours.',
      matchingFeatures: ['HP 12th Gen', 'Silver metallic finish', 'Same campus zone'],
      differences: ['Protective sleeve not present in found report'],
      aiRecommendation: 'possible_match',
      matchingStatus: 'potential',
      isDemo: true,
      demoOwnerId: userId,
    },
    {
      organizationId: orgId,
      lostItemId: lostItems[1]._id, // Sony Earbuds
      foundItemId: foundItems[1]._id, // Found Earbuds Case
      similarityScore: 74,
      scoreBreakdown: { attributeScore: 76, locationTimeScore: 90, aiComparisonScore: 60 },
      visualConsistency: 'consistent',
      matchReason:
        'Compatible Sony matte black wireless earbuds reported in Central Library on the same day.',
      matchingFeatures: ['Sony brand', 'Matte black case', 'Central Library'],
      differences: ['Only case mentioned in found title'],
      aiRecommendation: 'possible_match',
      matchingStatus: 'potential',
      isDemo: true,
      demoOwnerId: userId,
    },
    {
      organizationId: orgId,
      lostItemId: lostItems[2]._id, // Navy Backpack
      foundItemId: foundItems[3]._id, // Found Spiral Notebook
      similarityScore: 46,
      scoreBreakdown: { attributeScore: 35, locationTimeScore: 85, aiComparisonScore: 38 },
      visualConsistency: 'uncertain',
      matchReason:
        'Both reported near Main Academic Block (Room 204) with navy color, but object types differ (backpack vs notebook).',
      matchingFeatures: ['Main Academic Block', 'Navy color'],
      differences: ['Backpack vs spiral notebook'],
      aiRecommendation: 'weak_match',
      matchingStatus: 'potential',
      isDemo: true,
      demoOwnerId: userId,
    },
    {
      organizationId: orgId,
      lostItemId: lostItems[4]._id, // Casio Calculator
      foundItemId: foundItems[4]._id, // SanDisk USB Drive
      similarityScore: 18,
      scoreBreakdown: { attributeScore: 25, locationTimeScore: 40, aiComparisonScore: 10 },
      visualConsistency: 'contradictory',
      matchReason:
        'Rejected due to object contradiction: scientific calculator vs USB flash drive.',
      matchingFeatures: [],
      differences: ['Calculator vs USB flash drive'],
      aiRecommendation: 'unlikely_match',
      matchingStatus: 'dismissed',
      isDemo: true,
      demoOwnerId: userId,
    },
  ]);

  // 3. Create 4 Demo Claims with distinct states (pending_answers, needs_review, approved, rejected)
  const q0 = buildQuestionsFromPrivateEvidence(foundSpecs[0].privateEvidence);
  const q1 = buildQuestionsFromPrivateEvidence(foundSpecs[1].privateEvidence);
  const q2 = buildQuestionsFromPrivateEvidence(foundSpecs[2].privateEvidence);
  const q3 = buildQuestionsFromPrivateEvidence(foundSpecs[4].privateEvidence);

  const ans1 = q1.map((q) => ({ questionId: q.questionId, answer: 'AK' }));
  const det1 = verifyClaimAnswersDeterministically(foundSpecs[1].privateEvidence, q1, ans1);

  const ans2 = q2.map((q) => ({ questionId: q.questionId, answer: '4821' }));
  const det2 = verifyClaimAnswersDeterministically(foundSpecs[2].privateEvidence, q2, ans2);

  const ans3 = q3.map((q) => ({ questionId: q.questionId, answer: 'PHOTOS_BACKUP' }));
  const det3 = verifyClaimAnswersDeterministically(foundSpecs[4].privateEvidence, q3, ans3);

  const claims = await Claim.insertMany([
    {
      organizationId: orgId,
      matchId: matches[0]._id,
      lostItemId: lostItems[0]._id,
      foundItemId: foundItems[0]._id,
      claimantId: userId,
      finderId: userId,
      questions: q0,
      status: 'pending_answers',
      isDemo: true,
      demoOwnerId: userId,
    },
    {
      organizationId: orgId,
      matchId: matches[1]._id,
      lostItemId: lostItems[1]._id,
      foundItemId: foundItems[1]._id,
      claimantId: userId,
      finderId: userId,
      questions: q1,
      submittedAnswers: ans1,
      deterministicResult: det1,
      aiAdvisoryResult: {
        advisoryFlag: 'consistent_answers',
        summary: 'Claimant provided concise, specific initials matching the prompt.',
        ambiguities: [],
      },
      status: 'needs_review',
      isDemo: true,
      demoOwnerId: userId,
    },
    {
      organizationId: orgId,
      matchId: matches[2]._id,
      lostItemId: lostItems[3]._id,
      foundItemId: foundItems[2]._id,
      claimantId: userId,
      finderId: userId,
      questions: q2,
      submittedAnswers: ans2,
      deterministicResult: det2,
      aiAdvisoryResult: {
        advisoryFlag: 'consistent_answers',
        summary: 'Provided 4-digit ID suffix.',
        ambiguities: [],
      },
      humanReview: {
        reviewedBy: userId,
        decision: 'approved',
        reason: 'Verified campus ID digits during demo review.',
        reviewedAt: daysAgo(1),
      },
      status: 'approved',
      isDemo: true,
      demoOwnerId: userId,
    },
    {
      organizationId: orgId,
      matchId: matches[3]._id,
      lostItemId: lostItems[4]._id,
      foundItemId: foundItems[4]._id,
      claimantId: userId,
      finderId: userId,
      questions: q3,
      submittedAnswers: ans3,
      deterministicResult: det3,
      aiAdvisoryResult: {
        advisoryFlag: 'inconsistent_answers',
        summary: 'Folder name did not match finder evidence.',
        ambiguities: ['Different folder name provided'],
      },
      humanReview: {
        reviewedBy: userId,
        decision: 'rejected',
        reason: 'Submitted USB folder name did not match private evidence.',
        reviewedAt: daysAgo(1),
      },
      status: 'rejected',
      isDemo: true,
      demoOwnerId: userId,
    },
  ]);

  return {
    alreadySeeded: false,
    hasDemoData: true,
    counts: {
      items: lostItems.length + foundItems.length,
      matches: matches.length,
      claims: claims.length,
    },
  };
}

export async function clearPersonalDemoData(user) {
  const [claimsRes, matchesRes, itemsRes] = await Promise.all([
    Claim.deleteMany({
      organizationId: user.organizationId,
      demoOwnerId: user.id,
      isDemo: true,
    }),
    Match.deleteMany({
      organizationId: user.organizationId,
      demoOwnerId: user.id,
      isDemo: true,
    }),
    Item.deleteMany({
      organizationId: user.organizationId,
      reportedBy: user.id,
      isDemo: true,
    }),
  ]);

  return {
    deleted: {
      items: itemsRes.deletedCount || 0,
      matches: matchesRes.deletedCount || 0,
      claims: claimsRes.deletedCount || 0,
    },
  };
}
