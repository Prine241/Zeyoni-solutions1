const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');

test('MONGO_URI takes precedence and MONGODB_URI remains a fallback', () => {
  const previous = {
    MONGO_URI: process.env.MONGO_URI,
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
  };

  try {
    process.env.MONGO_URI = 'mongodb+srv://cluster.example';
    process.env.MONGODB_URI = 'mongodb://legacy-host';
    process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

    assert.equal(loadConfig().mongoUri, 'mongodb+srv://cluster.example');

    delete process.env.MONGO_URI;
    assert.equal(loadConfig().mongoUri, 'mongodb://legacy-host');
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
