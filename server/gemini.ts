import { GoogleGenAI } from "@google/genai";

// Shared Gemini client for text / writing assistant tasks
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for Gemini TTS models (gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts)
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

export type WritingMode =
  | "youtube"
  | "story"
  | "educational"
  | "podcast"
  | "ad"
  | "short"
  | "improve"
  | "summarize"
  | "prepare";

export interface WritingAssistRequest {
  mode: WritingMode;
  prompt: string;
  currentText?: string;
  tone?: string;
  language?: string;
  targetDuration?: string;
}

const MODE_INSTRUCTIONS: Record<WritingMode, string> = {
  youtube:
    "Write an engaging YouTube video narration script with a strong opening hook, clear narrative flow, and natural spoken cadence ready for text-to-speech. Output only the spoken script without stage directions in brackets unless requested.",
  story:
    "Write an evocative, vivid narrative story optimized for spoken voice narration. Use rhythmic sentence pacing and clear emotional beats. Output only the narration prose.",
  educational:
    "Write a clear, structured educational narration script that explains concepts step-by-step in conversational spoken language. Output only the spoken script.",
  podcast:
    "Write a natural podcast script. If two speakers are requested or implied, format clearly as 'Speaker 1: ...' and 'Speaker 2: ...' with natural conversational flow and optional <breath> or |yeah| cues. Otherwise write an engaging solo host monologue.",
  ad: "Write a high-impact commercial advertisement voiceover script with a clear hook, benefit, and call to action, sized for spoken delivery.",
  short:
    "Write a punchy short-form vertical video narration (TikTok/Shorts/Reels) under 45 seconds when read aloud, with an immediate hook in the first sentence.",
  improve:
    "Rewrite and polish the provided text specifically for natural AI voice narration: improve rhythm, punctuation, breath pauses, and clarity while preserving the original meaning.",
  summarize:
    "Summarize the provided text into a crisp, engaging spoken-word summary suitable for voice narration.",
  prepare:
    "Prepare the provided text for professional voiceover recording: clean up formatting, expand abbreviations into speakable words, add natural comma/em-dash pauses for realistic speech cadence, and keep only speakable narration text.",
};

export async function runWritingAssistant(req: WritingAssistRequest): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw Object.assign(new Error("Gemini API key is not configured on the server."), {
      statusCode: 503,
      code: "GEMINI_NOT_CONFIGURED",
    });
  }

  const systemInstruction = [
    "You are a professional voice scriptwriter and narration editor for Eleven Voice AI.",
    MODE_INSTRUCTIONS[req.mode],
    req.tone ? `Target tone: ${req.tone}.` : "",
    req.language ? `Write in language: ${req.language}.` : "",
    req.targetDuration ? `Target spoken length: ${req.targetDuration}.` : "",
    "Do not include markdown code fences, meta commentary, or preambles—return only the ready-to-read script.",
  ]
    .filter(Boolean)
    .join(" ");

  const userInput =
    req.currentText && (req.mode === "improve" || req.mode === "summarize" || req.mode === "prepare")
      ? `Original text:\n${req.currentText}\n\nAdditional guidance: ${req.prompt || "Optimize for voice narration."}`
      : req.currentText
        ? `Topic/Prompt: ${req.prompt}\n\nReference draft:\n${req.currentText}`
        : req.prompt;

  const interaction = await ai.interactions.create({
    model: "gemini-4-hydrogen",
    input: userInput,
    system_instruction: systemInstruction,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response. Please try refining your prompt.");
  }
  return text;
}

