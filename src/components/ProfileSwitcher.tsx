import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Plus,
  Settings2,
  Download,
  Upload,
  Check,
  Sun,
  Moon,
  FileText,
} from 'lucide-react';
import {
  ACCENT_META,
  COACH_TONE_META,
  FRAMEWORK_META,
  WorkspaceProfile,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSwitcherProps {
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile;
  onSelectProfile: (id: string) => void;
  onOpenWizard: () => void;
  onOpenSettings: () => void;
  onToggleColorMode: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onImportJson: (file: File) => void;
}

export function ProfileSwitcher({
  profiles,
  activeProfile,
  onSelectProfile,
  onOpenWizard,
  onOpenSettings,
  onToggleColorMode,
  onExportJson,
  onExportMarkdown,
  onImportJson,
}: ProfileSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors max-w-[132px] sm:max-w-[240px] whitespace-nowrap shrink-0 accent-ring"
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: ACCENT_META[activeProfile.preferences.accentTheme].swatch }}
          aria-hidden="true"
        />
        <span className="truncate">{activeProfile.name}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-40 overflow-hidden"
        >
          {/* Profiles List */}
          <div className="p-2">
            <div className="px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              Workspaces ({profiles.length})
            </div>
            <div className="max-h-56 overflow-y-auto space-y-0.5">
              {profiles.map((p) => {
                const isActive = p.id === activeProfile.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectProfile(p.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      isActive
                        ? 'accent-soft-bg text-slate-900 dark:text-slate-100'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: ACCENT_META[p.preferences.accentTheme].swatch }}
                        />
                        <span className="text-sm font-medium truncate">{p.name}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 pl-4 truncate mt-0.5">
                        {COACH_TONE_META[p.preferences.coachTone].shortLabel} ·{' '}
                        {FRAMEWORK_META[p.preferences.prioritizationFramework].shortLabel} ·{' '}
                        {p.preferences.experienceLevel === 'pro' ? 'Pro' : 'Guided'}
                      </div>
                    </div>
                    {isActive && <Check className="w-4 h-4 accent-text shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 p-2 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenWizard();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium accent-text accent-soft-bg-hover transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Create My Custom Workspace</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <Settings2 className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Workspace Settings & Theme</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleColorMode();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              {activeProfile.preferences.colorMode === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>Switch to Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>Switch to Dark Mode</span>
                </>
              )}
            </button>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 p-2 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExportJson();
                  setOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onExportMarkdown();
                setOpen(false);
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              Export Active Plan (.md)
            </button>
            <PWAInstallButton />
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportJson(file);
                  setOpen(false);
                }
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
