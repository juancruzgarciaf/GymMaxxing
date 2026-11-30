import { GoogleGenAI } from "@google/genai";

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export type GeminiConfig = {
  apiKey: string;
  model: string;
};

let geminiClient: GoogleGenAI | null = null;

// Valores de ejemplo del .env.example: si quedaron cargados, Gemini no esta configurado.
const PLACEHOLDER_PREFIXES = ["tu_", "your_", "xxx", "changeme"];

const isPlaceholder = (value: string) =>
  PLACEHOLDER_PREFIXES.some((prefix) => value.toLowerCase().startsWith(prefix));

const readOptionalEnv = (key: string) => {
  const value = process.env[key];
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const trimmed = value.trim();
  return isPlaceholder(trimmed) ? null : trimmed;
};

export const isGeminiConfigured = () => Boolean(readOptionalEnv("GEMINI_API_KEY"));

export const getGeminiConfig = (): GeminiConfig => {
  const apiKey = readOptionalEnv("GEMINI_API_KEY");

  if (!apiKey) {
    throw new Error("Falta configurar GEMINI_API_KEY en backend/.env");
  }

  return {
    apiKey,
    model: readOptionalEnv("GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL,
  };
};

export const getGeminiClient = () => {
  if (geminiClient) {
    return geminiClient;
  }

  const { apiKey } = getGeminiConfig();
  geminiClient = new GoogleGenAI({ apiKey });
  return geminiClient;
};

export const getGeminiModel = () =>
  readOptionalEnv("GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL;

export const resetGeminiClient = () => {
  geminiClient = null;
};
