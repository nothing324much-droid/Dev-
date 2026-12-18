import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { NavigationShell } from "./components/NavigationShell";
import { analyzeAudioBlob } from "./lib/audioExport";
import {
  deleteCloudProject,
  deleteCloudVoicePreset,
  fetchCloudProjects,
  fetchCloudVoicePresets,
  renameCloudProject,
  saveCloudProject,
  saveCloudVoicePreset,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from "./lib/firebase";
import {
  deleteLocalPreset,
  deleteLocalProject,
  getAllLocalPresets,
  getAllLocalProjects,
  getLocalAudio,
  putLocalAudio,
  putLocalPreset,
  putLocalProject,
} from "./lib/indexedDb";
import type {
  CustomVoicePreset,
  EngineType,
  GeneratedClip,
  NavSection,
  ServerStatus,
  ThemePreference,
  VoiceItem,
  VoiceProjectRecord,
} from "./types/voice";
import { DashboardView } from "./views/DashboardView";
import { ProjectsView } from "./views/ProjectsView";
import { SettingsView } from "./views/SettingsView";
import { VoiceDesignView } from "./views/VoiceDesignView";
import { VoiceLibraryView } from "./views/VoiceLibraryView";
import { VoiceStudioView } from "./views/VoiceStudioView";

const DEFAULT_SCRIPT =
  "Welcome to Eleven Voice AI. Write your script, choose an expressive neural voice, and sculpt studio-grade narration directly from your browser or phone.";

function AppContent() {
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [theme, setTheme] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem("ev_theme");
    return saved === "light" || saved === "system" ? saved : "dark";
  });
  const [defaultFormat, setDefaultFormat] = useState(() => localStorage.getItem("ev_format") || "mp3_44100_128");
  const [defaultSpeed, setDefaultSpeed] = useState(() => {
    const n = Number(localStorage.getItem("ev_speed"));
    return [0.75, 1, 1.25, 1.5, 2].includes(n) ? n : 1;
  });

  // Auth & Firebase
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Server status & voices
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [elevenLabsVoices, setElevenLabsVoices] = useState<VoiceItem[]>([]);
  const [loadingElevenLabs, setLoadingElevenLabs] = useState(false);
  const [elevenLabsError, setElevenLabsError] = useState<string | null>(null);

  // Projects & Custom Presets
  const [projects, setProjects] = useState<VoiceProjectRecord[]>([]);
  const [presets, setPresets] = useState<CustomVoicePreset[]>([]);

  // Studio Active State
  const [projectTitle, setProjectTitle] = useState("Welcome Narration");
  const [scriptText, setScriptText] = useState(DEFAULT_SCRIPT);
  const [engine, setEngine] = useState<EngineType>("gemini");
  const [selectedVoiceId, setSelectedVoiceId] = useState("Kore");
  const [language, setLanguage] = useState("en-US");
  const [customStylePrompt, setCustomStylePrompt] = useState("");
  const [currentClip, setCurrentClip] = useState<GeneratedClip | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [projectAudioClip, setProjectAudioClip] = useState<GeneratedClip | null>(null);

  // Theme application
  useEffect(() => {
    localStorage.setItem("ev_theme", theme);
    const apply = () => {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const shouldBeDark = theme === "dark" || (theme === "system" && prefersDark);
      document.documentElement.classList.toggle("dark", shouldBeDark);
    };
    apply();
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("ev_format", defaultFormat);
  }, [defaultFormat]);

  useEffect(() => {
    localStorage.setItem("ev_speed", String(defaultSpeed));
  }, [defaultSpeed]);

  // Load server status & ElevenLabs voices
  const loadServerStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = (await res.json()) as ServerStatus;
      setStatus(data);
      if (data.elevenLabsConfigured) {
        setLoadingElevenLabs(true);
        setElevenLabsError(null);
        try {
          const vRes = await fetch("/api/elevenlabs/voices");
          const vData = await vRes.json();
          if (!vRes.ok) throw new Error(vData.error || "Failed to load ElevenLabs voices.");
          const normalized: VoiceItem[] = (vData.voices ?? []).map(
            (v: {
              voice_id: string;
              name: string;
              category: string;
              description?: string | null;
              preview_url?: string | null;
              labels?: Record<string, string>;
            }) => ({
              id: v.voice_id,
              name: v.name,
              engine: "elevenlabs",
              category: v.category || "ElevenLabs",
              description: v.description || v.labels?.description || "",
              language: v.labels?.language || "Multilingual",
              accent: v.labels?.accent || "Studio",
              gender: v.labels?.gender || "Voice",
              style: v.labels?.use_case || v.category || "Narration",
              previewUrl: v.preview_url ?? null,
              labels: v.labels ?? {},
            }),
          );
          setElevenLabsVoices(normalized);
        } catch (err) {
          setElevenLabsError(err instanceof Error ? err.message : "Failed to load ElevenLabs voices.");
        } finally {
          setLoadingElevenLabs(false);
        }
      }
    } catch {
      // ignore transient boot errors
    }
  }, []);

  useEffect(() => {
    void loadServerStatus();
  }, [loadServerStatus]);

  // Combined voices catalog (ElevenLabs + Gemini Neural)
  const allVoices = useMemo<VoiceItem[]>(() => {
    const geminiList: VoiceItem[] = (status?.geminiVoices ?? []).map((gv) => ({
      id: gv.id,
      name: gv.name,
      engine: "gemini",
      category: gv.category,
      description: gv.style,
      language: "Multilingual",
      accent: gv.accent,
      gender: gv.gender,
      style: gv.style,
      previewUrl: null,
    }));
    return [...elevenLabsVoices, ...geminiList];
  }, [elevenLabsVoices, status?.geminiVoices]);

  // Auth subscription & project hydration (IndexedDB + Firestore)
  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    async function loadData() {
      const [localProjects, localPresets] = await Promise.all([
        getAllLocalProjects(),
        getAllLocalPresets(),
      ]);
      if (active) {
        setProjects(localProjects);
        setPresets(localPresets);
      }

      if (user) {
        try {
          const [cloudProjects, cloudPresets] = await Promise.all([
            fetchCloudProjects(user.uid),
            fetchCloudVoicePresets(user.uid),
          ]);
          if (!active) return;

          // Merge cloud and local projects (cloud wins on metadata; preserve local-only projects)
          const mergedMap = new Map<string, VoiceProjectRecord>();
          localProjects.forEach((p) => mergedMap.set(p.id, p));
          cloudProjects.forEach((p) => mergedMap.set(p.id, p));
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          );
          setProjects(merged);
          await Promise.all(cloudProjects.map((p) => putLocalProject(p)));

          const presetMap = new Map<string, CustomVoicePreset>();
          localPresets.forEach((pr) => presetMap.set(pr.id, pr));
          cloudPresets.forEach((pr) => presetMap.set(pr.id, pr));
          setPresets(
            Array.from(presetMap.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
            ),
          );
        } catch (err) {
          console.error("Cloud sync error:", err);
        }
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, [user]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error("Google sign-in cancelled or failed:", err);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handleSaveClipAsProject = async (clip: GeneratedClip) => {
    setIsSavingProject(true);
    try {
      const now = new Date().toISOString();
      const record: VoiceProjectRecord = {
        id: clip.id,
        title: clip.title.trim() || "Untitled Voiceover",
        text: clip.text,
        engine: clip.engine,
        voiceId: clip.voiceId,
        voiceName: clip.voiceName,
        language: clip.language,
        modelId: clip.modelId,
        format: clip.format,
        durationSec: clip.durationSec,
        createdAt: clip.createdAt,
        updatedAt: now,
        syncedToCloud: Boolean(user),
      };

      await putLocalProject(record);
      await putLocalAudio({
        id: record.id,
        blob: clip.blob,
        mimeType: clip.mimeType,
        durationSec: clip.durationSec,
        peaks: clip.peaks,
        updatedAt: now,
      });

      if (user) {
        await saveCloudProject(user.uid, record);
      }

      setProjects((prev) => [record, ...prev.filter((p) => p.id !== record.id)]);
      setSavedProjectId(record.id);
    } finally {
      setIsSavingProject(false);
    }
  };

  const handleCreateBlankProject = async (title: string) => {
    const now = new Date().toISOString();
    const record: VoiceProjectRecord = {
      id: `proj_${Date.now()}`,
      title,
      text: scriptText.trim() || "Draft voiceover script.",
      engine,
      voiceId: selectedVoiceId,
      voiceName: allVoices.find((v) => v.id === selectedVoiceId)?.name || selectedVoiceId,
      language,
      modelId: engine === "elevenlabs" ? "eleven_multilingual_v2" : "gemini-3.8-flash-lite-tts",
      format: defaultFormat,
      durationSec: 0,
      createdAt: now,
      updatedAt: now,
      syncedToCloud: Boolean(user),
    };
    await putLocalProject(record);
    if (user) {
      await saveCloudProject(user.uid, record);
    }
    setProjects((prev) => [record, ...prev]);
  };

  const handleRenameProject = async (id: string, title: string) => {
    const existing = projects.find((p) => p.id === id);
    if (!existing) return;
    const updated = { ...existing, title, updatedAt: new Date().toISOString() };
    await putLocalProject(updated);
    if (user && existing.syncedToCloud) {
      await renameCloudProject(id, title);
    }
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleDeleteProject = async (id: string) => {
    const existing = projects.find((p) => p.id === id);
    await deleteLocalProject(id);
    if (user && existing?.syncedToCloud) {
      await deleteCloudProject(id);
    }
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (projectAudioClip?.id === id) setProjectAudioClip(null);
    if (currentClip?.id === id) setCurrentClip(null);
  };

  const handlePlaySavedProject = async (project: VoiceProjectRecord) => {
    const localAudio = await getLocalAudio(project.id);
    if (localAudio) {
      const peaks =
        localAudio.peaks.length > 0
          ? localAudio.peaks
          : (await analyzeAudioBlob(localAudio.blob)).peaks;
      const clip: GeneratedClip = {
        id: project.id,
        title: project.title,
        blob: localAudio.blob,
        mimeType: localAudio.mimeType,
        durationSec: localAudio.durationSec || project.durationSec,
        peaks,
        engine: project.engine,
        voiceId: project.voiceId,
        voiceName: project.voiceName,
        language: project.language,
        modelId: project.modelId,
        format: project.format,
        text: project.text,
        createdAt: project.createdAt,
      };
      setProjectAudioClip(clip);
      setActiveSection("projects");
      return;
    }

    // If audio is only on another device (cloud metadata without local blob), open in Studio ready to re-synthesize
    handleOpenProjectInStudio(project);
  };

  const handleOpenProjectInStudio = async (project: VoiceProjectRecord) => {
    setProjectTitle(project.title);
    setScriptText(project.text);
    setEngine(project.engine);
    setSelectedVoiceId(project.voiceId);
    setLanguage(project.language);
    setSavedProjectId(project.id);

    const localAudio = await getLocalAudio(project.id);
    if (localAudio) {
      setCurrentClip({
        id: project.id,
        title: project.title,
        blob: localAudio.blob,
        mimeType: localAudio.mimeType,
        durationSec: localAudio.durationSec,
        peaks: localAudio.peaks,
        engine: project.engine,
        voiceId: project.voiceId,
        voiceName: project.voiceName,
        language: project.language,
        modelId: project.modelId,
        format: project.format,
        text: project.text,
        createdAt: project.createdAt,
      });
    } else {
      setCurrentClip(null);
    }
    setActiveSection("studio");
  };

  const handleSavePreset = async (preset: CustomVoicePreset) => {
    await putLocalPreset(preset);
    if (user) {
      await saveCloudVoicePreset(user.uid, preset);
    }
    setPresets((prev) => [preset, ...prev]);
  };

  const handleDeletePreset = async (id: string) => {
    await deleteLocalPreset(id);
    if (user) {
      await deleteCloudVoicePreset(id);
    }
    setPresets((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <NavigationShell
      activeSection={activeSection}
      onNavigate={setActiveSection}
      user={user}
      authLoading={authLoading}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
      elevenLabsConfigured={Boolean(status?.elevenLabsConfigured)}
      onQuickNewScript={() => {
        setProjectTitle("New Voice Script");
        setScriptText("");
        setCurrentClip(null);
        setSavedProjectId(null);
        setActiveSection("studio");
      }}
    >
      {activeSection === "dashboard" && (
        <DashboardView
          status={status}
          projects={projects}
          onNavigate={setActiveSection}
          onStartTemplate={(title, script) => {
            setProjectTitle(title);
            setScriptText(script);
            setCurrentClip(null);
            setSavedProjectId(null);
            setActiveSection("studio");
          }}
          onOpenProject={handleOpenProjectInStudio}
          onPlayProject={handlePlaySavedProject}
        />
      )}

      {activeSection === "studio" && (
        <VoiceStudioView
          status={status}
          voices={allVoices}
          projectTitle={projectTitle}
          onChangeTitle={setProjectTitle}
          scriptText={scriptText}
          onChangeText={setScriptText}
          engine={engine}
          onChangeEngine={(nextEngine) => {
            setEngine(nextEngine);
            const firstMatch = allVoices.find((v) => v.engine === nextEngine);
            if (firstMatch) setSelectedVoiceId(firstMatch.id);
          }}
          selectedVoiceId={selectedVoiceId}
          onSelectVoiceId={setSelectedVoiceId}
          language={language}
          onChangeLanguage={setLanguage}
          customStylePrompt={customStylePrompt}
          onChangeCustomStylePrompt={setCustomStylePrompt}
          defaultFormat={defaultFormat}
          defaultSpeed={defaultSpeed}
          currentClip={currentClip}
          onClipGenerated={(clip) => {
            setCurrentClip(clip);
            setSavedProjectId(null);
          }}
          onSaveProject={handleSaveClipAsProject}
          isSavingProject={isSavingProject}
          savedProjectId={savedProjectId}
          onOpenLibrary={() => setActiveSection("library")}
          onOpenSettings={() => setActiveSection("settings")}
        />
      )}

      {activeSection === "library" && (
        <VoiceLibraryView
          voices={allVoices}
          loadingElevenLabs={loadingElevenLabs}
          elevenLabsConfigured={Boolean(status?.elevenLabsConfigured)}
          elevenLabsError={elevenLabsError}
          selectedVoiceId={selectedVoiceId}
          selectedEngine={engine}
          onSelectVoice={(voice) => {
            setEngine(voice.engine);
            setSelectedVoiceId(voice.id);
            setActiveSection("studio");
          }}
          onRefreshElevenLabs={() => void loadServerStatus()}
          onOpenSettings={() => setActiveSection("settings")}
        />
      )}

      {activeSection === "design" && (
        <VoiceDesignView
          status={status}
          presets={presets}
          onSavePreset={handleSavePreset}
          onDeletePreset={handleDeletePreset}
          onApplyDesignedVoice={(nextEngine, voiceId, voiceName, stylePrompt) => {
            setEngine(nextEngine);
            setSelectedVoiceId(voiceId);
            if (stylePrompt) setCustomStylePrompt(stylePrompt);
            setProjectTitle(`${voiceName} Narration`);
            setActiveSection("studio");
          }}
          onRefreshElevenLabsVoices={() => void loadServerStatus()}
        />
      )}

      {activeSection === "projects" && (
        <ProjectsView
          projects={projects}
          activeClip={projectAudioClip}
          defaultSpeed={defaultSpeed}
          isSignedIn={Boolean(user)}
          onCreateBlankProject={handleCreateBlankProject}
          onRenameProject={handleRenameProject}
          onDeleteProject={handleDeleteProject}
          onPlayProject={handlePlaySavedProject}
          onOpenInStudio={handleOpenProjectInStudio}
        />
      )}

      {activeSection === "settings" && (
        <SettingsView
          theme={theme}
          onChangeTheme={setTheme}
          defaultFormat={defaultFormat}
          onChangeDefaultFormat={setDefaultFormat}
          defaultSpeed={defaultSpeed}
          onChangeDefaultSpeed={setDefaultSpeed}
          status={status}
          user={user}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onRefreshStatus={() => void loadServerStatus()}
        />
      )}
    </NavigationShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
