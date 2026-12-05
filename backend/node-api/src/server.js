const { loadConfig } = require('./config');
const { closeDatabase, connectToDatabase } = require('./db');
const { createApp } = require('./app');

async function start() {
  const config = loadConfig();
  try {
    await connectToDatabase(config.mongoUri, config.mongoDb);
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
  }

  const server = createApp(config).listen(config.port, '0.0.0.0', () => {
    console.log(`Node API running on ${config.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
