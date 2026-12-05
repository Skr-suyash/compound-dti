// Server settings for the bundled API. Filled from mobile/compound.env at build time.
import Constants from "expo-constants";

type Settings = Record<string, string>;

const fromBuild = ((Constants.expoConfig?.extra as { compound?: Settings } | undefined)?.compound ?? {}) as Settings;

const defaults: Settings = {
  COMPOUND_NODE_ENV: "development",
  APP_URL: "http://compound.local",
  ALLOW_DEV_OTP: "true",
  ENABLE_DEMO_TOOLS: "true",
  DATABASE_POOL_SIZE: "3",
  LENS_ANALYSIS_PROVIDER: "groq",
  LENS_ANALYSIS_MODEL: "openai/gpt-oss-20b",
  LENS_ANALYSIS_TIMEOUT_MS: "25000",
  // No Ollama or Python worker on the phone.
  LENS_OLLAMA_URL: "http://127.0.0.1:1",
  LENS_WORKER_URL: "http://127.0.0.1:1",
  COMPOUND_MOBILE: "1",
};

export const settings: Settings = { ...defaults, ...fromBuild };

Object.assign(process.env, settings);

export const configured = {
  database: Boolean(settings.DATABASE_URL),
  groq: Boolean(settings.GROQ_API_KEY),
  secret: Boolean(settings.AUTH_SECRET && settings.AUTH_SECRET.length >= 32),
};
