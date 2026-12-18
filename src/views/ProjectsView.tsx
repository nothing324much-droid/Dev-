import React, { useMemo, useState } from "react";
import {
  Check,
  Cloud,
  Edit3,
  FolderPlus,
  HardDrive,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { WaveformPlayer } from "../components/WaveformPlayer";
import { formatDuration } from "../lib/audioExport";
import type { EngineType, GeneratedClip, VoiceProjectRecord } from "../types/voice";

interface ProjectsViewProps {
  projects: VoiceProjectRecord[];
  activeClip: GeneratedClip | null;
  defaultSpeed: number;
  isSignedIn: boolean;
  onCreateBlankProject: (title: string) => Promise<void>;
  onRenameProject: (id: string, title: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onPlayProject: (project: VoiceProjectRecord) => Promise<void>;
  onOpenInStudio: (project: VoiceProjectRecord) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeClip,
  defaultSpeed,
  isSignedIn,
  onCreateBlankProject,
  onRenameProject,
  onDeleteProject,
  onPlayProject,
  onOpenInStudio,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [engineFilter, setEngineFilter] = useState<"all" | EngineType>("all");
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (engineFilter !== "all" && p.engine !== engineFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.text.toLowerCase().includes(q) ||
        p.voiceName.toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery, engineFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const title = newProjectTitle.trim() || `Voice Project ${projects.length + 1}`;
    setCreating(true);
    try {
      await onCreateBlankProject(title);
      setNewProjectTitle("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not create project.");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveRename = async (id: string) => {
    setActionError(null);
    if (!editingTitle.trim()) return;
    try {
      await onRenameProject(id, editingTitle.trim());
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Rename failed.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Create & Search Bar */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">Audio Projects</h2>
            <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5">
              {isSignedIn ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>Synced to Firebase Firestore + Local Audio Cache</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>Stored locally in IndexedDB (Sign in for cloud sync)</span>
                </>
              )}
            </p>
          </div>

          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <input
              type="text"
              value={newProjectTitle}
              onChange={(e) => setNewProjectTitle(e.target.value)}
              placeholder="New project name..."
              maxLength={120}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)] w-44 sm:w-56"
            />
            <button
              type="submit"
              disabled={creating}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Create</span>
            </button>
          </form>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved projects by title, script, or voice..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center gap-2">
            {(["all", "gemini", "elevenlabs"] as const).map((eng) => (
              <button
                key={eng}
                type="button"
                onClick={() => setEngineFilter(eng)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  engineFilter === eng
                    ? "bg-[var(--accent-primary)] text-white"
                    : "bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                {eng === "all" ? "All" : eng === "gemini" ? "Gemini" : "ElevenLabs"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-300">
          {actionError}
        </div>
      )}

      {/* Active Audio Studio Player for Selected Project */}
      {activeClip && (
        <WaveformPlayer clip={activeClip} defaultSpeed={defaultSpeed} />
      )}

      {/* Project List */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-8 text-center space-y-2">
          <div className="text-sm font-medium">
            {projects.length === 0 ? "No projects yet" : "No matching projects"}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {projects.length === 0
              ? "Create a project above or generate speech in Voice Studio and click Save Project."
              : "Try another search keyword."}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {filteredProjects.map((project) => {
            const isEditing = editingId === project.id;
            const isConfirmingDelete = confirmDeleteId === project.id;

            return (
              <div
                key={project.id}
                className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        maxLength={120}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--accent-primary)] text-sm font-semibold focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(project.id)}
                        aria-label="Confirm rename"
                        className="min-h-[40px] min-w-[40px] rounded-lg bg-[var(--accent-primary)] text-white flex items-center justify-center"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="min-h-[40px] min-w-[40px] rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="text-base font-semibold truncate">{project.title}</div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span>{project.voiceName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.engine === "elevenlabs" ? "ElevenLabs" : "Gemini"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.language}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatDuration(project.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(project.updatedAt).toLocaleDateString()}</span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {project.text}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {project.durationSec > 0 && (
                    <button
                      type="button"
                      onClick={() => onPlayProject(project)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Play</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenInStudio(project)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    Open in Studio
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(project.id);
                      setEditingTitle(project.title);
                    }}
                    aria-label={`Rename ${project.title}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] flex items-center justify-center transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteProject(project.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] px-3 rounded-xl bg-[var(--bg-elevated)] text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(project.id)}
                      aria-label={`Delete ${project.title}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--border-hairline)] hover:border-rose-500/40 hover:text-rose-400 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
