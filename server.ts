import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  GEMINI_TTS_VOICES,
  generateGeminiSpeech,
  runWritingAssistant,
  type WritingMode,
} from "./server/gemini.ts";
import {
  SUPPORTED_ELEVENLABS_FORMATS,
  SUPPORTED_ELEVENLABS_MODELS,
  fetchElevenLabsSubscription,
  fetchElevenLabsVoices,
  generateElevenLabsSpeech,
  generateElevenLabsVoicePreviews,
  saveElevenLabsDesignedVoice,
} from "./server/elevenlabs.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_TEXT_LENGTH = 5000;

const VALID_MODES = new Set<WritingMode>([
  "youtube",
  "story",
  "educational",
  "podcast",
  "ad",
  "short",
  "improve",
  "summarize",
  "prepare",
]);

const VOICE_ID_REGEX = /^[a-zA-Z0-9_-]{2,64}$/;

// Simple in-memory sliding-window rate limiter per IP
const rateBuckets = new Map<string, number[]>();
function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const history = (rateBuckets.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({
        error: "Too many generation requests. Please wait a moment before trying again.",
        code: "RATE_LIMIT_EXCEEDED",
      });
    }
    history.push(now);
    rateBuckets.set(ip, history);
    next();
  };
}

function sendRouteError(res: express.Response, error: unknown) {
  const err = error as { statusCode?: number; status?: number; code?: string; message?: string };
  const status = err.statusCode || err.status || 500;
  const code = err.code || "INTERNAL_ERROR";
  const message = err.message || "Unexpected server error.";
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message, code });
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  const generationLimiter = createRateLimiter(30, 60_000);

  // Health & provider configuration status (never exposes secrets)
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get("/api/status", (_req, res) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
      maxTextLength: MAX_TEXT_LENGTH,
      geminiVoices: GEMINI_TTS_VOICES,
      elevenLabsModels: SUPPORTED_ELEVENLABS_MODELS,
      elevenLabsFormats: SUPPORTED_ELEVENLABS_FORMATS,
    });
  });

  // Gemini 4 Hydrogen Writing Assistant
  app.post("/api/gemini/assist", generationLimiter, async (req, res) => {
    try {
      const { mode, prompt, currentText, tone, language, targetDuration } = req.body ?? {};
      if (typeof mode !== "string" || !VALID_MODES.has(mode as WritingMode)) {
        return res.status(400).json({ error: "Invalid writing assistant mode.", code: "INVALID_INPUT" });
      }
      const promptStr = typeof prompt === "string" ? prompt.trim() : "";
      const currentStr = typeof currentText === "string" ? currentText.trim() : "";
      if (!promptStr && !currentStr) {
        return res.status(400).json({ error: "Provide a topic prompt or existing script text.", code: "INVALID_INPUT" });
      }
      if (promptStr.length > 2000 || currentStr.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({ error: "Input exceeds maximum allowed character length.", code: "INPUT_TOO_LONG" });
      }

      const result = await runWritingAssistant({
        mode: mode as WritingMode,
        prompt: promptStr,
        currentText: currentStr || undefined,
        tone: typeof tone === "string" ? tone.slice(0, 80) : undefined,
        language: typeof language === "string" ? language.slice(0, 60) : undefined,
        targetDuration: typeof targetDuration === "string" ? targetDuration.slice(0, 40) : undefined,
      });

      res.json({ text: result, model: "gemini-4-hydrogen" });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // Gemini TTS (gemini-3.8-flash-lite-tts & gemini-3.8-flash-tts)
  app.post("/api/tts/gemini", generationLimiter, async (req, res) => {
    try {
      const { text, voice, language, style, expressive, dialogue } = req.body ?? {};
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Text is required to generate speech.", code: "INVALID_INPUT" });
      }
      if (text.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({
          error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters.`,
          code: "INPUT_TOO_LONG",
        });
      }

      const voiceId = typeof voice === "string" ? voice : "Kore";
      const result = await generateGeminiSpeech({
        text: text.trim(),
        voice: voiceId,
        language: typeof language === "string" ? language : "en-US",
        style: typeof style === "string" ? style.slice(0, 300) : undefined,
        expressive: Boolean(expressive),
        dialogue:
          dialogue && typeof dialogue === "object" && dialogue.enabled
            ? {
                enabled: true,
                speaker1Name: String(dialogue.speaker1Name || "Alex").slice(0, 40),
                speaker1Voice: String(dialogue.speaker1Voice || "Puck"),
                speaker1Style: dialogue.speaker1Style ? String(dialogue.speaker1Style).slice(0, 120) : undefined,
                speaker2Name: String(dialogue.speaker2Name || "Sam").slice(0, 40),
                speaker2Voice: String(dialogue.speaker2Voice || "Kore"),
                speaker2Style: dialogue.speaker2Style ? String(dialogue.speaker2Style).slice(0, 120) : undefined,
              }
            : undefined,
      });

      res.json(result);
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // ElevenLabs: Voices
  app.get("/api/elevenlabs/voices", async (_req, res) => {
    try {
      const voices = await fetchElevenLabsVoices();
      res.json({ voices });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // ElevenLabs: Subscription Quota
  app.get("/api/elevenlabs/subscription", async (_req, res) => {
    try {
      const subscription = await fetchElevenLabsSubscription();
      res.json({ subscription });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // ElevenLabs: Text-to-Speech
  app.post("/api/elevenlabs/tts", generationLimiter, async (req, res) => {
    try {
      const { voiceId, text, modelId, outputFormat, languageCode, voiceSettings } = req.body ?? {};
      if (typeof voiceId !== "string" || !VOICE_ID_REGEX.test(voiceId)) {
        return res.status(400).json({ error: "A valid ElevenLabs voice ID is required.", code: "INVALID_VOICE_ID" });
      }
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Text is required to generate speech.", code: "INVALID_INPUT" });
      }
      if (text.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({
          error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters.`,
          code: "INPUT_TOO_LONG",
        });
      }

      const result = await generateElevenLabsSpeech({
        voiceId,
        text: text.trim(),
        modelId: typeof modelId === "string" ? modelId : undefined,
        outputFormat: typeof outputFormat === "string" ? outputFormat : undefined,
        languageCode: typeof languageCode === "string" ? languageCode : undefined,
        voiceSettings: voiceSettings && typeof voiceSettings === "object" ? voiceSettings : undefined,
      });

      res.json(result);
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // ElevenLabs: AI Voice Design (Generate Previews)
  app.post("/api/elevenlabs/voice-design", generationLimiter, async (req, res) => {
    try {
      const { voiceDescription, text, guidanceScale, loudness } = req.body ?? {};
      if (typeof voiceDescription !== "string" || voiceDescription.trim().length < 20) {
        return res.status(400).json({
          error: "Please enter a detailed voice description (at least 20 characters).",
          code: "INVALID_INPUT",
        });
      }
      if (typeof text !== "string" || text.trim().length < 100) {
        return res.status(400).json({
          error: "ElevenLabs Voice Design requires preview text of at least 100 characters.",
          code: "INVALID_INPUT",
        });
      }
      if (voiceDescription.length > 1000 || text.length > 1000) {
        return res.status(400).json({ error: "Voice design text exceeds 1000 characters.", code: "INPUT_TOO_LONG" });
      }

      const result = await generateElevenLabsVoicePreviews({
        voiceDescription: voiceDescription.trim(),
        text: text.trim(),
        guidanceScale: typeof guidanceScale === "number" ? guidanceScale : 5,
        loudness: typeof loudness === "number" ? loudness : 0.5,
      });

      res.json(result);
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // ElevenLabs: Save Designed Voice to Library
  app.post("/api/elevenlabs/voice-design/save", generationLimiter, async (req, res) => {
    try {
      const { voiceName, voiceDescription, generatedVoiceId, labels } = req.body ?? {};
      if (typeof voiceName !== "string" || voiceName.trim().length < 2 || voiceName.length > 80) {
        return res.status(400).json({ error: "Voice name must be 2–80 characters.", code: "INVALID_INPUT" });
      }
      if (typeof voiceDescription !== "string" || voiceDescription.trim().length < 20) {
        return res.status(400).json({ error: "Voice description must be at least 20 characters.", code: "INVALID_INPUT" });
      }
      if (typeof generatedVoiceId !== "string" || !VOICE_ID_REGEX.test(generatedVoiceId)) {
        return res.status(400).json({ error: "Valid generatedVoiceId is required.", code: "INVALID_INPUT" });
      }

      const saved = await saveElevenLabsDesignedVoice({
        voiceName: voiceName.trim(),
        voiceDescription: voiceDescription.trim(),
        generatedVoiceId,
        labels: labels && typeof labels === "object" ? labels : undefined,
      });

      res.json({ voice: saved });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  // Vite dev middleware vs production dist static serving
  const isProd = process.env.NODE_ENV === "production" && fs.existsSync(path.resolve(__dirname, "dist/index.html"));
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Eleven Voice AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
