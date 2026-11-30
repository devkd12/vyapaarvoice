import { useState } from 'react';
import { Mic, Store, Sparkles, CheckCircle2, Globe2, ArrowRight } from 'lucide-react';
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from '@shared/i18n';
import type { LanguageCode } from '@shared/types';

interface OnboardingViewProps {
  initialMerchantName: string;
  initialLanguage: LanguageCode;
  onComplete: (options: {
    mode: 'demo' | 'empty';
    merchantName: string;
    language: LanguageCode;
  }) => Promise<void>;
}

export function OnboardingView({
  initialMerchantName,
  initialLanguage,
  onComplete,
}: OnboardingViewProps) {
  const [merchantName, setMerchantName] = useState(
    initialMerchantName || 'Sri Lakshmi General Store'
  );
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage || 'en');
  const [submitting, setSubmitting] = useState<'demo' | 'empty' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const t = TRANSLATIONS[language];

  async function handleStart(mode: 'demo' | 'empty') {
    const trimmed = merchantName.trim();
    if (trimmed.length < 2) {
      setError('Please enter a merchant or shop name (at least 2 characters).');
      return;
    }
    setError(null);
    setSubmitting(mode);
    try {
      await onComplete({ mode, merchantName: trimmed, language });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize store');
      setSubmitting(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9F6] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 sm:p-10 shadow-elevated border border-emerald-900/10">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#047857] text-white shadow-sm">
            <Mic className="h-6 w-6" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#047857]">
              VyapaarVoice
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#064E3B] tracking-tight mt-0.5">
              {t.welcomeTitle}
            </h1>
          </div>
        </div>

        <p className="mt-3 text-slate-600 text-base">{t.welcomeSubtitle}</p>
        <p className="mt-1 text-xs font-medium text-emerald-700">
          {t.tagline} • {t.noAuthNote}
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="onboarding-shop-name"
              className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-2"
            >
              <Store className="h-4 w-4 text-[#047857]" />
              {t.shopNameLabel}
            </label>
            <input
              id="onboarding-shop-name"
              type="text"
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              placeholder="e.g. Sri Lakshmi General Store"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-base text-slate-900 focus:border-[#047857] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-2">
              <Globe2 className="h-4 w-4 text-[#047857]" />
              {t.preferredLanguage}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(SUPPORTED_LANGUAGES) as LanguageCode[]).map((code) => {
                const meta = SUPPORTED_LANGUAGES[code];
                const selected = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLanguage(code)}
                    className={`flex items-start justify-between rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-[#047857] bg-emerald-50/60 ring-1 ring-[#047857]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {meta.nativeLabel}
                        </span>
                        <span className="text-xs text-slate-500">({meta.label})</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                        {meta.supportNote}
                      </p>
                    </div>
                    {selected && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857] mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => handleStart('demo')}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#047857] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#064E3B] transition disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {submitting === 'demo' ? 'Loading Demo Store...' : t.startWithDemo}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => handleStart('empty')}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-60"
          >
            {submitting === 'empty' ? 'Setting up...' : t.startFresh}
          </button>
        </div>
      </div>
    </div>
  );
}
