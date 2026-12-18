import React, { useState } from "react";
import { Check, Loader2, Play, Save, Sliders, Square, Trash2 } from "lucide-react";
import { base64ToBlob } from "../lib/audioExport";
import type { CustomVoicePreset, EngineType, ServerStatus } from "../types/voice";

interface VoiceDesignViewProps {
  status: ServerStatus | null;
  presets: CustomVoicePreset[];
  onSavePreset: (preset: CustomVoicePreset) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  onApplyDesignedVoice: (engine: EngineType, voiceId: string, voiceName: string, stylePrompt?: string) => void;
  onRefreshElevenLabsVoices: () => void;
}

interface DesignedPreview {
  id: string;
  audioBase64: string;
  mimeType: string;
  durationSecs?: number;
  engine: EngineType;
}

const ACCENTS = ["American", "British", "Australian", "Indian", "Irish", "Neutral Global"];
const TONES = ["Warm & Conversational", "Authoritative & Deep", "Energetic & Bright", "Calm & Meditative", "Dramatic Storyteller"];
const STYLES = ["Documentary Narration", "Podcast Host", "Audiobook Character", "Commercial Ad", "Educational Tutor"];

export const VoiceDesignView: React.FC<VoiceDesignViewProps> = ({
  status,
  presets,
  onSavePreset,
  onDeletePreset,
  onApplyDesignedVoice,
  onRefreshElevenLabsVoices,
}) => {
  const [engine, setEngine] = useState<EngineType>(status?.elevenLabsConfigured ? "elevenlabs" : "gemini");
  const [accent, setAccent] = useState("British");
  const [tone, setTone] = useState("Warm & Conversational");
  const [style, setStyle] = useState("Documentary Narration");
  const [baseVoice, setBaseVoice] = useState("Kore");
  const [description, setDescription] = useState(
    "A warm, articulate British studio narrator in their mid-30s with crisp diction, subtle cinematic gravitas, and natural unhurried pacing.",
  );
  const [previewText, setPreviewText] = useState(
    "Every great story begins in silence. When the right voice arrives, a single sentence can carry listeners across continents, memories, and entire worlds yet to be imagined.",
  );
  const [voiceName, setVoiceName] = useState("");

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [previews, setPreviews] = useState<DesignedPreview[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const handleGeneratePreviews = async () => {
    setError(null);
    setSaveSuccess(null);

    const fullPrompt = `${description.trim()} Accent: ${accent}. Tone: ${tone}. Style: ${style}.`;

    if (engine === "elevenlabs") {
      if (!status?.elevenLabsConfigured) {
        setError("ElevenLabs API key is not configured. Switch to Gemini Voice Design or add ELEVENLABS_API_KEY in Settings > Secrets.");
        return;
      }
      if (previewText.trim().length < 100) {
        setError("ElevenLabs Voice Design requires at least 100 characters of preview text.");
        return;
      }

      setIsGenerating(true);
      try {
        const res = await fetch("/api/elevenlabs/voice-design", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voiceDescription: fullPrompt,
            text: previewText.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to generate voice design previews.");

        const mapped: DesignedPreview[] = (data.previews ?? []).map(
          (p: { generated_voice_id: string; audio_base_64: string; media_type?: string; duration_secs?: number }) => ({
            id: p.generated_voice_id,
            audioBase64: p.audio_base_64,
            mimeType: p.media_type || "audio/mpeg",
            durationSecs: p.duration_secs,
            engine: "elevenlabs",
          }),
        );
        setPreviews(mapped);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Voice design failed.");
      } finally {
        setIsGenerating(false);
      }
    } else {
      // Gemini 3.8 Flash TTS Voice Design
      setIsGenerating(true);
      try {
        const res = await fetch("/api/tts/gemini", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: previewText.trim(),
            voice: baseVoice,
            language: accent === "British" ? "en-GB" : accent === "Indian" ? "en-IN" : accent === "Australian" ? "en-AU" : "en-US",
            style: fullPrompt,
            expressive: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to synthesize Gemini voice design.");

        setPreviews([
          {
            id: `gemini_design_${Date.now()}`,
            audioBase64: data.audioBase64,
            mimeType: data.mimeType || "audio/wav",
            engine: "gemini",
          },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gemini voice design failed.");
      } finally {
        setIsGenerating(false);
      }
    }
  };

  const handleTogglePlay = async (preview: DesignedPreview) => {
    if (audioEl) {
      audioEl.pause();
      setAudioEl(null);
    }
    if (playingId === preview.id) {
      setPlayingId(null);
      return;
    }

    const blob = base64ToBlob(preview.audioBase64, preview.mimeType);
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    setAudioEl(audio);
    setPlayingId(preview.id);
    audio.onended = () => {
      setPlayingId(null);
      URL.revokeObjectURL(url);
    };
    await audio.play();
  };

  const handleSaveVoice = async (preview: DesignedPreview) => {
    const cleanName = voiceName.trim() || `${accent} ${tone.split(" ")[0]} Voice`;
    setIsSaving(true);
    setError(null);
    setSaveSuccess(null);

    try {
      if (preview.engine === "elevenlabs") {
        const res = await fetch("/api/elevenlabs/voice-design/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voiceName: cleanName,
            voiceDescription: `${description.trim()} (${accent}, ${tone}, ${style})`,
            generatedVoiceId: preview.id,
            labels: { accent, tone, style },
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to save voice to ElevenLabs library.");
        onRefreshElevenLabsVoices();
        setSaveSuccess(`Saved "${cleanName}" to your ElevenLabs Voice Library.`);
      } else {
        const preset: CustomVoicePreset = {
          id: `preset_${Date.now()}`,
          name: cleanName,
          description: `${description.trim()} Accent: ${accent}. Tone: ${tone}. Style: ${style}.`,
          accent,
          tone,
          style,
          baseVoice,
          createdAt: new Date().toISOString(),
        };
        await onSavePreset(preset);
        setSaveSuccess(`Saved "${cleanName}" to your custom voice presets.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save voice.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Voice Design Controls */}
        <section className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">AI Voice Design</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Craft an original voice persona from natural text descriptions.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setEngine("gemini")}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  engine === "gemini" ? "bg-[var(--accent-primary)] text-white" : "text-[var(--text-secondary)]"
                }`}
              >
                Gemini 3.8 TTS
              </button>
              <button
                type="button"
                onClick={() => setEngine("elevenlabs")}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  engine === "elevenlabs" ? "bg-[var(--accent-primary)] text-white" : "text-[var(--text-secondary)]"
                }`}
              >
                ElevenLabs Design
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Accent</span>
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {ACCENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Tone</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {TONES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Style</span>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {STYLES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>

          {engine === "gemini" && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Base Gemini Timbre</span>
              <select
                value={baseVoice}
                onChange={(e) => setBaseVoice(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {(status?.geminiVoices ?? []).map((gv) => (
                  <option key={gv.id} value={gv.id}>
                    {gv.name} — {gv.style}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Voice Description Prompt</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe age, timbre, pacing, emotional nuance, and microphone presence..."
              className="w-full p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm leading-relaxed focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="font-medium">Preview Script</span>
              <span className="font-mono-tabular">{previewText.length} chars</span>
            </div>
            <textarea
              rows={3}
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder="Enter at least 100 characters for voice preview..."
              className="w-full p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm leading-relaxed focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </label>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {saveSuccess && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGeneratePreviews}
            className="w-full min-h-[48px] px-5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sliders className="w-4 h-4" />}
            <span>{isGenerating ? "Designing Voice Preview..." : "Generate Voice Preview"}</span>
          </button>
        </section>

        {/* Generated Previews & Saved Presets */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-4">
            <h3 className="font-display text-base font-semibold">Generated Voice Previews</h3>

            {previews.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Adjust your voice characteristics on the left and click Generate Voice Preview to audition synthesized samples.
              </p>
            ) : (
              <div className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[var(--text-secondary)]">Name this voice before saving</span>
                  <input
                    type="text"
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    placeholder={`${accent} ${tone.split(" ")[0]} Voice`}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </label>

                {previews.map((preview, idx) => (
                  <div
                    key={preview.id}
                    className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        Candidate {idx + 1} · {preview.engine === "elevenlabs" ? "ElevenLabs" : "Gemini 3.8"}
                      </span>
                      {preview.durationSecs && (
                        <span className="font-mono-tabular text-[var(--text-secondary)]">
                          {preview.durationSecs.toFixed(1)}s
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePlay(preview)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                      >
                        {playingId === preview.id ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{playingId === preview.id ? "Stop" : "Listen"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSaveVoice(preview)}
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Voice</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Saved Custom Presets */}
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3">
            <h3 className="font-display text-base font-semibold">Saved Voice Presets</h3>
            {presets.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Saved custom voice designs appear here for one-tap reuse in Voice Studio.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {presets.map((preset) => (
                  <div key={preset.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{preset.name}</div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {preset.baseVoice} · {preset.accent || "Custom"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onApplyDesignedVoice("gemini", preset.baseVoice, preset.name, preset.description)
                        }
                        className="min-h-[40px] px-3 rounded-lg bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] text-xs font-semibold whitespace-nowrap"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        aria-label={`Delete ${preset.name}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-rose-500/15 text-[var(--text-secondary)] hover:text-rose-400 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
