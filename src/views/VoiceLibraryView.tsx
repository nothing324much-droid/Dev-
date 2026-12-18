import React, { useMemo, useRef, useState } from "react";
import { Check, Loader2, Play, Search, Square, Volume2 } from "lucide-react";
import { base64ToBlob } from "../lib/audioExport";
import type { EngineType, VoiceItem } from "../types/voice";

interface VoiceLibraryViewProps {
  voices: VoiceItem[];
  loadingElevenLabs: boolean;
  elevenLabsConfigured: boolean;
  elevenLabsError: string | null;
  selectedVoiceId: string;
  selectedEngine: EngineType;
  onSelectVoice: (voice: VoiceItem) => void;
  onRefreshElevenLabs: () => void;
  onOpenSettings: () => void;
}

export const VoiceLibraryView: React.FC<VoiceLibraryViewProps> = ({
  voices,
  loadingElevenLabs,
  elevenLabsConfigured,
  elevenLabsError,
  selectedVoiceId,
  selectedEngine,
  onSelectVoice,
  onRefreshElevenLabs,
  onOpenSettings,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [engineFilter, setEngineFilter] = useState<"all" | EngineType>("all");
  const [accentFilter, setAccentFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("all");

  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const accents = useMemo(() => {
    const set = new Set<string>();
    voices.forEach((v) => {
      if (v.accent) set.add(v.accent);
    });
    return ["all", ...Array.from(set).sort()];
  }, [voices]);

  const languages = useMemo(() => {
    const set = new Set<string>();
    voices.forEach((v) => {
      if (v.language) set.add(v.language);
    });
    return ["all", ...Array.from(set).sort()];
  }, [voices]);

  const filteredVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return voices.filter((v) => {
      if (engineFilter !== "all" && v.engine !== engineFilter) return false;
      if (accentFilter !== "all" && v.accent !== accentFilter) return false;
      if (languageFilter !== "all" && v.language !== languageFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q) ||
        v.accent.toLowerCase().includes(q) ||
        v.style.toLowerCase().includes(q)
      );
    });
  }, [voices, searchQuery, engineFilter, accentFilter, languageFilter]);

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewingId(null);
  };

  const handlePreviewVoice = async (voice: VoiceItem) => {
    if (previewingId === voice.id) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewError(null);

    if (voice.previewUrl) {
      const audio = new Audio(voice.previewUrl);
      previewAudioRef.current = audio;
      setPreviewingId(voice.id);
      audio.onended = () => setPreviewingId(null);
      audio.onerror = () => {
        setPreviewingId(null);
        setPreviewError(`Unable to play preview for ${voice.name}.`);
      };
      await audio.play().catch(() => {
        setPreviewingId(null);
      });
      return;
    }

    // Real audio preview synthesis for Gemini Neural voices or custom presets
    setLoadingPreviewId(voice.id);
    try {
      const res = await fetch("/api/tts/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `Hello, I am ${voice.name}. Ready to narrate your next script with clarity and presence.`,
          voice: voice.id.startsWith("preset_") ? "Kore" : voice.id,
          language: "en-US",
          style: voice.style || undefined,
          expressive: voice.id.startsWith("preset_"),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate voice preview.");
      }

      const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      setPreviewingId(voice.id);
      audio.onended = () => {
        setPreviewingId(null);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Preview playback failed.");
    } finally {
      setLoadingPreviewId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & ElevenLabs Setup Notice when unconfigured */}
      {!elevenLabsConfigured && (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold">ElevenLabs Voices Unavailable</div>
            <p className="text-xs text-[var(--text-secondary)]">
              Add <code className="font-mono-tabular text-[var(--text-primary)]">ELEVENLABS_API_KEY</code> in Settings &gt; Secrets to load your ElevenLabs voice catalog. Gemini Neural Voices remain ready below.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            View Setup Guide
          </button>
        </div>
      )}

      {elevenLabsError && elevenLabsConfigured && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-rose-300">{elevenLabsError}</p>
          <button
            type="button"
            onClick={onRefreshElevenLabs}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-500/20 text-xs font-medium text-rose-200 whitespace-nowrap"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search voices by name, accent, or tone..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            {(["all", "elevenlabs", "gemini"] as const).map((eng) => (
              <button
                key={eng}
                type="button"
                onClick={() => setEngineFilter(eng)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  engineFilter === eng
                    ? "bg-[var(--accent-primary)] text-white"
                    : "bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {eng === "all" ? "All Engines" : eng === "elevenlabs" ? "ElevenLabs" : "Gemini Neural"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-[var(--text-secondary)]">Accent</span>
            <select
              value={accentFilter}
              onChange={(e) => setAccentFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {accents.map((acc) => (
                <option key={acc} value={acc}>
                  {acc === "all" ? "All Accents" : acc}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[var(--text-secondary)]">Language</span>
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang === "all" ? "All Languages" : lang}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {previewError && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-300">
          {previewError}
        </div>
      )}

      {/* Voice List */}
      {loadingElevenLabs && voices.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-40 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] animate-pulse" />
          ))}
        </div>
      ) : filteredVoices.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-8 text-center space-y-2">
          <Volume2 className="w-8 h-8 text-[var(--text-secondary)] mx-auto" />
          <div className="text-sm font-medium">No matching voices</div>
          <p className="text-xs text-[var(--text-secondary)]">
            Try clearing your search query or switching filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredVoices.map((voice) => {
            const isSelected = selectedVoiceId === voice.id && selectedEngine === voice.engine;
            const isPlayingThis = previewingId === voice.id;
            const isLoadingThis = loadingPreviewId === voice.id;

            return (
              <div
                key={`${voice.engine}-${voice.id}`}
                className={`rounded-2xl bg-[var(--bg-surface)] border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? "border-[var(--accent-primary)]"
                    : "border-[var(--border-hairline)]"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-semibold truncate">{voice.name}</h3>
                    <span className="text-xs text-[var(--text-secondary)] shrink-0">
                      {voice.engine === "elevenlabs" ? "ElevenLabs" : "Gemini"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <span>{voice.gender}</span>
                    <span aria-hidden="true">·</span>
                    <span>{voice.accent}</span>
                    <span aria-hidden="true">·</span>
                    <span>{voice.language}</span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {voice.description || voice.style}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handlePreviewVoice(voice)}
                    disabled={isLoadingThis}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {isLoadingThis ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPlayingThis ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isPlayingThis ? "Stop" : "Preview"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectVoice(voice)}
                    className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      isSelected
                        ? "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                        : "bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white"
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>{isSelected ? "Selected" : "Use Voice"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
