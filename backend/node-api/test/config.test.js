const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');

test('MONGO_URI takes precedence and MONGODB_URI remains a fallback', () => {
  const previous = {
    MONGO_URI: process.env.MONGO_URI,
    MONGODB_URI: process.env.MONGODB_URI,
    MONGODB_DB: process.env.MONGODB_DB,
    JWT_SECRET: process.env.JWT_SECRET,
    PORT: process.env.PORT,
  };

  try {
    process.env.MONGO_URI = 'mongodb+srv://cluster.example';
    process.env.MONGODB_URI = 'mongodb://legacy-host';
    process.env.MONGODB_DB = 'test';
    process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';
    delete process.env.PORT;

    assert.equal(loadConfig().mongoUri, 'mongodb+srv://cluster.example');
    assert.equal(loadConfig().port, 5000);

    delete process.env.MONGO_URI;
    assert.equal(loadConfig().mongoUri, 'mongodb://legacy-host');
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('production uses the deployed FastAPI URL unless explicitly overridden', () => {
  const previous = {
    MONGO_URI: process.env.MONGO_URI,
    MONGODB_URI: process.env.MONGODB_URI,
    MONGODB_DB: process.env.MONGODB_DB,
    JWT_SECRET: process.env.JWT_SECRET,
    NODE_ENV: process.env.NODE_ENV,
    FASTAPI_URL: process.env.FASTAPI_URL,
  };

  try {
    process.env.MONGO_URI = 'mongodb://localhost/test';
    process.env.MONGODB_DB = 'test';
    process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';
    process.env.NODE_ENV = 'production';
    delete process.env.FASTAPI_URL;

    assert.equal(loadConfig().fastApiUrl, 'https://zeyoni-solutions1-5.onrender.com');
    process.env.FASTAPI_URL = 'https://fastapi.example';
    assert.equal(loadConfig().fastApiUrl, 'https://fastapi.example');
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
