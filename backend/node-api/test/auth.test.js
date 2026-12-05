const test = require('node:test');
const assert = require('node:assert/strict');
const { accessTokenMatchesUser, createTokenPair, verifyToken } = require('../src/auth');
const { validateRegistration } = require('../src/app');

const config = {
  jwtSecret: 'test-secret-with-more-than-thirty-two-characters',
  issuer: 'zeyoni',
};

test('access tokens are accepted by the shared FastAPI contract', () => {
  const user = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    businessId: '507f1f77bcf86cd799439012',
    role: 'owner',
  };
  const tokens = createTokenPair(user, config);

  const claims = verifyToken(tokens.accessToken, config, 'access');

  assert.equal(claims.sub, user._id.toString());
  assert.equal(claims.business_id, user.businessId);
  assert.equal(claims.iss, 'zeyoni');
  assert.equal(claims.token_use, 'access');
});

test('access tokens must match the current user business and role', () => {
  const user = {
    _id: '507f1f77bcf86cd799439011',
    businessId: '507f1f77bcf86cd799439012',
    role: 'owner',
  };
  const claims = {
    sub: user._id,
    business_id: user.businessId,
    role: user.role,
  };

  assert.equal(accessTokenMatchesUser(claims, user), true);
  assert.equal(accessTokenMatchesUser({ ...claims, business_id: '507f1f77bcf86cd799439013' }, user), false);
  assert.equal(accessTokenMatchesUser({ ...claims, role: 'clinician' }, user), false);
});

test('refresh tokens cannot be used as access tokens', () => {
  const user = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    businessId: '507f1f77bcf86cd799439012',
    role: 'owner',
  };
  const tokens = createTokenPair(user, config);

  assert.throws(() => verifyToken(tokens.refreshToken, config, 'access'), /Invalid token claims/);
});

test('clinician tokens carry the linked staff profile ID', () => {
  const user = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    businessId: '507f1f77bcf86cd799439012',
    staffId: '507f1f77bcf86cd799439013',
    role: 'clinician',
  };
  const tokens = createTokenPair(user, config);

  const claims = verifyToken(tokens.accessToken, config, 'access');

  assert.equal(claims.staff_id, user.staffId);
});

test('registration normalizes email and slug and accepts supported industries', () => {
  const registration = validateRegistration({
    name: '  Asha Rao ',
    businessName: '  Asha Wellness ',
    slug: 'Asha-Wellness',
    email: ' ASHA@example.com ',
    password: 'a-secure-password',
    industry: 'Fitness',
  });

  assert.deepEqual(registration, {
    value: {
      name: 'Asha Rao',
      businessName: 'Asha Wellness',
      slug: 'asha-wellness',
      email: 'asha@example.com',
      password: 'a-secure-password',
      industry: 'fitness',
    },
  });
});

test('registration rejects malformed booking links, weak passwords, and unknown industries', () => {
  const base = {
    name: 'Asha Rao',
    businessName: 'Asha Wellness',
    slug: 'asha-wellness',
    email: 'asha@example.com',
    password: 'a-secure-password',
    industry: 'fitness',
  };

  assert.match(validateRegistration({ ...base, slug: 'Asha Wellness' }).error, /Booking link/);
  assert.match(validateRegistration({ ...base, password: 'short' }).error, /Password/);
  assert.match(validateRegistration({ ...base, industry: 'unknown' }).error, /business type/);
});
