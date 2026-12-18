import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Library,
  Loader2,
  Mic,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import { WaveformPlayer } from "../components/WaveformPlayer";
import type {
  EngineType,
  GeneratedClip,
  ServerStatus,
  VoiceItem,
  WritingMode,
} from "../types/voice";

interface VoiceStudioViewProps {
  status: ServerStatus | null;
  voices: VoiceItem[];
  projectTitle: string;
  onChangeTitle: (title: string) => void;
  scriptText: string;
  onChangeText: (text: string) => void;
  engine: EngineType;
  onChangeEngine: (engine: EngineType) => void;
  selectedVoiceId: string;
  onSelectVoiceId: (id: string) => void;
  language: string;
  onChangeLanguage: (lang: string) => void;
  customStylePrompt: string;
  onChangeCustomStylePrompt: (style: string) => void;
  defaultFormat: string;
  defaultSpeed: number;
  currentClip: GeneratedClip | null;
  onClipGenerated: (clip: GeneratedClip) => void;
  onSaveProject: (clip: GeneratedClip) => Promise<void>;
  isSavingProject: boolean;
  savedProjectId: string | null;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
}

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "es-ES", label: "Spanish" },
  { code: "fr-FR", label: "French" },
  { code: "de-DE", label: "German" },
  { code: "it-IT", label: "Italian" },
  { code: "pt-BR", label: "Portuguese (Brazil)" },
  { code: "hi-IN", label: "Hindi" },
  { code: "ja-JP", label: "Japanese" },
  { code: "ko-KR", label: "Korean" },
  { code: "zh-CN", label: "Chinese (Mandarin)" },
];

const WRITING_MODES: Array<{ id: WritingMode; label: string; group: "create" | "edit" }> = [
  { id: "youtube", label: "YouTube Script", group: "create" },
  { id: "story", label: "Story", group: "create" },
  { id: "educational", label: "Educational", group: "create" },
  { id: "podcast", label: "Podcast Script", group: "create" },
  { id: "ad", label: "Advertisement", group: "create" },
  { id: "short", label: "Short-Form Video", group: "create" },
  { id: "improve", label: "Improve Text", group: "edit" },
  { id: "summarize", label: "Summarize", group: "edit" },
  { id: "prepare", label: "Prepare Narration", group: "edit" },
];

