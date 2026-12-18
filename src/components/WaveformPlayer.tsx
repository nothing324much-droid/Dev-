import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Pause, Play, Save, Square } from "lucide-react";
import { exportBlobAsMp3, formatDuration } from "../lib/audioExport";
import type { GeneratedClip } from "../types/voice";

interface WaveformPlayerProps {
  clip: GeneratedClip | null;
  defaultSpeed?: number;
  onSaveProject?: (clip: GeneratedClip) => Promise<void>;
  isSavingProject?: boolean;
  savedProjectId?: string | null;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  clip,
  defaultSpeed = 1,
  onSaveProject,
  isSavingProject = false,
  savedProjectId,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(defaultSpeed);
  const [isExportingMp3, setIsExportingMp3] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const objectUrl = useMemo(() => {
    if (!clip) return null;
    return URL.createObjectURL(clip.blob);
  }, [clip]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(clip?.durationSec ?? 0);
    setExportError(null);
  }, [clip]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, objectUrl]);

  // Draw crisp responsive waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !clip) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, rect.width);
    const height = 72;

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const peaks = clip.peaks.length > 0 ? clip.peaks : Array.from({ length: 64 }, () => 0.35);
    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const barGap = 3;
    const barWidth = Math.max(2, (width - barGap * (peaks.length - 1)) / peaks.length);

    const isDark = document.documentElement.classList.contains("dark");
    const playedColor = isDark ? "#9475F5" : "#7353EA";
    const unplayedColor = isDark ? "rgba(165, 167, 181, 0.25)" : "rgba(16, 18, 26, 0.16)";

    peaks.forEach((peak, idx) => {
      const x = idx * (barWidth + barGap);
      const barHeight = Math.max(6, peak * (height - 10));
      const y = (height - barHeight) / 2;
      const ratio = idx / peaks.length;

      ctx.fillStyle = ratio <= progress ? playedColor : unplayedColor;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, Math.min(3, barWidth / 2));
      ctx.fill();
    });
  }, [clip, currentTime, duration]);

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = playbackSpeed;
      await audio.play();
      setIsPlaying(true);
    }
  };

  const handleStop = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const handleDownloadMp3 = async () => {
    if (!clip) return;
    setIsExportingMp3(true);
    setExportError(null);
    try {
      await exportBlobAsMp3(clip.blob, clip.title || clip.voiceName);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "MP3 export failed.");
    } finally {
      setIsExportingMp3(false);
    }
  };

  if (!clip) {
    return (
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold">Audio Studio</h3>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Generate speech above or select a saved project to inspect the waveform, adjust playback speed, and export MP3 audio.
            </p>
          </div>
          <div className="text-xs font-mono-tabular text-[var(--text-secondary)]">00:00 / 00:00</div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-6 space-y-4">
      {objectUrl && (
        <audio
          ref={audioRef}
          src={objectUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(duration);
          }}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold truncate">{clip.title}</h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5">
            <span>{clip.voiceName}</span>
            <span aria-hidden="true">·</span>
            <span>{clip.engine === "elevenlabs" ? "ElevenLabs" : "Gemini Neural"}</span>
            <span aria-hidden="true">·</span>
            <span>{clip.language}</span>
          </div>
        </div>

        <div className="font-mono-tabular text-xs sm:text-sm text-[var(--text-primary)] shrink-0">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </div>
      </div>

      {/* Interactive Waveform */}
      <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3 py-2">
        <canvas
          ref={canvasRef}
          onClick={handleSeek}
          className="w-full h-[72px] cursor-pointer block"
          aria-label="Audio waveform scrubber"
        />
      </div>

      {/* Transport Controls & Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? "Pause audio" : "Play audio"}
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? "Pause" : "Play"}</span>
          </button>

          <button
            type="button"
            onClick={handleStop}
            aria-label="Stop audio"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Square className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Stop</span>
          </button>

          {/* Playback Speed */}
          <div className="flex items-center bg-[var(--bg-elevated)] rounded-xl p-1">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setPlaybackSpeed(spd)}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono-tabular transition-colors ${
                  playbackSpeed === spd
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onSaveProject && (
            <button
              type="button"
              disabled={isSavingProject}
              onClick={() => onSaveProject(clip)}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {isSavingProject ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{savedProjectId === clip.id ? "Saved" : "Save Project"}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isExportingMp3}
            onClick={handleDownloadMp3}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)] hover:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {isExportingMp3 ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{isExportingMp3 ? "Encoding MP3..." : "Download MP3"}</span>
          </button>
        </div>
      </div>

      {exportError && (
        <p className="text-xs text-rose-400">{exportError}</p>
      )}
    </section>
  );
};
