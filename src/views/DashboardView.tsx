import React from "react";
import { ArrowRight, FileAudio, Mic, Play, Sliders, Wand2 } from "lucide-react";
import { formatDuration } from "../lib/audioExport";
import type { NavSection, ServerStatus, VoiceProjectRecord } from "../types/voice";

interface DashboardViewProps {
  status: ServerStatus | null;
  projects: VoiceProjectRecord[];
  onNavigate: (section: NavSection) => void;
  onStartTemplate: (title: string, script: string, category: string) => void;
  onOpenProject: (project: VoiceProjectRecord) => void;
  onPlayProject: (project: VoiceProjectRecord) => void;
}

const STARTER_TEMPLATES = [
  {
    title: "YouTube Documentary Intro",
    category: "YouTube",
    duration: "~25s",
    script:
      "Most people think sound is just background decoration. Yet the moment a human voice speaks with warmth and conviction, an ordinary visual transforms into an unforgettable story.",
  },
  {
    title: "Podcast Two-Host Opening",
    category: "Podcast",
    duration: "~30s",
    script:
      "Alex: Welcome back to Creative Signal! Today we are breaking down how independent creators produce studio-grade narration from a phone.\nSam: That's right, |yeah| and the quality leap over the past year has been incredible.",
  },
  {
    title: "Product Launch Spot",
    category: "Advertisement",
    duration: "~15s",
    script:
      "Introducing a quieter, sharper way to focus. Crafted from aerospace aluminum and tuned for all-day clarity—meet your new creative companion.",
  },
  {
    title: "Educational Micro-Lesson",
    category: "Educational",
    duration: "~20s",
    script:
      "Why do echoes linger inside a concert hall? Every surface reflects sound waves at slightly different times, blending direct speech with thousands of microscopic reflections.",
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  status,
  projects,
  onNavigate,
  onStartTemplate,
  onOpenProject,
  onPlayProject,
}) => {
  const totalSeconds = projects.reduce((sum, item) => sum + (item.durationSec || 0), 0);

  return (
    <div className="space-y-8">
      {/* Primary Studio Hero */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
            Turn scripts into lifelike studio voiceovers in seconds.
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Write with Gemini 4 Hydrogen, generate expressive narration across ElevenLabs or Gemini Neural Voices, refine pacing in the waveform studio, and export crisp MP3 audio anywhere.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            <span>Open Voice Studio</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("design")}
            className="min-h-[48px] px-5 py-3 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Sliders className="w-4 h-4" />
            <span>Design a Voice</span>
          </button>
        </div>
      </section>

      {/* Real Workspace Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5">
          <div className="text-xs text-[var(--text-secondary)]">Saved Projects</div>
          <div className="font-mono-tabular text-2xl font-bold mt-1">{projects.length}</div>
        </div>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5">
          <div className="text-xs text-[var(--text-secondary)]">Total Audio Generated</div>
          <div className="font-mono-tabular text-2xl font-bold mt-1">{formatDuration(totalSeconds)}</div>
        </div>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5">
          <div className="text-xs text-[var(--text-secondary)]">ElevenLabs API</div>
          <div className="text-base font-semibold mt-2">
            {status?.elevenLabsConfigured ? "Ready" : "Key Not Set"}
          </div>
        </div>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5">
          <div className="text-xs text-[var(--text-secondary)]">Gemini Engine</div>
          <div className="text-base font-semibold mt-2">
            {status?.geminiConfigured ? "Ready" : "Key Not Set"}
          </div>
        </div>
      </section>

      {/* Quick Start Script Templates */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-lg font-semibold">Starter Scripts</h3>
          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 whitespace-nowrap"
          >
            <span>Open AI Script Writer</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => onStartTemplate(tpl.title, tpl.script, tpl.category)}
              className="text-left rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/50 p-5 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[var(--text-primary)]">{tpl.title}</span>
                  <Wand2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span>{tpl.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{tpl.duration}</span>
                </div>
              </div>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                {tpl.script}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Audio Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-lg font-semibold">Recent Audio Projects</h3>
          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("projects")}
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap"
            >
              View all ({projects.length})
            </button>
          )}
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-8 text-center space-y-3">
            <FileAudio className="w-8 h-8 text-[var(--text-secondary)] mx-auto" />
            <div className="text-sm font-medium">No saved audio projects yet</div>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              Generate your first voiceover in Voice Studio and save it to build your project library.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("studio")}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              Create First Project
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
            {projects.slice(0, 5).map((project) => (
              <div
                key={project.id}
                className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)]/30 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(project)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="text-sm font-semibold truncate">{project.title}</div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5">
                    <span>{project.voiceName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.language}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatDuration(project.durationSec)}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onPlayProject(project)}
                  aria-label={`Play ${project.title}`}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)] hover:text-white flex items-center justify-center transition-colors shrink-0"
                >
                  <Play className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
