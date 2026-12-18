import { Mp3Encoder } from "@breezystack/lamejs";

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function analyzeAudioBlob(blob: Blob, barCount = 72): Promise<{
  durationSec: number;
  peaks: number[];
}> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(channelData.length / barCount));
    const peaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * step;
      const end = Math.min(channelData.length, start + step);
      let maxVal = 0;
      for (let j = start; j < end; j++) {
        const abs = Math.abs(channelData[j]);
        if (abs > maxVal) maxVal = abs;
      }
      peaks.push(Math.max(0.08, Math.min(1, maxVal)));
    }

    return {
      durationSec: audioBuffer.duration,
      peaks,
    };
  } finally {
    await ctx.close();
  }
}

export async function exportBlobAsMp3(blob: Blob, filename: string): Promise<void> {
  let mp3Blob = blob;

  // If the audio is WAV (e.g. from Gemini 3.8 TTS), decode and encode to real MP3 via lamejs
  if (!blob.type.includes("mpeg") && !blob.type.includes("mp3")) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const sampleRate = audioBuffer.sampleRate;
      const floatSamples = audioBuffer.getChannelData(0);
      const int16Samples = new Int16Array(floatSamples.length);

      for (let i = 0; i < floatSamples.length; i++) {
        const clamped = Math.max(-1, Math.min(1, floatSamples[i]));
        int16Samples[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      }

      const encoder = new Mp3Encoder(1, sampleRate, 128);
      const blockSize = 1152;
      const mp3Chunks: Uint8Array[] = [];

      for (let i = 0; i < int16Samples.length; i += blockSize) {
        const chunk = int16Samples.subarray(i, i + blockSize);
        const encoded = encoder.encodeBuffer(chunk);
        if (encoded.length > 0) {
          mp3Chunks.push(new Uint8Array(encoded));
        }
      }

      const flushed = encoder.flush();
      if (flushed.length > 0) {
        mp3Chunks.push(new Uint8Array(flushed));
      }

      mp3Blob = new Blob(mp3Chunks as BlobPart[], { type: "audio/mpeg" });
    } finally {
      await ctx.close();
    }
  }

  const safeName = filename.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "eleven_voice_audio";
  const url = URL.createObjectURL(mp3Blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${safeName}.mp3`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
