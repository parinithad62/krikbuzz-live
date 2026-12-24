// Load server/.env into process.env for local development.
// Must be the first import in main.ts so every module sees the values.
// On the hosting platform there is no .env file; variables come from its settings.
try {
  process.loadEnvFile();
} catch {
  // no .env file: fine in production
}