export const GEMINI_TTS_VOICES = [
  {
    id: "Kore",
    name: "Kore",
    gender: "Female",
    accent: "Neutral",
    style: "Balanced, warm, clear studio narrator",
    category: "Gemini Neural",
  },
  {
    id: "Puck",
    name: "Puck",
    gender: "Male",
    accent: "Neutral",
    style: "Bright, energetic, conversational host",
    category: "Gemini Neural",
  },
  {
    id: "Charon",
    name: "Charon",
    gender: "Male",
    accent: "Deep",
    style: "Grounded, authoritative documentary voice",
    category: "Gemini Neural",
  },
  {
    id: "Fenrir",
    name: "Fenrir",
    gender: "Male",
    accent: "Dramatic",
    style: "Bold, resonant, expressive storyteller",
    category: "Gemini Neural",
  },
  {
    id: "Zephyr",
    name: "Zephyr",
    gender: "Female",
    accent: "Airy",
    style: "Crisp, calm, soothing editorial narrator",
    category: "Gemini Neural",
  },
] as const;

export interface GeminiTtsRequest {
  text: string;
  voice: string;
  language?: string;
  style?: string;
  expressive?: boolean;
  dialogue?: {
    enabled: boolean;
    speaker1Name: string;
    speaker1Voice: string;
    speaker1Style?: string;
    speaker2Name: string;
    speaker2Voice: string;
    speaker2Style?: string;
  };
}

export async function generateGeminiSpeech(req: GeminiTtsRequest): Promise<{
  audioBase64: string;
  mimeType: string;
  model: string;
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw Object.assign(new Error("Gemini API key is not configured on the server."), {
      statusCode: 503,
      code: "GEMINI_NOT_CONFIGURED",
    });
  }

  const validVoices = new Set<string>(GEMINI_TTS_VOICES.map((v) => v.id));
  const primaryVoice = validVoices.has(req.voice) ? req.voice : "Kore";

  // Dual-speaker expressive dialogue via gemini-3.8-flash-tts
  if (req.dialogue?.enabled) {
    const s1Name = req.dialogue.speaker1Name.trim() || "Alex";
    const s2Name = req.dialogue.speaker2Name.trim() || "Sam";
    const s1Voice = validVoices.has(req.dialogue.speaker1Voice) ? req.dialogue.speaker1Voice : "Puck";
    const s2Voice = validVoices.has(req.dialogue.speaker2Voice) ? req.dialogue.speaker2Voice : "Kore";

    const lines = req.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const blocks = lines.map((line, index) => {
      const lower = line.toLowerCase();
      const isSecond =
        lower.startsWith(`${s2Name.toLowerCase()}:`) ||
        lower.startsWith("speaker 2:") ||
        (!lower.startsWith(`${s1Name.toLowerCase()}:`) && !lower.startsWith("speaker 1:") && index % 2 === 1);
      const speaker = isSecond ? s2Name : s1Name;
      const style = isSecond
        ? req.dialogue?.speaker2Style || "Natural conversational co-host"
        : req.dialogue?.speaker1Style || "Engaging conversational host";

      return {
        type: "text" as const,
        text: line,
        annotations: [
          {
            type: "speech_metadata" as const,
            speaker,
            style,
          },
        ],
      };
    });

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-tts",
      input: blocks,
      response_format: { type: "audio" },
      generation_config: {
        speech_config: {
          speakers: [
            { speaker: s1Name, voice: s1Voice },
            { speaker: s2Name, voice: s2Voice },
          ],
        },
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error("Gemini TTS did not return audio data.");
    }

    return {
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      model: "gemini-3.8-flash-tts",
    };
  }

  // Expressive / Voice Design mode uses gemini-3.8-flash-tts; standard narration uses gemini-3.8-flash-lite-tts
  const useExpressiveModel = Boolean(req.expressive || (req.style && req.style.trim().length > 0));
  const model = useExpressiveModel ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

  const textBlock = req.style?.trim()
    ? {
        type: "text" as const,
        text: req.text,
        annotations: [
          {
            type: "speech_metadata" as const,
            style: req.style.trim(),
          },
        ],
      }
    : {
        type: "text" as const,
        text: req.text,
      };

  const interaction = await audioAi.interactions.create({
    model,
    input: [textBlock],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language: req.language || "en-US",
          voice: primaryVoice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error("Gemini TTS did not return audio data.");
  }

  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || "audio/wav",
    model,
  };
}
