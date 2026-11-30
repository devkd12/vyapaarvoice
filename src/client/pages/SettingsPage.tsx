import React, { useState } from 'react';
import {
  Store,
  Globe2,
  Volume2,
  RotateCcw,
  Download,
  Mic,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@shared/i18n';
import type { BusinessSettings, LanguageCode } from '@shared/types';
import { api } from '../lib/api';
import { getSpeechSupportInfo } from '../lib/speech';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsPageProps {
  settings: BusinessSettings;
  onSettingsUpdated: (s: BusinessSettings) => void;
  onDataReset: () => void;
}

export function SettingsPage({
  settings,
  onSettingsUpdated,
  onDataReset,
}: SettingsPageProps) {
  const [merchantName, setMerchantName] = useState(settings.merchantName);
  const [language, setLanguage] = useState<LanguageCode>(settings.language);
  const [voiceEnabled, setVoiceEnabled] = useState(settings.voiceEnabled);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmResetMode, setConfirmResetMode] = useState<'demo' | 'empty' | null>(
    null
  );
  const [resetting, setResetting] = useState(false);

  const speechInfo = getSpeechSupportInfo();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await api.updateSettings({
        merchantName,
        language,
        voiceEnabled,
      });
      onSettingsUpdated(res.settings);
      setSavedMsg('Settings saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetConfirm() {
    if (!confirmResetMode) return;
    setResetting(true);
    setError(null);
    try {
      await api.resetDemo({
        mode: confirmResetMode,
        merchantName:
          confirmResetMode === 'demo' ? 'Sri Lakshmi General Store' : merchantName,
        language,
      });
      setConfirmResetMode(null);
      onDataReset();
      setSavedMsg(
        confirmResetMode === 'demo'
          ? 'Demo store data restored.'
          : 'Business cleared to empty state.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetting(false);
    }
  }

  async function handleExportJson() {
    try {
      const payload = await api.exportAll();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vyapaarvoice-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#064E3B]">
          Settings & Diagnostics
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Manage business profile, language preferences, voice output & data backups
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#064E3B] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#047857]" />
          {savedMsg}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white p-6 shadow-card border border-slate-100 space-y-5"
      >
        <div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-1.5">
            <Store className="h-4 w-4 text-[#047857]" />
            Business / Shop Name
          </label>
          <input
            type="text"
            required
            value={merchantName}
            onChange={(e) => setMerchantName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#047857] focus:outline-none"
          />
        </div>

        <div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-2">
            <Globe2 className="h-4 w-4 text-[#047857]" />
            Preferred Language
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(Object.keys(SUPPORTED_LANGUAGES) as LanguageCode[]).map((code) => {
              const meta = SUPPORTED_LANGUAGES[code];
              const active = language === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-[#047857] bg-emerald-50/70 ring-1 ring-[#047857]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">
                      {meta.nativeLabel} ({meta.label})
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        meta.voiceSupportLevel === 'full'
                          ? 'bg-emerald-100 text-[#047857]'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {meta.voiceSupportLevel === 'full' ? 'Full Voice' : 'Partial Voice'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{meta.supportNote}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4 border border-slate-200/80">
          <div className="flex items-center gap-3">
            <Volume2 className="h-5 w-5 text-[#047857]" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Spoken Voice Responses (TTS)
              </div>
              <div className="text-xs text-slate-500">
                Read confirmations and query answers aloud using browser Speech Synthesis
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={voiceEnabled}
            onChange={(e) => setVoiceEnabled(e.target.checked)}
            aria-label="Enable spoken voice responses"
            className="h-5 w-5 accent-[#047857] cursor-pointer"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#047857] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#064E3B] transition disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Data Management */}
      <section className="rounded-2xl bg-white p-6 shadow-card border border-slate-100 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Data Backup & Demo Reset
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#047857]" />
            Export Full JSON Backup
          </button>
          <button
            type="button"
            onClick={() => setConfirmResetMode('demo')}
            className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RotateCcw className="h-4 w-4" />
            Reset to Demo Data
          </button>
          <button
            type="button"
            onClick={() => setConfirmResetMode('empty')}
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100"
          >
            Clear All Data (Start Empty)
          </button>
        </div>
      </section>

      {/* Microphone & Browser Diagnostics */}
      <section className="rounded-2xl bg-white p-6 shadow-card border border-slate-100 space-y-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Mic className="h-4.5 w-4.5 text-[#047857]" />
          Microphone & Browser Speech Support
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <DiagBadge
            label="Speech Recognition"
            ok={speechInfo.recognitionSupported}
            okText="Supported"
            failText="Unavailable (Use Text Fallback)"
          />
          <DiagBadge
            label="Speech Synthesis (TTS)"
            ok={speechInfo.synthesisSupported}
            okText="Supported"
            failText="Unavailable"
          />
          <DiagBadge
            label="Secure Context"
            ok={speechInfo.isSecureContext}
            okText="HTTPS / Localhost OK"
            failText="Requires HTTPS or localhost"
          />
        </div>
        <p className="text-xs text-slate-500">{speechInfo.browserNote}</p>
      </section>

      {/* About */}
      <section className="rounded-2xl bg-white p-6 shadow-card border border-slate-100 space-y-2">
        <h2 className="text-base font-bold text-[#064E3B] flex items-center gap-2">
          <ShieldCheck className="h-4.5 w-4.5 text-[#047857]" />
          About VyapaarVoice
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          VyapaarVoice is a voice-first accounting prototype built for small Indian merchants using deterministic local rule-based NLP, SQLite (paise-precision integer storage), Web Speech API, and React.
        </p>
        <p className="text-xs text-slate-500">
          Prototype Notice: Designed as a single-merchant hackathon prototype without login. Production deployment would require user authentication, role-based access control, encrypted transport (HTTPS), and regulatory compliance checks.
        </p>
      </section>

      <ConfirmDialog
        open={Boolean(confirmResetMode)}
        variant="danger"
        title={
          confirmResetMode === 'demo'
            ? 'Reset to Demo Business Data?'
            : 'Clear All Business Data?'
        }
        description={
          confirmResetMode === 'demo'
            ? 'This will replace current transactions, customers, and products with the Sri Lakshmi General Store 7-day demo dataset.'
            : 'This will permanently erase all transactions, customers, and products so you can start with a clean slate.'
        }
        confirmLabel={confirmResetMode === 'demo' ? 'Reset Demo Data' : 'Clear Everything'}
        loading={resetting}
        onConfirm={() => void handleResetConfirm()}
        onCancel={() => setConfirmResetMode(null)}
      />
    </div>
  );
}

function DiagBadge({
  label,
  ok,
  okText,
  failText,
}: {
  label: string;
  ok: boolean;
  okText: string;
  failText: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="text-slate-500">{label}</div>
      <div
        className={`mt-1 font-semibold ${
          ok ? 'text-[#047857]' : 'text-amber-700'
        }`}
      >
        {ok ? okText : failText}
      </div>
    </div>
  );
}
