import React from 'react';
import {
  LayoutDashboard,
  Mic,
  ReceiptIndianRupee,
  Users,
  Package,
  BarChart3,
  Settings,
  Store,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from '@shared/i18n';
import type { LanguageCode } from '@shared/types';

export type NavTab =
  | 'dashboard'
  | 'voice'
  | 'transactions'
  | 'customers'
  | 'inventory'
  | 'reports'
  | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  merchantName: string;
  language: LanguageCode;
  children: React.ReactNode;
}

export function Layout({
  activeTab,
  onNavigate,
  merchantName,
  language,
  children,
}: LayoutProps) {
  const t = TRANSLATIONS[language] ?? TRANSLATIONS.en;
  const langMeta = SUPPORTED_LANGUAGES[language];

  const desktopNavItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'voice', label: t.nav.voice, icon: Mic },
    { id: 'transactions', label: t.nav.transactions, icon: ReceiptIndianRupee },
    { id: 'customers', label: t.nav.customers, icon: Users },
    { id: 'inventory', label: t.nav.inventory, icon: Package },
    { id: 'reports', label: t.nav.reports, icon: BarChart3 },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F7F9F6] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#047857] text-white shadow-sm">
            <Mic className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold text-[#064E3B] truncate">
              VyapaarVoice
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Voice Munim for Bharat
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-slate-100 bg-emerald-50/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#064E3B] truncate">
            <Store className="h-3.5 w-3.5 text-[#047857] shrink-0" />
            <span className="truncate">{merchantName}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>Language: {langMeta.nativeLabel}</span>
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#047857] uppercase">
              {language}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto" aria-label="Main navigation">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-[#047857] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-emerald-50/60 hover:text-[#064E3B]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onNavigate('voice')}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#064E3B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#047857] transition shadow-sm"
          >
            <Mic className="h-4 w-4" />
            <span>{t.speakToVyapaarVoice}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#047857] text-white shrink-0">
            <Mic className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#064E3B] truncate">
              {merchantName}
            </div>
            <div className="text-[11px] text-slate-500">VyapaarVoice • {langMeta.nativeLabel}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Settings"
          className={`rounded-xl p-2 ${
            activeTab === 'settings'
              ? 'bg-emerald-50 text-[#047857]'
              : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-8">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation with Prominent Center Mic */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 pb-1.5 pt-1 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-end">
          <MobileNavButton
            label={t.nav.dashboard}
            active={activeTab === 'dashboard'}
            icon={LayoutDashboard}
            onClick={() => onNavigate('dashboard')}
          />
          <MobileNavButton
            label={t.nav.transactions}
            active={activeTab === 'transactions'}
            icon={ReceiptIndianRupee}
            onClick={() => onNavigate('transactions')}
          />

          <div className="flex flex-col items-center -mt-6">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              aria-label={t.speakToVyapaarVoice}
              className={`flex h-14 w-14 items-center justify-center rounded-full shadow-lg border-4 border-white transition ${
                activeTab === 'voice'
                  ? 'bg-[#064E3B] text-white scale-105'
                  : 'bg-[#047857] text-white hover:bg-[#064E3B]'
              }`}
            >
              <Mic className="h-6 w-6" />
            </button>
            <span className="mt-0.5 text-[10px] font-semibold text-[#047857]">
              {t.nav.voice}
            </span>
          </div>

          <MobileNavButton
            label={t.nav.customers}
            active={activeTab === 'customers'}
            icon={Users}
            onClick={() => onNavigate('customers')}
          />
          <MobileNavButton
            label={t.nav.inventory}
            active={activeTab === 'inventory'}
            icon={Package}
            onClick={() => onNavigate('inventory')}
          />
        </div>
        {/* Quick secondary bar on mobile for Reports */}
        <div className="flex items-center justify-center pt-0.5">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className={`text-[10px] font-medium px-3 py-0.5 rounded-full ${
              activeTab === 'reports'
                ? 'bg-emerald-50 text-[#047857] font-semibold'
                : 'text-slate-400'
            }`}
          >
            {t.nav.reports}
          </button>
        </div>
      </nav>
    </div>
  );
}

function MobileNavButton({
  label,
  active,
  icon: Icon,
  onClick,
}: {
  label: string;
  active: boolean;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center py-1 text-[10px] font-medium transition ${
        active ? 'text-[#047857] font-semibold' : 'text-slate-500'
      }`}
    >
      <Icon className="h-5 w-5 mb-0.5" />
      <span className="truncate max-w-[64px]">{label}</span>
    </button>
  );
}
