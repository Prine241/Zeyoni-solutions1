require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function requiredMongoUri() {
  const value = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!value || !value.trim()) {
    throw new Error('Missing required environment variable: MONGO_URI (or MONGODB_URI)');
  }
  return value.trim();
}

function loadConfig() {
  const jwtSecret = required('JWT_SECRET');
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }

  const fastApiUrl = process.env.FASTAPI_URL
    || (process.env.NODE_ENV === 'production' ? '' : 'http://127.0.0.1:8000');
  if (!fastApiUrl) {
    throw new Error('Missing required environment variable: FASTAPI_URL');
  }
  try {
    new URL(fastApiUrl);
  } catch {
    throw new Error('FASTAPI_URL must be a valid URL');
  }

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:5173';
  try {
    new URL(appBaseUrl);
  } catch {
    throw new Error('APP_BASE_URL must be a valid URL');
  }
  const corsOrigin = process.env.CORS_ORIGIN || appBaseUrl;
  const corsOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  for (const origin of corsOrigins) {
    try {
      new URL(origin);
    } catch {
      throw new Error('CORS_ORIGIN must contain valid URLs');
    }
  }

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port,
    mongoUri: requiredMongoUri(),
    mongoDb: required('MONGODB_DB'),
    jwtSecret,
    fastApiUrl: fastApiUrl.replace(/\/+$/, ''),
    appBaseUrl: appBaseUrl.replace(/\/+$/, ''),
    corsOrigin,
    corsOrigins,
    issuer: 'zeyoni',
  };
}

module.exports = { loadConfig };
