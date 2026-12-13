import env from "../../../config/env.js";
import {
  registerAiExtractionProvider,
  registerSpeechToTextProvider,
} from "./purchaseExtraction.interface.js";

const BASE_URL = (env.AI_SERVICE_URL || process.env.AI_SERVICE_URL || "").replace(
  /\/+$/,
  ""
);
const API_KEY = env.AI_SERVICE_API_KEY || process.env.AI_SERVICE_API_KEY || "";
const TIMEOUT_MS = Number(
  env.AI_SERVICE_TIMEOUT_MS || process.env.AI_SERVICE_TIMEOUT_MS || 30000
);

function httpError(statusCode, publicMessage, details) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) error.details = details;
  return error;
}

function authHeaders() {
  return API_KEY ? { "X-API-Key": API_KEY } : {};
}

async function callAi(path, init) {
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { ...authHeaders(), ...(init.headers || {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (cause) {
    const isTimeout =
      cause?.name === "TimeoutError" || cause?.name === "AbortError";
    const error = httpError(
      503,
      isTimeout
        ? "Permintaan ke layanan AI melebihi batas waktu. Coba lagi sebentar."
        : "Layanan AI tidak dapat dihubungi. Coba lagi sebentar."
    );
    error.cause = cause;
    throw error;
  }

  const body = await response.json().catch(() => ({}));
  if (response.ok) return body;

  const detail = body?.detail;
  if (response.status === 422 && detail && typeof detail === "object") {
    throw httpError(
      422,
      detail.message || "Catatan belanja tidak lengkap atau tidak dapat diproses.",
      detail.items
    );
  }
  if (response.status === 422) {
    throw httpError(
      422,
      typeof detail === "string"
        ? detail
        : "Hasil ekstraksi tidak dapat diproses."
    );
  }
  if (response.status === 413) {
    throw httpError(413, "Ukuran file audio melebihi batas maksimum.");
  }
  if (response.status === 415) {
    throw httpError(
      415,
      typeof detail === "string" ? detail : "Format audio tidak didukung."
    );
  }
  if (response.status === 400) {
    throw httpError(
      400,
      typeof detail === "string" ? detail : "Input audio tidak valid."
    );
  }
  if (response.status === 401) {
    throw httpError(
      502,
      "Backend tidak diizinkan mengakses layanan AI (periksa AI_SERVICE_API_KEY)."
    );
  }
  if (response.status === 503) {
    throw httpError(503, "Layanan AI sedang tidak tersedia. Coba lagi sebentar.");
  }
  throw httpError(502, "Layanan AI sedang bermasalah. Coba lagi sebentar.");
}

export const aiExtractionProvider = {
  async extractPurchaseItems(text) {
    return callAi("/api/v1/backend/extract-purchase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
  },
};

export const speechToTextProvider = {
  async transcribeAudioBuffer(
    audioBuffer,
    { filename = "voice-note.ogg", mimeType = "audio/ogg" } = {}
  ) {
    if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
      throw httpError(400, "File audio tidak boleh kosong.");
    }

    const safeFilename = String(filename || "voice-note.ogg")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120);
    const form = new FormData();
    form.append(
      "file",
      new Blob([audioBuffer], { type: mimeType || "audio/ogg" }),
      safeFilename
    );

    const result = await callAi("/api/v1/backend/transcribe", {
      method: "POST",
      body: form,
    });
    return result.transcript;
  },

  async transcribeAudio(referensiAudio) {
    if (!/^https?:\/\//i.test(String(referensiAudio))) {
      throw httpError(
        400,
        "referensi_audio harus berupa URL http(s) ke file audio."
      );
    }

    let audioRes;
    try {
      audioRes = await fetch(referensiAudio, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw httpError(400, "File audio tidak dapat diunduh dari referensi_audio.");
    }
    if (!audioRes.ok) {
      throw httpError(400, "File audio tidak dapat diunduh dari referensi_audio.");
    }

    const pathname = new URL(referensiAudio).pathname;
    const filename = pathname.split("/").pop() || "audio.ogg";
    const mimeType = audioRes.headers.get("content-type") || "audio/ogg";
    const audioBuffer = Buffer.from(await audioRes.arrayBuffer());

    return this.transcribeAudioBuffer(audioBuffer, { filename, mimeType });
  },
};

if (BASE_URL) {
  registerAiExtractionProvider(aiExtractionProvider);
  registerSpeechToTextProvider(speechToTextProvider);
}
