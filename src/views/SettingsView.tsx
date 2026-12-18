import React, { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { Cloud, KeyRound, LogIn, LogOut, Monitor, Moon, ShieldCheck, Sun } from "lucide-react";
import type { ElevenLabsSubscription, ServerStatus, ThemePreference } from "../types/voice";

interface SettingsViewProps {
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  defaultFormat: string;
  onChangeDefaultFormat: (fmt: string) => void;
  defaultSpeed: number;
  onChangeDefaultSpeed: (speed: number) => void;
  status: ServerStatus | null;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshStatus: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  theme,
  onChangeTheme,
  defaultFormat,
  onChangeDefaultFormat,
  defaultSpeed,
  onChangeDefaultSpeed,
  status,
  user,
  onSignIn,
  onSignOut,
  onRefreshStatus,
}) => {
  const [subscription, setSubscription] = useState<ElevenLabsSubscription | null>(null);
  const [subError, setSubError] = useState<string | null>(null);

  useEffect(() => {
    if (!status?.elevenLabsConfigured) {
      setSubscription(null);
      return;
    }
    let active = true;
    fetch("/api/elevenlabs/subscription")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load ElevenLabs subscription.");
        return data.subscription as ElevenLabsSubscription;
      })
      .then((sub) => {
        if (active) {
          setSubscription(sub);
          setSubError(null);
        }
      })
      .catch((err) => {
        if (active) setSubError(err instanceof Error ? err.message : "Failed to load quota.");
      });
    return () => {
      active = false;
    };
  }, [status?.elevenLabsConfigured]);

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Appearance */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold">Appearance</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Choose Dark Studio (#10121A), Light, or match your device system setting.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "dark", label: "Dark", icon: Moon },
              { id: "light", label: "Light", icon: Sun },
              { id: "system", label: "System", icon: Monitor },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTheme(item.id)}
                className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  active
                    ? "bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]"
                    : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Audio Studio Defaults */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold">Audio Studio Defaults</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Default MP3 Export Quality</span>
            <select
              value={defaultFormat}
              onChange={(e) => onChangeDefaultFormat(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {(status?.elevenLabsFormats ?? []).map((fmt) => (
                <option key={fmt.id} value={fmt.id}>{fmt.label}</option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Default Playback Speed</span>
            <select
              value={defaultSpeed}
              onChange={(e) => onChangeDefaultSpeed(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                <option key={spd} value={spd}>{spd}x</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Provider Configuration Status */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-primary)]" />
            <h2 className="font-display text-base font-semibold">Voice & AI Engines</h2>
          </div>
          <button
            type="button"
            onClick={onRefreshStatus}
            className="min-h-[38px] px-3 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-xs font-medium"
          >
            Refresh Status
          </button>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Gemini 4 Hydrogen &amp; Gemini 3.8 TTS</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Script assistant and neural speech synthesis (server-side)
              </div>
            </div>
            <span className={`text-xs font-semibold ${status?.geminiConfigured ? "text-emerald-400" : "text-amber-400"}`}>
              {status?.geminiConfigured ? "Connected" : "Secret Missing"}
            </span>
          </div>

          <div className="py-3 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">ElevenLabs Voice API</div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Official Text-to-Speech, Voice Library &amp; AI Voice Design
                </div>
              </div>
              <span className={`text-xs font-semibold ${status?.elevenLabsConfigured ? "text-emerald-400" : "text-amber-400"}`}>
                {status?.elevenLabsConfigured ? "Connected" : "Not Configured"}
              </span>
            </div>

            {!status?.elevenLabsConfigured && (
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                To enable ElevenLabs voices and Voice Design, add your <code className="font-mono-tabular text-[var(--text-primary)]">ELEVENLABS_API_KEY</code> secret in the platform <strong>Settings &gt; Secrets</strong> panel and restart the server. Keys are kept strictly on the backend and never sent to the browser.
              </div>
            )}

            {subscription && (
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>Plan: <strong className="text-[var(--text-primary)] capitalize">{subscription.tier}</strong></span>
                <span className="font-mono-tabular text-[var(--text-secondary)]">
                  {subscription.character_count.toLocaleString()} / {subscription.character_limit.toLocaleString()} characters used
                </span>
              </div>
            )}

            {subError && <p className="text-xs text-rose-400">{subError}</p>}
          </div>
        </div>
      </section>

      {/* Firebase Cloud Sync */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-[var(--accent-primary)]" />
          <h2 className="font-display text-base font-semibold">Project Sync &amp; Storage</h2>
        </div>

        {user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-sm font-medium">{user.displayName || "Signed in"}</div>
              <div className="text-xs text-[var(--text-secondary)]">{user.email} · Synced with Firebase Firestore</div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-xs font-semibold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Projects are currently saved in your browser&apos;s IndexedDB. Sign in with Google to sync project history and voice presets to Firebase Firestore.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}
      </section>

      {/* Voice Cloning Permission & Governance */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" />
          <h2 className="font-display text-base font-semibold">Voice Ethics &amp; Consent Policy</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Eleven Voice AI protects voice rights and creative attribution. Any future voice cloning capability requires explicit verified consent from the voice owner prior to synthesis, and all generated audio retains clear engine provenance.
        </p>
      </section>
    </div>
  );
};
