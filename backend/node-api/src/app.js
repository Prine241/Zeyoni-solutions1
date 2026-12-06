const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { ObjectId } = require('mongodb');
const {
  REFRESH_COOKIE,
  REFRESH_SECONDS,
  accessTokenMatchesUser,
  clearAuthCookies,
  createTokenPair,
  hashToken,
  requireAccessToken,
  setAuthCookies,
  verifyToken,
} = require('./auth');
const { getDatabase, pingDatabase } = require('./db');
const { createDataProxy } = require('./proxy');

const BUSINESS_INDUSTRIES = new Set(['beauty', 'fitness', 'clinic', 'other']);
const OPENING_HOURS = Object.fromEntries(
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    .map((day) => [day, day === 'sunday' ? [] : [{ open: '09:00', close: '18:00' }]]),
);

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    businessId: user.businessId,
    staffId: user.staffId || null,
  };
}

function validateRegistration(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const businessName = typeof body.businessName === 'string' ? body.businessName.trim() : '';
  const slug = typeof body.slug === 'string'
    ? body.slug.trim().toLowerCase()
    : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const industry = typeof body.industry === 'string' ? body.industry.trim().toLowerCase() : '';

  if (name.length < 2 || name.length > 80) {
    return { error: 'Your name must be between 2 and 80 characters.' };
  }
  if (businessName.length < 2 || businessName.length > 100) {
    return { error: 'Business name must be between 2 and 100 characters.' };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || slug.length > 60) {
    return { error: 'Booking link must use 2–60 lowercase letters, numbers, or single hyphens.' };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Enter a valid email address.' };
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return { error: 'Password must be at least 8 characters and no more than 72 bytes.' };
  }
  if (!BUSINESS_INDUSTRIES.has(industry)) {
    return { error: 'Choose a valid business type.' };
  }

  return { value: { name, businessName, slug, email, password, industry } };
}