export const VoiceStudioView: React.FC<VoiceStudioViewProps> = ({
  status,
  voices,
  projectTitle,
  onChangeTitle,
  scriptText,
  onChangeText,
  engine,
  onChangeEngine,
  selectedVoiceId,
  onSelectVoiceId,
  language,
  onChangeLanguage,
  customStylePrompt,
  onChangeCustomStylePrompt,
  defaultFormat,
  defaultSpeed,
  currentClip,
  onClipGenerated,
  onSaveProject,
  isSavingProject,
  savedProjectId,
  onOpenLibrary,
  onOpenSettings,
}) => {
  const maxChars = status?.maxTextLength ?? 5000;
  const charCount = scriptText.length;
  const wordCount = scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0;
  const estSeconds = Math.round((wordCount / 145) * 60);

  // ElevenLabs settings
  const [elevenModel, setElevenModel] = useState("eleven_multilingual_v2");
  const [elevenFormat, setElevenFormat] = useState(defaultFormat || "mp3_44100_128");
  const [stability, setStability] = useState(0.5);
  const [similarity, setSimilarity] = useState(0.75);
  const [styleStrength, setStyleStrength] = useState(0.2);

  // Gemini TTS dual-speaker dialogue settings
  const [dialogueMode, setDialogueMode] = useState(false);
  const [speaker1Name, setSpeaker1Name] = useState("Alex");
  const [speaker1Voice, setSpeaker1Voice] = useState("Puck");
  const [speaker2Name, setSpeaker2Name] = useState("Sam");
  const [speaker2Voice, setSpeaker2Voice] = useState("Kore");

  // AI Writing Assistant state
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [writingMode, setWritingMode] = useState<WritingMode>("youtube");
  const [writingPrompt, setWritingPrompt] = useState("");
  const [writingTone, setWritingTone] = useState("Natural & Engaging");
  const [writingDuration, setWritingDuration] = useState("30 seconds");
  const [isAssisting, setIsAssisting] = useState(false);
  const [assistError, setAssistError] = useState<string | null>(null);

  // Speech generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressLabel, setProgressLabel] = useState("");
  const [genError, setGenError] = useState<string | null>(null);

  const engineVoices = voices.filter((v) => v.engine === engine);
  const activeVoice =
    engineVoices.find((v) => v.id === selectedVoiceId) ?? engineVoices[0] ?? null;

  const handleRunWritingAssistant = async () => {
    setAssistError(null);
    if (!writingPrompt.trim() && !scriptText.trim()) {
      setAssistError("Enter a topic prompt or add script text to refine.");
      return;
    }

    setIsAssisting(true);
    try {
      const res = await fetch("/api/gemini/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: writingMode,
          prompt: writingPrompt.trim(),
          currentText: scriptText.trim() || undefined,
          tone: writingTone,
          language,
          targetDuration: writingDuration,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gemini writing assistant failed.");
      }

      onChangeText(data.text);
      if (!projectTitle.trim() || projectTitle === "Untitled Voiceover") {
        const modeTitle = WRITING_MODES.find((m) => m.id === writingMode)?.label || "AI Script";
        onChangeTitle(`${modeTitle} Draft`);
      }
    } catch (err) {
      setAssistError(err instanceof Error ? err.message : "Could not generate script.");
    } finally {
      setIsAssisting(false);
    }
  };

  const handleGenerateSpeech = async () => {
    setGenError(null);
    if (!scriptText.trim()) {
      setGenError("Enter or generate a script before generating speech.");
      return;
    }
    if (charCount > maxChars) {
      setGenError(`Script exceeds ${maxChars} characters.`);
      return;
    }

    if (engine === "elevenlabs" && !status?.elevenLabsConfigured) {
      setGenError("ElevenLabs API key is missing. Switch to Gemini Neural Engine or configure ELEVENLABS_API_KEY in Settings > Secrets.");
      return;
    }

    setIsGenerating(true);
    setProgressLabel(
      engine === "elevenlabs"
        ? "Synthesizing audio with ElevenLabs..."
        : dialogueMode
          ? "Directing multi-speaker scene with Gemini 3.8 TTS..."
          : "Synthesizing voice with Gemini 3.8 TTS...",
    );

    try {
      const { analyzeAudioBlob, base64ToBlob } = await import("../lib/audioExport");

      if (engine === "elevenlabs") {
        const voiceToUse = activeVoice?.id || selectedVoiceId;
        if (!voiceToUse) {
          throw new Error("Select an ElevenLabs voice before generating.");
        }

        const res = await fetch("/api/elevenlabs/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voiceId: voiceToUse,
            text: scriptText.trim(),
            modelId: elevenModel,
            outputFormat: elevenFormat,
            languageCode: language,
            voiceSettings: {
              stability,
              similarity_boost: similarity,
              style: styleStrength,
              use_speaker_boost: true,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "ElevenLabs generation failed.");

        setProgressLabel("Analyzing waveform...");
        const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/mpeg");
        const { durationSec, peaks } = await analyzeAudioBlob(blob);

        onClipGenerated({
          id: `proj_${Date.now()}`,
          title: projectTitle.trim() || "Untitled Voiceover",
          blob,
          mimeType: data.mimeType || "audio/mpeg",
          durationSec,
          peaks,
          engine: "elevenlabs",
          voiceId: voiceToUse,
          voiceName: activeVoice?.name || "ElevenLabs Voice",
          language,
          modelId: elevenModel,
          format: elevenFormat,
          text: scriptText.trim(),
          createdAt: new Date().toISOString(),
        });
      } else {
        const voiceToUse = activeVoice?.id || "Kore";
        const res = await fetch("/api/tts/gemini", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: scriptText.trim(),
            voice: voiceToUse,
            language,
            style: customStylePrompt.trim() || undefined,
            expressive: Boolean(customStylePrompt.trim() || dialogueMode),
            dialogue: dialogueMode
              ? {
                  enabled: true,
                  speaker1Name,
                  speaker1Voice,
                  speaker2Name,
                  speaker2Voice,
                }
              : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gemini TTS generation failed.");

        setProgressLabel("Analyzing waveform...");
        const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
        const { durationSec, peaks } = await analyzeAudioBlob(blob);

        onClipGenerated({
          id: `proj_${Date.now()}`,
          title: projectTitle.trim() || "Untitled Voiceover",
          blob,
          mimeType: data.mimeType || "audio/wav",
          durationSec,
          peaks,
          engine: "gemini",
          voiceId: voiceToUse,
          voiceName: dialogueMode ? `${speaker1Name} & ${speaker2Name}` : activeVoice?.name || voiceToUse,
          language,
          modelId: data.model || "gemini-3.8-flash-lite-tts",
          format: "mp3_44100_128",
          text: scriptText.trim(),
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Speech generation failed.");
    } finally {
      setIsGenerating(false);
      setProgressLabel("");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Script Editor & AI Writing Assistant */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5 space-y-4">
            {/* Project Title + Assistant Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => onChangeTitle(e.target.value)}
                maxLength={120}
                placeholder="Project title..."
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm font-semibold focus:outline-none focus:border-[var(--accent-primary)]"
              />

              <button
                type="button"
                onClick={() => setAssistantOpen((prev) => !prev)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  assistantOpen
                    ? "bg-[var(--accent-primary)] text-white"
                    : "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/25"
                }`}
              >
                <Wand2 className="w-4 h-4" />
                <span>AI Script Assistant</span>
                {assistantOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Collapsible Gemini 4 Hydrogen Writing Assistant */}
            {assistantOpen && (
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
                    <Sparkles className="w-4 h-4" />
                    <span>Gemini 4 Hydrogen Writing Assistant</span>
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)]">Script Generation & Editing</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {WRITING_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWritingMode(m.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors ${
                        writingMode === m.id
                          ? "bg-[var(--accent-primary)] text-white"
                          : "bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-[var(--text-secondary)]">Tone</span>
                    <input
                      type="text"
                      value={writingTone}
                      onChange={(e) => setWritingTone(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[var(--text-secondary)]">Target Duration</span>
                    <select
                      value={writingDuration}
                      onChange={(e) => setWritingDuration(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                    >
                      <option value="15 seconds">15 seconds</option>
                      <option value="30 seconds">30 seconds</option>
                      <option value="60 seconds">60 seconds</option>
                      <option value="2 minutes">2 minutes</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={writingPrompt}
                    onChange={(e) => setWritingPrompt(e.target.value)}
                    placeholder={
                      writingMode === "improve" || writingMode === "summarize" || writingMode === "prepare"
                        ? "Optional instructions (e.g. 'make it punchier for mobile viewers')..."
                        : "Describe your topic (e.g. '5 ocean mysteries for a YouTube intro')..."
                    }
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    disabled={isAssisting}
                    onClick={handleRunWritingAssistant}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {isAssisting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    <span>{isAssisting ? "Writing..." : "Apply to Script"}</span>
                  </button>
                </div>

                {assistError && <p className="text-xs text-rose-400">{assistError}</p>}
              </div>
            )}

            {/* Main Large Text Editor */}
            <textarea
              rows={10}
              value={scriptText}
              onChange={(e) => onChangeText(e.target.value)}
              maxLength={maxChars}
              placeholder="Type or paste your narration script here, or open the AI Script Assistant above to draft a script..."
              className="w-full p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm sm:text-base leading-relaxed focus:outline-none focus:border-[var(--accent-primary)] resize-y min-h-[220px]"
            />

            {/* Footer Telemetry */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-3 font-mono-tabular">
                <span className={charCount > maxChars * 0.9 ? "text-amber-400" : ""}>
                  {charCount.toLocaleString()} / {maxChars.toLocaleString()} chars
                </span>
                <span aria-hidden="true">·</span>
                <span>{wordCount} words</span>
                <span aria-hidden="true">·</span>
                <span>~{estSeconds}s</span>
              </div>

              {scriptText.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeText("")}
                  className="min-h-[36px] px-2.5 rounded-lg hover:bg-[var(--bg-elevated)] text-xs flex items-center gap-1.5 transition-colors"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Voice, Engine, & Synthesis Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5 space-y-5">
            {/* Engine Switch */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Speech Synthesis Engine</span>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => onChangeEngine("gemini")}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    engine === "gemini"
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Gemini Voice
                </button>
                <button
                  type="button"
                  onClick={() => onChangeEngine("elevenlabs")}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    engine === "elevenlabs"
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  ElevenLabs API
                </button>
              </div>
            </div>

            {engine === "elevenlabs" && !status?.elevenLabsConfigured && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-amber-300">ElevenLabs Key Required</div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Add <code className="font-mono-tabular text-[var(--text-primary)]">ELEVENLABS_API_KEY</code> in Settings &gt; Secrets to synthesize with ElevenLabs, or switch to Gemini Voice for immediate speech generation.
                </p>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Open Settings
                </button>
              </div>
            )}

            {/* Voice Selection */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Voice</span>
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1"
                >
                  <Library className="w-3.5 h-3.5" />
                  <span>Browse Library</span>
                </button>
              </div>

              <select
                value={activeVoice?.id || ""}
                onChange={(e) => onSelectVoiceId(e.target.value)}
                disabled={engineVoices.length === 0}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)] disabled:opacity-50"
              >
                {engineVoices.length === 0 ? (
                  <option value="">No voices loaded for this engine</option>
                ) : (
                  engineVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.accent} · {v.gender})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Language Selection */}
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Language</span>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Engine-specific Controls */}
            {engine === "elevenlabs" ? (
              <div className="space-y-4 pt-1 border-t border-[var(--border-hairline)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-[var(--text-secondary)]">Model</span>
                    <select
                      value={elevenModel}
                      onChange={(e) => setElevenModel(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                    >
                      {(status?.elevenLabsModels ?? []).map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-[var(--text-secondary)]">Audio Format</span>
                    <select
                      value={elevenFormat}
                      onChange={(e) => setElevenFormat(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                    >
                      {(status?.elevenLabsFormats ?? []).map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Stability</span>
                      <span className="font-mono-tabular">{Math.round(stability * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={stability}
                      onChange={(e) => setStability(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Similarity Boost</span>
                      <span className="font-mono-tabular">{Math.round(similarity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={similarity}
                      onChange={(e) => setSimilarity(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Style Exaggeration</span>
                      <span className="font-mono-tabular">{Math.round(styleStrength * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={styleStrength}
                      onChange={(e) => setStyleStrength(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 pt-1 border-t border-[var(--border-hairline)]">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Voice Direction / Style Cue (Optional)
                  </span>
                  <input
                    type="text"
                    value={customStylePrompt}
                    onChange={(e) => onChangeCustomStylePrompt(e.target.value)}
                    placeholder="e.g. Warm documentary narrator, calm unhurried pacing"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setDialogueMode((prev) => !prev)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-medium flex items-center justify-between transition-colors ${
                    dialogueMode
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]"
                      : "border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    <span>Two-Speaker Dialogue Mode</span>
                  </span>
                  <span>{dialogueMode ? "On" : "Off"}</span>
                </button>

                {dialogueMode && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3">
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={speaker1Name}
                        onChange={(e) => setSpeaker1Name(e.target.value)}
                        placeholder="Speaker 1"
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                      />
                      <select
                        value={speaker1Voice}
                        onChange={(e) => setSpeaker1Voice(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                      >
                        {(status?.geminiVoices ?? []).map((gv) => (
                          <option key={gv.id} value={gv.id}>{gv.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={speaker2Name}
                        onChange={(e) => setSpeaker2Name(e.target.value)}
                        placeholder="Speaker 2"
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                      />
                      <select
                        value={speaker2Voice}
                        onChange={(e) => setSpeaker2Voice(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                      >
                        {(status?.geminiVoices ?? []).map((gv) => (
                          <option key={gv.id} value={gv.id}>{gv.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {genError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-300">
                {genError}
              </div>
            )}

            {/* Primary Generate Speech Button */}
            <button
              type="button"
              disabled={isGenerating || !scriptText.trim()}
              onClick={handleGenerateSpeech}
              className="w-full min-h-[52px] px-5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
              <span>{isGenerating ? progressLabel || "Generating Speech..." : "Generate Speech"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Integrated Audio Studio */}
      <WaveformPlayer
        clip={currentClip}
        defaultSpeed={defaultSpeed}
        onSaveProject={onSaveProject}
        isSavingProject={isSavingProject}
        savedProjectId={savedProjectId}
      />
    </div>
  );
};
