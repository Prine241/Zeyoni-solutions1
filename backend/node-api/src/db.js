const { MongoClient } = require('mongodb');

let client;
let database;

async function connectToDatabase(uri, databaseName) {
  if (database) return database;
  client = new MongoClient(uri);
  await client.connect();
  database = client.db(databaseName);
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true }),
    database.collection('businesses').createIndex({ slug: 1 }, { unique: true }),
    database.collection('refresh_tokens').createIndex({ tokenHash: 1 }, { unique: true }),
    database.collection('refresh_tokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection('clinician_invitations').createIndex({ tokenHash: 1 }, { unique: true }),
    database.collection('clinician_invitations').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  return database;
}

function getDatabase() {
  if (!database) {
    throw new Error('Database is not connected');
  }
  return database;
}

async function pingDatabase() {
  if (!database) return false;
  try {
    await database.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

async function closeDatabase() {
  if (client) await client.close();
  client = undefined;
  database = undefined;
}

module.exports = { connectToDatabase, getDatabase, pingDatabase, closeDatabase };
