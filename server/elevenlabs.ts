const ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1";

export const SUPPORTED_ELEVENLABS_FORMATS = [
  { id: "mp3_44100_128", label: "MP3 44.1 kHz · 128 kbps (Standard)", mimeType: "audio/mpeg" },
  { id: "mp3_44100_192", label: "MP3 44.1 kHz · 192 kbps (High Quality)", mimeType: "audio/mpeg" },
  { id: "mp3_22050_32", label: "MP3 22.05 kHz · 32 kbps (Compact Mobile)", mimeType: "audio/mpeg" },
] as const;

export const SUPPORTED_ELEVENLABS_MODELS = [
  { id: "eleven_multilingual_v2", name: "Eleven Multilingual v2", description: "Rich, emotionally expressive across 29 languages" },
  { id: "eleven_flash_v2_5", name: "Eleven Flash v2.5", description: "Ultra-low latency ~75ms across 32 languages" },
  { id: "eleven_turbo_v2_5", name: "Eleven Turbo v2.5", description: "Balanced high quality & speed" },
] as const;

function getElevenLabsApiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) {
    throw Object.assign(
      new Error("ElevenLabs API key is not configured. Add ELEVENLABS_API_KEY in Settings > Secrets to enable ElevenLabs voices."),
      { statusCode: 503, code: "ELEVENLABS_NOT_CONFIGURED" },
    );
  }
  return key;
}

async function parseElevenLabsError(res: Response): Promise<never> {
  let detail = `ElevenLabs API error (${res.status})`;
  try {
    const body = await res.json();
    if (body?.detail?.message) {
      detail = body.detail.message;
    } else if (typeof body?.detail === "string") {
      detail = body.detail;
    } else if (body?.message) {
      detail = body.message;
    }
  } catch {
    // keep status fallback
  }

  let code = "ELEVENLABS_ERROR";
  if (res.status === 401 || res.status === 403) {
    code = "ELEVENLABS_AUTH_ERROR";
    detail = `Authentication failed with ElevenLabs (${detail}). Check your ELEVENLABS_API_KEY secret.`;
  } else if (res.status === 429) {
    code = "ELEVENLABS_QUOTA_EXCEEDED";
    detail = `ElevenLabs usage limit or rate limit reached: ${detail}`;
  }

  throw Object.assign(new Error(detail), { statusCode: res.status, code });
}

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category: string;
  description: string | null;
  preview_url: string | null;
  labels: Record<string, string>;
}

export async function fetchElevenLabsVoices(): Promise<ElevenLabsVoice[]> {
  const apiKey = getElevenLabsApiKey();
  const res = await fetch(`${ELEVENLABS_BASE_URL}/voices`, {
    method: "GET",
    headers: {
      "xi-api-key": apiKey,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    await parseElevenLabsError(res);
  }

  const data = (await res.json()) as { voices?: ElevenLabsVoice[] };
  return (data.voices ?? []).map((v) => ({
    voice_id: v.voice_id,
    name: v.name,
    category: v.category || "premade",
    description: v.description ?? null,
    preview_url: v.preview_url ?? null,
    labels: v.labels ?? {},
  }));
}

export async function fetchElevenLabsSubscription(): Promise<{
  tier: string;
  character_count: number;
  character_limit: number;
  can_use_instant_voice_cloning: boolean;
}> {
  const apiKey = getElevenLabsApiKey();
  const res = await fetch(`${ELEVENLABS_BASE_URL}/user/subscription`, {
    method: "GET",
    headers: {
      "xi-api-key": apiKey,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    await parseElevenLabsError(res);
  }

  return res.json();
}

export interface ElevenLabsTtsInput {
  voiceId: string;
  text: string;
  modelId?: string;
  outputFormat?: string;
  languageCode?: string;
  voiceSettings?: {
    stability?: number;
    similarity_boost?: number;
    style?: number;
    use_speaker_boost?: boolean;
  };
}

export async function generateElevenLabsSpeech(input: ElevenLabsTtsInput): Promise<{
  audioBase64: string;
  mimeType: string;
  model: string;
  outputFormat: string;
}> {
  const apiKey = getElevenLabsApiKey();

  const allowedModels = new Set<string>(SUPPORTED_ELEVENLABS_MODELS.map((m) => m.id));
  const modelId = input.modelId && allowedModels.has(input.modelId) ? input.modelId : "eleven_multilingual_v2";

  const allowedFormats = new Set<string>(SUPPORTED_ELEVENLABS_FORMATS.map((f) => f.id));
  const outputFormat =
    input.outputFormat && allowedFormats.has(input.outputFormat) ? input.outputFormat : "mp3_44100_128";

  const payload: Record<string, unknown> = {
    text: input.text,
    model_id: modelId,
    voice_settings: {
      stability: input.voiceSettings?.stability ?? 0.5,
      similarity_boost: input.voiceSettings?.similarity_boost ?? 0.75,
      style: input.voiceSettings?.style ?? 0.2,
      use_speaker_boost: input.voiceSettings?.use_speaker_boost ?? true,
    },
  };

  // language_code is supported on Turbo v2.5 / Flash v2.5
  if (input.languageCode && (modelId === "eleven_flash_v2_5" || modelId === "eleven_turbo_v2_5")) {
    payload.language_code = input.languageCode.split("-")[0];
  }

  const res = await fetch(
    `${ELEVENLABS_BASE_URL}/text-to-speech/${encodeURIComponent(input.voiceId)}?output_format=${encodeURIComponent(outputFormat)}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!res.ok) {
    await parseElevenLabsError(res);
  }

  const arrayBuffer = await res.arrayBuffer();
  const audioBase64 = Buffer.from(arrayBuffer).toString("base64");

  return {
    audioBase64,
    mimeType: "audio/mpeg",
    model: modelId,
    outputFormat,
  };
}

export interface ElevenLabsVoiceDesignInput {
  voiceDescription: string;
  text: string;
  guidanceScale?: number;
  loudness?: number;
}

export async function generateElevenLabsVoicePreviews(input: ElevenLabsVoiceDesignInput): Promise<{
  previews: Array<{
    generated_voice_id: string;
    audio_base_64: string;
    media_type: string;
    duration_secs: number;
  }>;
  text: string;
}> {
  const apiKey = getElevenLabsApiKey();

  const res = await fetch(`${ELEVENLABS_BASE_URL}/text-to-voice/create-previews`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      voice_description: input.voiceDescription,
      text: input.text,
      guidance_scale: input.guidanceScale ?? 5,
      loudness: input.loudness ?? 0.5,
    }),
  });

  if (!res.ok) {
    await parseElevenLabsError(res);
  }

  return res.json();
}

export async function saveElevenLabsDesignedVoice(input: {
  voiceName: string;
  voiceDescription: string;
  generatedVoiceId: string;
  labels?: Record<string, string>;
}): Promise<ElevenLabsVoice> {
  const apiKey = getElevenLabsApiKey();

  const res = await fetch(`${ELEVENLABS_BASE_URL}/text-to-voice/create-voice-from-preview`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      voice_name: input.voiceName,
      voice_description: input.voiceDescription,
      generated_voice_id: input.generatedVoiceId,
      labels: input.labels ?? {},
    }),
  });

  if (!res.ok) {
    await parseElevenLabsError(res);
  }

  return res.json();
}
