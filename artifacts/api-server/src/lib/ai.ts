import { GoogleGenAI } from "@google/genai";

/**
 * Portable Gemini client.
 *
 * - In Replit: env vars AI_INTEGRATIONS_GEMINI_BASE_URL and
 *   AI_INTEGRATIONS_GEMINI_API_KEY are injected automatically by the
 *   platform — the Replit AI proxy is used with no extra setup.
 *
 * - On Render (or any external host): set GEMINI_API_KEY to a Google AI
 *   Studio key (https://aistudio.google.com/apikey). The client talks
 *   directly to Google's API.
 */
function buildClient(): GoogleGenAI {
  const replitBaseUrl = process.env["AI_INTEGRATIONS_GEMINI_BASE_URL"];
  const replitApiKey = process.env["AI_INTEGRATIONS_GEMINI_API_KEY"];
  const externalKey = process.env["GEMINI_API_KEY"];

  if (replitBaseUrl && replitApiKey) {
    return new GoogleGenAI({
      apiKey: replitApiKey,
      httpOptions: {
        apiVersion: "",
        baseUrl: replitBaseUrl,
      },
    });
  }

  if (externalKey) {
    return new GoogleGenAI({ apiKey: externalKey });
  }

  throw new Error(
    "No Gemini credentials found. " +
      "On Render, set the GEMINI_API_KEY environment variable. " +
      "Get a free key at https://aistudio.google.com/apikey",
  );
}

export const ai = buildClient();
