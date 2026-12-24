// Runs before the e2e tests: load server/.env and keep the simulator off,
// so tests talk to the real database without balls being added meanwhile.
try {
  process.loadEnvFile();
} catch {
  // no .env file
}
process.env.RUN_SIMULATOR = 'false';
