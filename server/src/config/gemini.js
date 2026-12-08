import { GoogleGenAI } from '@google/genai';
import { env } from './env.js';

let genAiClient = null;

export function getGeminiClient() {
  if (!env.geminiApiKey || !env.geminiApiKey.trim()) {
    return null;
  }
  if (!genAiClient) {
    genAiClient = new GoogleGenAI({ apiKey: env.geminiApiKey.trim() });
  }
  return genAiClient;
}