function createApp(config) {
  const app = express();
  const requireAccess = requireAccessToken(config);

  app.disable('x-powered-by');
  app.use(cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);

      const allowed = config.corsOrigins.includes(origin)
        || /^https:\/\/zeyoni-solutions1(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?\.vercel\.app$/i.test(origin);
      return allowed
        ? callback(null, true)
        : callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (request, response) => {
    const ready = await pingDatabase();
    response.status(ready ? 200 : 503).json({
      status: ready ? 'ok' : 'not_ready',
      database: ready ? 'ready' : 'unavailable',
    });
  });

  app.post('/api/auth/register', async (request, response, next) => {
    const registration = validateRegistration(request.body);
    if (registration.error) {
      return response.status(400).json({
        error: 'validation_error',
        message: registration.error,
      });
    }

    const { name, businessName, slug, email, password, industry } = registration.value;
    const businessId = new ObjectId();
    let database;
    let user;

    try {
      database = getDatabase();
      const businesses = database.collection('businesses');
      const users = database.collection('users');
      const refreshTokens = database.collection('refresh_tokens');
      user = {
        _id: new ObjectId(),
        businessId: businessId.toString(),
        name,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'owner',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await businesses.insertOne({
        _id: businessId,
        name: businessName,
        slug,
        industry,
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        openingHours: OPENING_HOURS,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await users.insertOne(user);

      const tokens = createTokenPair(user, config);
      await refreshTokens.insertOne({
        tokenHash: hashToken(tokens.refreshToken),
        userId: user._id,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
      });

      setAuthCookies(response, tokens, config);
      return response.status(201).json({ user: publicUser(user) });
    } catch (error) {
      if (database && user) {
        const cleanup = await Promise.allSettled([
          database.collection('users').deleteOne({ _id: user._id }),
          database.collection('refresh_tokens').deleteOne({ userId: user._id }),
          database.collection('businesses').deleteOne({ _id: businessId }),
        ]);
        for (const result of cleanup) {
          if (result.status === 'rejected') {
            console.error('Registration rollback failed:', result.reason);
          }
        }
      }

      if (error.code === 11000) {
        const duplicateField = Object.keys(error.keyPattern || {})[0];
        const isEmail = duplicateField === 'email';
        return response.status(409).json({
          error: isEmail ? 'email_taken' : 'business_slug_taken',
          message: isEmail
            ? 'An account with this email already exists.'
            : 'This booking link is already in use. Try a different link.',
        });
      }
      return next(error);
    }
  });

  app.post('/api/auth/clinician-invitations', requireAccess, async (request, response, next) => {
    if (request.auth.role !== 'owner') {
      return response.status(403).json({ error: 'forbidden', message: 'Business owner access required' });
    }

    try {
      const staffId = request.body?.staffId;
      if (typeof staffId !== 'string' || !ObjectId.isValid(staffId)) {
        return response.status(400).json({ error: 'validation_error', message: 'A valid staff member is required' });
      }

      const database = getDatabase();
      const businessId = new ObjectId(request.auth.business_id);
      const staffObjectId = new ObjectId(staffId);
      const business = await database.collection('businesses').findOne({
        _id: businessId,
        industry: 'clinic',
      });
      if (!business) {
        return response.status(409).json({ error: 'invalid_business_type', message: 'Clinician accounts are only available for clinic businesses' });
      }
      const staff = await database.collection('staff').findOne({
        _id: staffObjectId,
        businessId,
        active: { $ne: false },
      });
      if (!staff) {
        return response.status(404).json({ error: 'not_found', message: 'Active staff member not found' });
      }
      const email = typeof staff.email === 'string' ? staff.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return response.status(422).json({ error: 'validation_error', message: 'Add a valid staff email before inviting' });
      }
      if (await database.collection('users').findOne({ email })) {
        return response.status(409).json({ error: 'account_exists', message: 'An account already uses this email' });
      }

      const token = crypto.randomBytes(32).toString('base64url');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const invitations = database.collection('clinician_invitations');
      await invitations.deleteMany({ businessId, staffId: staffObjectId });
      await invitations.insertOne({
        tokenHash: hashToken(token),
        businessId,
        staffId: staffObjectId,
        email,
        createdBy: new ObjectId(request.auth.sub),
        createdAt: now,
        expiresAt,
      });

      const inviteUrl = new URL('/accept-invite', config.appBaseUrl || 'http://localhost:5173');
      inviteUrl.searchParams.set('token', token);
      return response.status(201).json({ inviteUrl: inviteUrl.toString(), expiresAt });
    } catch (error) {
      return next(error);
    }
  });

  app.post('/api/auth/accept-invitation', async (request, response, next) => {
    const token = typeof request.body?.token === 'string' ? request.body.token : '';
    const password = typeof request.body?.password === 'string' ? request.body.password : '';
    if (!token || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return response.status(400).json({
        error: 'validation_error',
        message: 'A valid invitation and a password between 8 characters and 72 bytes are required',
      });
    }

    try {
      const database = getDatabase();
      const invitations = database.collection('clinician_invitations');
      const invitation = await invitations.findOne({
        tokenHash: hashToken(token),
        expiresAt: { $gt: new Date() },
      });
      if (!invitation) {
        return response.status(410).json({ error: 'invitation_expired', message: 'This invitation is invalid or expired' });
      }
      const staff = await database.collection('staff').findOne({
        _id: invitation.staffId,
        businessId: invitation.businessId,
        email: invitation.email,
        active: { $ne: false },
      });
      if (!staff) {
        return response.status(410).json({ error: 'invitation_expired', message: 'The invited staff profile is no longer active' });
      }
      if (await database.collection('users').findOne({ email: invitation.email })) {
        return response.status(409).json({ error: 'account_exists', message: 'An account already uses this email' });
      }
      const consumed = await invitations.findOneAndDelete({
        _id: invitation._id,
        expiresAt: { $gt: new Date() },
      });
      if (!consumed) {
        return response.status(410).json({ error: 'invitation_expired', message: 'This invitation is invalid or expired' });
      }

      const user = {
        _id: new ObjectId(),
        businessId: invitation.businessId.toString(),
        staffId: invitation.staffId.toString(),
        name: staff.name,
        email: invitation.email,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'clinician',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await database.collection('users').insertOne(user);
      const tokens = createTokenPair(user, config);
      await database.collection('refresh_tokens').insertOne({
        tokenHash: hashToken(tokens.refreshToken),
        userId: user._id,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
      });
      setAuthCookies(response, tokens, config);
      return response.status(201).json({ user: publicUser(user) });
    } catch (error) {
      if (error.code === 11000) {
        return response.status(409).json({ error: 'account_exists', message: 'An account already uses this email' });
      }
      return next(error);
    }
  });

  app.post('/api/auth/login', async (request, response, next) => {
    try {
      const email = typeof request.body.email === 'string'
        ? request.body.email.trim().toLowerCase()
        : '';
      const password = typeof request.body.password === 'string' ? request.body.password : '';
      if (!email || !password) {
        return response.status(400).json({
          error: 'validation_error',
          message: 'Email and password are required',
        });
      }

      const user = await getDatabase().collection('users').findOne({ email });
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return response.status(401).json({ error: 'invalid_credentials', message: 'Invalid email or password' });
      }

      const tokens = createTokenPair(user, config);
      await getDatabase().collection('refresh_tokens').insertOne({
        tokenHash: hashToken(tokens.refreshToken),
        userId: user._id,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
      });
      setAuthCookies(response, tokens, config);
      return response.json({ user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  app.get('/api/auth/me', requireAccess, async (request, response, next) => {
    try {
      const user = await getDatabase().collection('users').findOne({
        _id: new ObjectId(request.auth.sub),
      });
      if (!user || !accessTokenMatchesUser(request.auth, user)) {
        clearAuthCookies(response, config);
        return response.status(401).json({
          error: 'unauthorized',
          message: user ? 'Session no longer matches the account' : 'User no longer exists',
        });
      }
      return response.json({ user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  app.post('/api/auth/refresh', async (request, response, next) => {
    const token = request.cookies[REFRESH_COOKIE];
    if (!token) {
      clearAuthCookies(response, config);
      return response.status(401).json({ error: 'unauthorized', message: 'Refresh session required' });
    }

    try {
      const claims = verifyToken(token, config, 'refresh');
      const tokens = getDatabase().collection('refresh_tokens');
      const removed = await tokens.deleteOne({ tokenHash: hashToken(token) });
      if (!removed.deletedCount) {
        clearAuthCookies(response, config);
        return response.status(401).json({ error: 'unauthorized', message: 'Refresh session is invalid' });
      }

      const user = await getDatabase().collection('users').findOne({
        _id: new ObjectId(claims.sub),
        businessId: claims.business_id,
      });
      if (!user) {
        clearAuthCookies(response, config);
        return response.status(401).json({ error: 'unauthorized', message: 'User no longer exists' });
      }

      const nextTokens = createTokenPair(user, config);
      await tokens.insertOne({
        tokenHash: hashToken(nextTokens.refreshToken),
        userId: user._id,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
      });
      setAuthCookies(response, nextTokens, config);
      return response.json({ user: publicUser(user) });
    } catch (error) {
      if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
        clearAuthCookies(response, config);
        return response.status(401).json({ error: 'unauthorized', message: 'Refresh session is invalid or expired' });
      }
      return next(error);
    }
  });

  app.post('/api/auth/logout', async (request, response, next) => {
    try {
      const token = request.cookies[REFRESH_COOKIE];
      if (token) {
        await getDatabase().collection('refresh_tokens').deleteOne({ tokenHash: hashToken(token) });
      }
      clearAuthCookies(response, config);
      return response.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.use('/api/data/public', ...createDataProxy(config, null));
  app.use('/api/data', ...createDataProxy(config, requireAccess));

  app.use((request, response) => {
    response.status(404).json({ error: 'not_found', message: 'Route not found' });
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
      return response.status(400).json({ error: 'invalid_json', message: 'Request body must be valid JSON' });
    }
    if (error.code === 'BSONError' || error.name === 'BSONError') {
      return response.status(400).json({ error: 'invalid_id', message: 'Invalid identifier' });
    }
    console.error(error);
    return response.status(500).json({ error: 'internal_error', message: 'An unexpected error occurred' });
  });

  return app;
}

module.exports = { createApp, validateRegistration };
