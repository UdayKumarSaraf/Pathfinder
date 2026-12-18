import React, { useRef, useState } from 'react';
import {
  Cloud,
  Compass,
  Crown,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Palette,
  Plus,
  Server,
  Settings2,
  Sliders,
  Smartphone,
  Sun,
  UserCircle2,
  X,
  FolderOpen,
} from 'lucide-react';
import {
  ACCENT_META,
  ExperienceLevel,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { ModalPortal } from './ModalPortal';

export interface MobileSheetNavItem {
  id: WorkspaceView;
  group: string;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  locked?: boolean;
}

export interface MobileSheetNavGroup {
  id: string;
  label: string;
}

interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  navGroups: MobileSheetNavGroup[];
  navItems: MobileSheetNavItem[];
  activeView: WorkspaceView;
  onNavigateView: (view: WorkspaceView) => void;
  onNavigateAdminApp: () => void;
  onNavigateAdminPortal: () => void;
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile;
  onSelectProfile: (id: string) => void;
  onOpenWizard: () => void;
  onOpenSettings: () => void;
  onToggleColorMode: () => void;
  onSetExperienceLevel: (level: ExperienceLevel) => void;
  onOpenPricing: () => void;
  onOpenInstallGuide: () => void;
  onOpenStyleStudio?: () => void;
  onOpenProjectDocs?: () => void;
  projectDocsLocked?: boolean;
  showPricing: boolean;
  tierLabel: string;
  displayName: string;
  profilePhotoUrl?: string;
  isCloudUser: boolean;
  isAppOwner: boolean;
  isInstalled: boolean;
  onLogout: () => Promise<void>;
}

export function MobileBottomSheet({
  open,
  onClose,
  navGroups,
  navItems,
  activeView,
  onNavigateView,
  onNavigateAdminApp,
  onNavigateAdminPortal,
  profiles,
  activeProfile,
  onSelectProfile,
  onOpenWizard,
  onOpenSettings,
  onToggleColorMode,
  onSetExperienceLevel,
  onOpenPricing,
  onOpenInstallGuide,
  onOpenStyleStudio,
  onOpenProjectDocs,
  projectDocsLocked = false,
  showPricing,
  tierLabel,
  displayName,
  profilePhotoUrl,
  isCloudUser,
  isAppOwner,
  isInstalled,
  onLogout,
}: MobileBottomSheetProps) {
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  if (!open) return null;

  const isPro = activeProfile.preferences.experienceLevel === 'pro';
  const isDark = activeProfile.preferences.colorMode === 'dark';

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const delta = (e.touches[0]?.clientY ?? 0) - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(Math.min(delta, 240));
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 90) {
      setDragOffsetY(0);
      touchStartYRef.current = null;
      onClose();
      return;
    }
    setDragOffsetY(0);
    touchStartYRef.current = null;
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-[100] flex flex-col justify-end md:flex-row md:justify-start md:items-center md:p-3"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation and workspace menu"
      >
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          onClick={onClose}
        />

        {/* Slide-Over Drawer (Tablet/Landscape) & Bottom Sheet (Mobile Portrait) */}
        <div
          className="relative z-10 w-full max-h-[88dvh] md:max-w-sm md:h-full bg-white dark:bg-[#111827] rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-sheet-up md:animate-none pb-safe pl-safe pr-safe"
          style={
            dragOffsetY > 0
              ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
              : undefined
          }
        >
        {/* Sticky Swipe Drag Handle + Header */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="sticky top-0 z-10 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm px-4 pt-2.5 pb-3 border-b border-slate-200 dark:border-slate-800 shrink-0"
        >
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 md:hidden" />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl accent-soft-bg flex items-center justify-center shrink-0 overflow-hidden">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : isCloudUser ? (
                  <Cloud className="w-4 h-4 accent-text" />
                ) : (
                  <UserCircle2 className="w-4 h-4 accent-text" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {displayName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {activeProfile.name} · {tierLabel}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          {/* Quick Controls Row: Guided/Pro + Theme + Plans */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Experience mode"
              className="flex-1 min-w-[160px] grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                onClick={() => onSetExperienceLevel('beginner')}
                className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  !isPro
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Guided</span>
              </button>
              <button
                type="button"
                onClick={() => onSetExperienceLevel('pro')}
                className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isPro
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Pro</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleColorMode}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>

            {onOpenStyleStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStyleStudio();
                }}
                className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Palette className="w-4 h-4 accent-text" />
                <span>UI Style</span>
              </button>
            )}

            {showPricing && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPricing();
                }}
                className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{tierLabel}</span>
              </button>
            )}
          </div>

          {/* Horizontal Workspace Switcher Strip */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Workspaces ({profiles.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWizard();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold accent-text"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Workspace</span>
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {profiles.map((profile) => {
                const selected = profile.id === activeProfile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => {
                      onSelectProfile(profile.id);
                      onClose();
                    }}
                    className={`min-h-[44px] shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      selected
                        ? 'accent-soft-bg accent-border accent-text'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: ACCENT_META[profile.preferences.accentTheme].swatch,
                      }}
                    />
                    <span className="max-w-[160px] truncate">{profile.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grouped Touch Grid for All App Views */}
          <div className="space-y-4">
            {navGroups.map((group) => {
              const items = navItems.filter((i) => i.group === group.id);
              return (
                <div key={group.id} className="space-y-2">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {group.label}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((item) => {
                      const active = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onNavigateView(item.id);
                            onClose();
                          }}
                          className={`min-h-[52px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-left transition-colors active:scale-[0.98] ${
                            active
                              ? 'accent-soft-bg accent-border accent-text'
                              : 'bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className={active ? 'accent-text' : 'text-slate-400'}>
                              {item.icon}
                            </span>
                            <span className="text-xs font-semibold truncate">{item.shortLabel}</span>
                          </span>
                          {item.locked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                        </button>
                      );
                    })}
                    {group.id === 'system' && onOpenProjectDocs && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProjectDocs();
                        }}
                        className="min-h-[52px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-left active:scale-[0.98]"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <FolderOpen className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-xs font-semibold truncate">Project Docs</span>
                        </span>
                        {projectDocsLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                      </button>
                    )}
                    {isAppOwner && group.id === 'system' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateAdminApp();
                          }}
                          className="min-h-[52px] flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-left active:scale-[0.98]"
                        >
                          <Server className="w-4 h-4 shrink-0 text-indigo-500" />
                          <span className="text-xs font-semibold truncate">Admin App</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateAdminPortal();
                          }}
                          className="min-h-[52px] flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-left active:scale-[0.98]"
                        >
                          <KeyRound className="w-4 h-4 shrink-0 text-indigo-500" />
                          <span className="text-xs font-semibold truncate">Admin Portal</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Bottom Utility Actions */}
        <div className="sticky bottom-0 z-10 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm space-y-2 shrink-0">
          {!isInstalled && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenInstallGuide();
              }}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white accent-bg transition-colors active:scale-[0.98]"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Install Mobile App &amp; Phone QR Code</span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onLogout();
                onClose();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
