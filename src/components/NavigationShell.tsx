import React from "react";
import type { User } from "firebase/auth";
import {
  FolderKanban,
  LayoutDashboard,
  Library,
  LogIn,
  LogOut,
  Mic,
  Settings,
  Sliders,
} from "lucide-react";
import type { NavSection } from "../types/voice";

interface NavigationShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  elevenLabsConfigured: boolean;
  onQuickNewScript: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", mobileLabel: "Home", icon: LayoutDashboard },
  { id: "studio", label: "Voice Studio", mobileLabel: "Studio", icon: Mic },
  { id: "library", label: "Voice Library", mobileLabel: "Library", icon: Library },
  { id: "design", label: "AI Voice Design", mobileLabel: "Design", icon: Sliders },
  { id: "projects", label: "Audio Projects", mobileLabel: "Projects", icon: FolderKanban },
  { id: "settings", label: "Settings", mobileLabel: "Settings", icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: "Dashboard",
  studio: "Voice Studio",
  library: "Voice Library",
  design: "AI Voice Design",
  projects: "Audio Projects",
  settings: "Settings",
};

export const NavigationShell: React.FC<NavigationShellProps> = ({
  activeSection,
  onNavigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  elevenLabsConfigured,
  onQuickNewScript,
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 lg:w-64 shrink-0 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg"
          >
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M5 10v4" />
                <path d="M9 7v10" />
                <path d="M13 4v16" />
                <path d="M17 8v8" />
                <path d="M21 10v4" />
              </svg>
            </div>
            <span className="font-display font-semibold text-base tracking-tight whitespace-nowrap">
              Eleven Voice AI
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/60"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-hairline)] space-y-3">
          <div className="text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
            <span>ElevenLabs API</span>
            <span className="font-medium text-[var(--text-primary)]">
              {elevenLabsConfigured ? "Connected" : "Setup needed"}
            </span>
          </div>

          {authLoading ? (
            <div className="h-11 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
          ) : user ? (
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="min-w-0">
                <div className="text-xs font-medium truncate text-[var(--text-primary)]">
                  {user.displayName || "Studio Creator"}
                </div>
                <div className="text-[11px] truncate text-[var(--text-secondary)]">
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Sign in for Cloud Sync</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Top Bar */}
        <header className="hidden md:flex items-center justify-between gap-8 h-16 px-8 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 backdrop-blur-md sticky top-0 z-20">
          <h1 className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
            {SECTION_TITLES[activeSection]}
          </h1>

          <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
            <span>Gemini 4 Hydrogen</span>
            <span aria-hidden="true">·</span>
            <span>{elevenLabsConfigured ? "ElevenLabs Ready" : "Gemini TTS Ready"}</span>
          </div>

          <button
            type="button"
            onClick={onQuickNewScript}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            New Voice Script
          </button>
        </header>

        {/* Mobile Top Bar (48px) */}
        <header className="md:hidden sticky top-0 z-30 h-12 px-4 flex items-center justify-between gap-4 bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M6 10v4" />
                <path d="M10 6v12" />
                <path d="M14 4v16" />
                <path d="M18 8v8" />
              </svg>
            </div>
            <span className="font-display font-semibold text-sm truncate">
              {SECTION_TITLES[activeSection]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="h-9 px-2.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] truncate max-w-[130px]"
              >
                {user.displayName?.split(" ")[0] || "Account"}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="h-9 px-3 rounded-lg bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] text-xs font-semibold whitespace-nowrap"
              >
                Sign in
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-24 md:px-8 md:py-7 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (56px + safe area) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] pb-safe"
      >
        <div className="grid grid-cols-6 items-center h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none tracking-tight">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
