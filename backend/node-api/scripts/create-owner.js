require('dotenv').config();

const bcrypt = require('bcryptjs');
const { ObjectId } = require('mongodb');
const { connectToDatabase, closeDatabase } = require('../src/db');

const OWNER_FIELDS = [
  'OWNER_EMAIL',
  'OWNER_PASSWORD',
  'OWNER_NAME',
  'BUSINESS_NAME',
  'BUSINESS_SLUG',
  'BUSINESS_INDUSTRY',
];

const openingHours = Object.fromEntries(
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    .map((day) => [day, day === 'sunday' ? [] : [{ open: '09:00', close: '18:00' }]]),
);

async function main() {
  const missing = OWNER_FIELDS.filter((field) => !process.env[field] || !process.env[field].trim());
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri || !mongoUri.trim() || !process.env.MONGODB_DB) {
    throw new Error('MONGO_URI (or MONGODB_URI) and MONGODB_DB are required');
  }

  const email = process.env.OWNER_EMAIL.trim().toLowerCase();
  const slug = process.env.BUSINESS_SLUG.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('BUSINESS_SLUG must contain lowercase letters, numbers, and single hyphens');
  }

  const database = await connectToDatabase(mongoUri.trim(), process.env.MONGODB_DB);
  const businesses = database.collection('businesses');
  const users = database.collection('users');
  const [existingUser, existingBusiness] = await Promise.all([
    users.findOne({ email }),
    businesses.findOne({ slug }),
  ]);
  if (existingUser) throw new Error('A user with OWNER_EMAIL already exists');
  if (existingBusiness) throw new Error('A business with BUSINESS_SLUG already exists');

  const businessId = new ObjectId();
  const now = new Date();
  await businesses.insertOne({
    _id: businessId,
    name: process.env.BUSINESS_NAME.trim(),
    slug,
    industry: process.env.BUSINESS_INDUSTRY.trim(),
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    openingHours,
    createdAt: now,
    updatedAt: now,
  });

  try {
    const passwordHash = await bcrypt.hash(process.env.OWNER_PASSWORD, 12);
    const result = await users.insertOne({
      _id: new ObjectId(),
      businessId: businessId.toString(),
      name: process.env.OWNER_NAME.trim(),
      email,
      passwordHash,
      role: 'owner',
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Created owner ${email} for business ${slug} (${result.insertedId})`);
  } catch (error) {
    await businesses.deleteOne({ _id: businessId });
    throw error;
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(closeDatabase);
