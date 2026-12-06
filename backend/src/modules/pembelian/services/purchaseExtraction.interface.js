import crypto from "node:crypto";
import { z } from "zod";
import env from "../../../config/env.js";

const aiOutputItemSchema = z.object({
  nama_bahan: z.string().trim().min(1).max(200),
  jumlah: z.coerce.number().positive(),
  satuan: z.string().trim().min(1).max(50),
  harga_satuan: z.coerce.number().min(0),
});

const aiOutputSchema = z.object({
  items: z.array(aiOutputItemSchema).min(1),
});

let registeredAiExtractor = null;
let registeredSpeechToTextProvider = null;

export function registerAiExtractionProvider(provider) {
  if (provider !== null && typeof provider?.extractPurchaseItems !== "function") {
    throw new TypeError(
      "AI extraction provider must expose an extractPurchaseItems(text, context) function"
    );
  }
  registeredAiExtractor = provider;
}

export function registerSpeechToTextProvider(provider) {
  if (provider !== null && typeof provider?.transcribeAudio !== "function") {
    throw new TypeError(
      "Speech-to-text provider must expose a transcribeAudio(audioRef, context) function"
    );
  }
  registeredSpeechToTextProvider = provider;
}

export function isAiExtractionConfigured() {
  return registeredAiExtractor !== null;
}

export function isSpeechToTextConfigured() {
  return registeredSpeechToTextProvider !== null;
}

export async function transcribePurchaseAudio(referensiAudio, context = {}) {
  if (!registeredSpeechToTextProvider) {
    const error = new Error("Speech-to-text provider is not configured");
    error.statusCode = 501;
    error.publicMessage =
      "Layanan speech-to-text belum terhubung. Kirimkan teks transkrip atau hubungkan provider speech-to-text.";
    throw error;
  }

  const transcript = await registeredSpeechToTextProvider.transcribeAudio(
    referensiAudio,
    context
  );

  if (typeof transcript !== "string" || !transcript.trim()) {
    const error = new Error("Invalid transcript returned by speech-to-text provider");
    error.statusCode = 502;
    error.publicMessage = "Hasil transkripsi suara tidak valid";
    throw error;
  }

  return transcript.trim();
}

export async function extractPurchaseItemsViaAi(inputText, context = {}) {
  if (!registeredAiExtractor) {
    const error = new Error("AI extraction provider is not configured");
    error.statusCode = 501;
    error.publicMessage =
      "Provider ekstraksi AI belum terhubung. Sertakan array items terstruktur atau daftarkan provider AI pada purchaseExtraction.interface.js.";
    throw error;
  }

  const rawResult = await registeredAiExtractor.extractPurchaseItems(
    inputText,
    context
  );

  const validated = aiOutputSchema.safeParse(rawResult);
  if (!validated.success) {
    const error = new Error("AI extraction output failed schema validation");
    error.statusCode = 502;
    error.publicMessage =
      "Hasil ekstraksi AI tidak memenuhi kontrak struktur data yang valid";
    error.details = validated.error.issues.map((issue) => ({
      field: issue.path.join(".") || "ai_output",
      message: issue.message,
    }));
    throw error;
  }

  return validated.data.items;
}

export function verifyTelegramIntegrationHeader(secretHeaderValue) {
  if (!env.TELEGRAM_WEBHOOK_SECRET) {
    return false;
  }

  if (typeof secretHeaderValue !== "string" || !secretHeaderValue) {
    return false;
  }

  const expected = Buffer.from(env.TELEGRAM_WEBHOOK_SECRET, "utf8");
  const actual = Buffer.from(secretHeaderValue, "utf8");

  if (expected.length !== actual.length) {
    return false;
  }

  return crypto.timingSafeEqual(expected, actual);
}
