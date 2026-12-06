const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';
const ACCESS_SECONDS = 15 * 60;
const REFRESH_SECONDS = 7 * 24 * 60 * 60;

function tokenOptions(config, expiresIn) {
  return { issuer: config.issuer, expiresIn };
}

function createTokenPair(user, config) {
  const claims = {
    sub: user._id.toString(),
    business_id: user.businessId,
    role: user.role,
  };
  if (user.staffId) claims.staff_id = user.staffId.toString();
  return {
    accessToken: jwt.sign({ ...claims, token_use: 'access' }, config.jwtSecret,
      tokenOptions(config, ACCESS_SECONDS)),
    refreshToken: jwt.sign({ ...claims, token_use: 'refresh' }, config.jwtSecret,
      tokenOptions(config, REFRESH_SECONDS)),
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function cookieOptions(config, maxAge) {
  const production = config.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? 'none' : 'lax',
    path: '/',
    maxAge: maxAge * 1000,
  };
}

function setAuthCookies(response, tokens, config) {
  response.cookie(ACCESS_COOKIE, tokens.accessToken, cookieOptions(config, ACCESS_SECONDS));
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(config, REFRESH_SECONDS));
}

function clearAuthCookies(response, config) {
  const options = cookieOptions(config, 0);
  response.clearCookie(ACCESS_COOKIE, options);
  response.clearCookie(REFRESH_COOKIE, options);
}

function verifyToken(token, config, tokenUse) {
  const claims = jwt.verify(token, config.jwtSecret, {
    issuer: config.issuer,
    algorithms: ['HS256'],
  });
  if (claims.token_use !== tokenUse || !claims.sub || !claims.business_id || !claims.role) {
    throw new jwt.JsonWebTokenError('Invalid token claims');
  }
  return claims;
}

function accessTokenMatchesUser(claims, user) {
  const staffId = user.staffId == null ? undefined : user.staffId.toString();
  return claims.sub === user._id.toString()
    && claims.business_id === String(user.businessId)
    && claims.role === user.role
    && claims.staff_id === staffId;
}

function requireAccessToken(config) {
  return (request, response, next) => {
    const token = request.cookies[ACCESS_COOKIE];
    if (!token) {
      return response.status(401).json({ error: 'unauthorized', message: 'Authentication required' });
    }
    try {
      request.auth = verifyToken(token, config, 'access');
      request.accessToken = token;
      return next();
    } catch {
      return response.status(401).json({ error: 'unauthorized', message: 'Invalid or expired session' });
    }
  };
}

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  REFRESH_SECONDS,
  clearAuthCookies,
  accessTokenMatchesUser,
  createTokenPair,
  hashToken,
  requireAccessToken,
  setAuthCookies,
  verifyToken,
};
