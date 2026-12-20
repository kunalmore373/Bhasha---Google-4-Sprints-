import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;
let testClientOverride: GoogleGenAI | null = null;

export function setGenAIClientForTesting(client: GoogleGenAI | null): void {
  testClientOverride = client;
}

export function isUsingTestClient(): boolean {
  return testClientOverride !== null;
}

export function getGenAIClient(): GoogleGenAI {
  if (testClientOverride) {
    return testClientOverride;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_paid_gemini_api_key_here") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Copy .env.local.example to .env.local and add your Google AI Studio Paid API key.",
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        apiVersion: "v1beta",
        timeout: 180_000,
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}
