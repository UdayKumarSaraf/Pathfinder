import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import {
  LayoutDashboard,
  Brain,
  LayoutGrid,
  Network,
  CalendarRange,
  CheckSquare,
  GraduationCap,
  FolderGit2,
  Globe,
  FileSearch,
  Radio,
  Sparkles,
  Wind,
  Plus,
  Menu,
  X,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowRight,
  Compass,
  Sliders,
  LogIn,
  LogOut,
  UserCircle2,
  Loader2,
  Cloud,
  ShieldCheck,
  Crown,
  KeyRound,
  Lock,
  Mail,
} from 'lucide-react';
import {
  AppState,
  COACH_TONE_META,
  ExperienceLevel,
  FRAMEWORK_META,
  UserProjectItem,
  VIEW_META,
  WorkspaceProfile,
  WorkspaceView,
} from './types';
import { FeatureKey } from './types/platform';
import {
  CLEAN_STARTER_PROFILE_ID,
  exportStateAsJson,
  loadAppState,
  parseImportedState,
  saveAppState,
} from './store/storage';
import { exportWorkspaceAsMarkdown } from './utils/workspaceHelpers';
import { ProfileSwitcher } from './components/ProfileSwitcher';
import { OnboardingWizard } from './components/OnboardingWizard';
import { WorkspaceSettingsModal } from './components/WorkspaceSettingsModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AuthPage, AuthPageMode } from './components/AuthPage';
import { PlansPricingModal } from './components/PlansPricingModal';
import { FeatureGateBanner } from './components/FeatureGateBanner';
import { SupportAgentWidget } from './components/SupportAgentWidget';
import { useAuth } from './context/AuthContext';
import { usePlatformConfig } from './context/PlatformConfigContext';
import {
  deleteWorkspaceFromCloud,
  fetchUserWorkspaces,
  saveWorkspaceToCloud,
} from './services/firestoreSync';
import { sendTelemetryEvent } from './services/adminClient';

// Lazy-loaded dedicated feature pages for optimal initial load & clean separation
const OverviewDashboardView = React.lazy(() =>
  import('./components/OverviewDashboardView').then((m) => ({ default: m.OverviewDashboardView }))
);
const BrainDumpView = React.lazy(() =>
  import('./components/BrainDumpView').then((m) => ({ default: m.BrainDumpView }))
);
const PriorityMatrixView = React.lazy(() =>
  import('./components/PriorityMatrixView').then((m) => ({ default: m.PriorityMatrixView }))
);
const MindMapView = React.lazy(() =>
  import('./components/MindMapView').then((m) => ({ default: m.MindMapView }))
);
const RoadmapView = React.lazy(() =>
  import('./components/RoadmapView').then((m) => ({ default: m.RoadmapView }))
);
const DailyFocusTrackerView = React.lazy(() =>
  import('./components/DailyFocusTrackerView').then((m) => ({ default: m.DailyFocusTrackerView }))
);
const CoursesHubView = React.lazy(() =>
  import('./components/CoursesHubView').then((m) => ({ default: m.CoursesHubView }))
);
const ProjectsStudioView = React.lazy(() =>
  import('./components/ProjectsStudioView').then((m) => ({ default: m.ProjectsStudioView }))
);
const PortfolioView = React.lazy(() =>
  import('./components/PortfolioView').then((m) => ({ default: m.PortfolioView }))
);
const AtsOutreachView = React.lazy(() =>
  import('./components/AtsOutreachView').then((m) => ({ default: m.AtsOutreachView }))
);
const GoogleWorkspaceHubView = React.lazy(() =>
  import('./components/GoogleWorkspaceHubView').then((m) => ({ default: m.GoogleWorkspaceHubView }))
);
const MockInterviewerView = React.lazy(() =>
  import('./components/MockInterviewerView').then((m) => ({ default: m.MockInterviewerView }))
);
const MindsetStudioView = React.lazy(() =>
  import('./components/MindsetStudioView').then((m) => ({ default: m.MindsetStudioView }))
);
const AdminMonitorView = React.lazy(() =>
  import('./components/AdminMonitorView').then((m) => ({ default: m.AdminMonitorView }))
);
const GrowthAgentView = React.lazy(() =>
  import('./components/GrowthAgentView').then((m) => ({ default: m.GrowthAgentView }))
);
const SeparateAdminPortal = React.lazy(() =>
  import('./components/SeparateAdminPortal').then((m) => ({ default: m.SeparateAdminPortal }))
);

type NavGroupId = 'home' | 'plan' | 'learn-build' | 'career' | 'system';

interface NavItem {
  id: WorkspaceView;
  group: NavGroupId;
  label: string;
  shortLabel: string;
  shortcut?: string;
  icon: React.ReactNode;
}

const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'plan', label: 'Plan & Map' },
  { id: 'learn-build', label: 'Learn & Build' },
  { id: 'career', label: 'Career & Live Prep' },
  { id: 'system', label: 'System & Ops' },
];

const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    group: 'home',
    label: 'Workspace Overview',
    shortLabel: 'Home',
    icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'brain-dump',
    group: 'plan',
    label: 'Brain Dump & Reframer',
    shortLabel: 'Dump',
    shortcut: '1',
    icon: <Brain className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'matrix',
    group: 'plan',
    label: 'Priority Matrix',
    shortLabel: 'Matrix',
    shortcut: '2',
    icon: <LayoutGrid className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'mind-map',
    group: 'plan',
    label: 'Interactive Mind Map',
    shortLabel: 'Map',
    shortcut: '3',
    icon: <Network className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'roadmap',
    group: 'plan',
    label: 'Execution Roadmap',
    shortLabel: 'Roadmap',
    shortcut: '4',
    icon: <CalendarRange className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'daily-focus',
    group: 'plan',
    label: 'Daily Focus & Tracker',
    shortLabel: 'Focus',
    shortcut: '5',
    icon: <CheckSquare className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'courses',
    group: 'learn-build',
    label: 'Courses & Learning Hub',
    shortLabel: 'Courses',
    shortcut: '6',
    icon: <GraduationCap className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'projects',
    group: 'learn-build',
    label: 'Projects & Git Deploy',
    shortLabel: 'Projects',
    shortcut: '7',
    icon: <FolderGit2 className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'portfolio',
    group: 'learn-build',
    label: 'Portfolio Studio',
    shortLabel: 'Portfolio',
    shortcut: '8',
    icon: <Globe className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'ats',
    group: 'career',
    label: 'ATS & Outreach',
    shortLabel: 'ATS',
    shortcut: '9',
    icon: <FileSearch className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'google-workspace',
    group: 'career',
    label: 'Gmail & Google Sheets',
    shortLabel: 'Gmail/Sheets',
    icon: <Mail className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'interview',
    group: 'career',
    label: 'Real-Time Interviews',
    shortLabel: 'Interviews',
    icon: <Radio className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'mindset',
    group: 'career',
    label: 'Mindset & Calm Audio',
    shortLabel: 'Mindset',
    icon: <Wind className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'growth-agent',
    group: 'system',
    label: 'Growth Agent',
    shortLabel: 'Growth',
    icon: <Sparkles className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'admin',
    group: 'system',
    label: 'Admin & System Monitor',
    shortLabel: 'Admin',
    icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
  },
];

const NEXT_VIEW_MAP: Record<WorkspaceView, WorkspaceView> = {
  overview: 'brain-dump',
  'brain-dump': 'matrix',
  matrix: 'mind-map',
  'mind-map': 'roadmap',
  roadmap: 'daily-focus',
  'daily-focus': 'courses',
  courses: 'projects',
  projects: 'portfolio',
  portfolio: 'ats',
  ats: 'google-workspace',
  'google-workspace': 'interview',
  interview: 'mindset',
  mindset: 'overview',
  'growth-agent': 'overview',
  admin: 'overview',
};

const MOBILE_PRIMARY_VIEWS: WorkspaceView[] = ['overview', 'courses', 'projects', 'interview'];

function resolveRouteFromPathname(
  pathname: string,
  fallbackView: WorkspaceView
): { authRoute: AuthPageMode | null; adminPortalRoute: boolean; view: WorkspaceView } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (
    clean === '/admin-portal' ||
    clean === '/admin-portal/login' ||
    clean === '/admin-portal/signup'
  ) {
    return { authRoute: null, adminPortalRoute: true, view: fallbackView };
  }
  if (clean === '/login' || clean === '/signin') {
    return { authRoute: 'login', adminPortalRoute: false, view: fallbackView };
  }
  if (clean === '/signup' || clean === '/register') {
    return { authRoute: 'signup', adminPortalRoute: false, view: fallbackView };
  }
  if (clean === '/reset-password') {
    return { authRoute: 'reset', adminPortalRoute: false, view: fallbackView };
  }
  const match = (Object.keys(VIEW_META) as WorkspaceView[]).find(
    (v) => VIEW_META[v].path === clean
  );
  if (match) {
    return { authRoute: null, adminPortalRoute: false, view: match };
  }
  return { authRoute: null, adminPortalRoute: false, view: fallbackView };
}

const GATED_VIEW_FEATURE_MAP: Partial<Record<WorkspaceView, FeatureKey>> = {
  'brain-dump': 'brain-dump',
  matrix: 'matrix',
  'mind-map': 'mind-map',
  roadmap: 'roadmap',
  'daily-focus': 'daily-focus',
  courses: 'courses',
  projects: 'projects',
  portfolio: 'portfolio',
  ats: 'ats',
  interview: 'interview',
  mindset: 'mindset',
};

function PageLoader() {
  return (
    <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <Loader2 className="w-4 h-4 animate-spin accent-text" />
      <span>Loading page…</span>
    </div>
  );
}

export default function App() {
  const { user, localGuest, authReady, isAuthenticated, displayName, authBadgeLabel, logout } = useAuth();
  const {
    config: platformConfig,
    entitlement,
    checkFeatureAccess,
    setPricingModalOpen,
  } = usePlatformConfig();

  const storageScope = user?.uid || localGuest?.uid || null;
  const [appState, setAppState] = useState<AppState>(() => loadAppState(storageScope, displayName));
  const activeProfile =
    appState.profiles.find((p) => p.id === appState.activeProfileId) ?? appState.profiles[0];

  const initialRoute = resolveRouteFromPathname(
    typeof window !== 'undefined' ? window.location.pathname : '/',
    activeProfile.preferences.defaultView || 'overview'
  );

  const [authRoute, setAuthRoute] = useState<AuthPageMode | null>(initialRoute.authRoute);
  const [adminPortalRoute, setAdminPortalRoute] = useState<boolean>(initialRoute.adminPortalRoute);
  const [activeView, setActiveView] = useState<WorkspaceView>(initialRoute.view);
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [workspaceHubInitialTab, setWorkspaceHubInitialTab] = useState<'gmail' | 'sheets'>('gmail');
  const [supportPromptTrigger, setSupportPromptTrigger] = useState<{ id: number; text?: string } | null>(null);
  const [installGuideTrigger, setInstallGuideTrigger] = useState<number>(0);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [guideDismissed, setGuideDismissed] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const lastSyncedHashRef = useRef<string>('');
  const hydratedUidRef = useRef<string | null>(null);

  const isPro = activeProfile.preferences.experienceLevel === 'pro';

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  }, []);

  const navigateToView = useCallback((view: WorkspaceView) => {
    setAuthRoute(null);
    setAdminPortalRoute(false);
    setActiveView(view);
    if (view !== 'projects') {
      setFocusedProjectId(null);
    }
    const targetPath = VIEW_META[view]?.path || '/';
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({ view }, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const navigateToAdminPortal = useCallback(() => {
    setAuthRoute(null);
    setAdminPortalRoute(true);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/admin-portal') {
      window.history.pushState({ adminPortal: true }, '', '/admin-portal');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const navigateToAuth = useCallback((mode: AuthPageMode) => {
    setAdminPortalRoute(false);
    setAuthRoute(mode);
    const path = mode === 'signup' ? '/signup' : mode === 'reset' ? '/reset-password' : '/login';
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({ auth: mode }, '', path);
    }
  }, []);

  const handleOpenSupport = useCallback((prefill?: string) => {
    setSupportPromptTrigger({ id: Date.now(), text: prefill });
  }, []);

  // Browser back/forward URL sync
  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveRouteFromPathname(
        window.location.pathname,
        activeProfile.preferences.defaultView || 'overview'
      );
      setAuthRoute(resolved.authRoute);
      setAdminPortalRoute(resolved.adminPortalRoute);
      setActiveView(resolved.view);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeProfile.preferences.defaultView]);

  // Reload user-scoped state whenever authenticated account changes
  const activeScopeRef = useRef<string | null>(storageScope);
  useEffect(() => {
    if (!authReady) return;
    if (storageScope !== activeScopeRef.current) {
      activeScopeRef.current = storageScope;
      if (storageScope) {
        setAppState(loadAppState(storageScope, displayName));
      }
    }
  }, [authReady, storageScope, displayName]);

  // Persist locally on every state update (only when authenticated so unauthenticated visits stay clean)
  useEffect(() => {
    if (!isAuthenticated || !storageScope) return;
    saveAppState(appState, storageScope);
  }, [appState, isAuthenticated, storageScope]);

  // Lightweight Client Telemetry: Page Views
  useEffect(() => {
    const route = authRoute ? `/${authRoute}` : VIEW_META[activeView]?.path || '/';
    sendTelemetryEvent({
      type: 'page_view',
      route,
      message: `Viewed ${authRoute || activeView}`,
    });
  }, [activeView, authRoute]);

  // Lightweight Client Telemetry: Global Runtime Error Capture
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      sendTelemetryEvent({
        type: 'client_error',
        route: window.location.pathname || '/',
        message: event.message || 'Unhandled runtime error',
      });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? event.reason.message
          : typeof event.reason === 'string'
            ? event.reason
            : 'Unhandled promise rejection';
      sendTelemetryEvent({
        type: 'client_error',
        route: window.location.pathname || '/',
        message: reason,
      });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  // Lightweight Client Telemetry: Debounced Anonymized Workspace Counters
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const milestonesTotal = activeProfile.roadmapPhases.reduce(
        (sum, p) => sum + p.milestones.length,
        0
      );
      const milestonesDone = activeProfile.roadmapPhases.reduce(
        (sum, p) => sum + p.milestones.filter((m) => m.completed).length,
        0
      );
      sendTelemetryEvent({
        type: 'workspace_snapshot',
        route: VIEW_META[activeView]?.path || '/',
        message: 'Workspace usage heartbeat',
        snapshot: {
          profileCount: appState.profiles.length,
          activeDomain: activeProfile.domain,
          activeTargetRole: activeProfile.targetRole || activeProfile.name,
          tasksTotal: activeProfile.tasks.length,
          tasksCompleted: activeProfile.tasks.filter((t) => t.completed).length,
          blindSpotsOpen: activeProfile.blindSpots.filter((b) => !b.addressed).length,
          mindMapNodes: activeProfile.mindMapNodes.length,
          roadmapMilestonesTotal: milestonesTotal,
          roadmapMilestonesDone: milestonesDone,
          reframeLogsCount: activeProfile.brainDumpHistory.length,
          projectsCount: activeProfile.projects?.length || 0,
          interviewsCount: activeProfile.interviewReports?.length || 0,
          completedLessonsCount: activeProfile.completedLessonIds?.length || 0,
          experienceLevel: activeProfile.preferences.experienceLevel,
          authState: user ? 'firebase-cloud' : isAuthenticated ? 'local-account' : 'guest',
        },
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeProfile, appState.profiles.length, activeView, user, isAuthenticated]);

  // Hydrate cloud workspaces once when Firebase user signs in
  useEffect(() => {
    if (!user || hydratedUidRef.current === user.uid) return;
    hydratedUidRef.current = user.uid;
    let cancelled = false;

    (async () => {
      try {
        setCloudSyncing(true);
        const remote = await fetchUserWorkspaces(user);
        if (cancelled) return;
        if (remote.profiles.length > 0) {
          setAppState((prev) => {
            const hasOnlyStarter =
              prev.profiles.length === 1 && prev.profiles[0].id === CLEAN_STARTER_PROFILE_ID;
            const mergedMap = new Map<string, WorkspaceProfile>();
            if (!hasOnlyStarter) {
              prev.profiles.forEach((p) => mergedMap.set(p.id, p));
            }
            remote.profiles.forEach((rp) => {
              const local = mergedMap.get(rp.id);
              if (!local || (rp.updatedAt || '') >= (local.updatedAt || '')) {
                mergedMap.set(rp.id, rp);
              }
            });
            const merged = Array.from(mergedMap.values());
            const nextActiveId =
              remote.activeWorkspaceId && mergedMap.has(remote.activeWorkspaceId)
                ? remote.activeWorkspaceId
                : merged[0].id;
            return {
              version: 2,
              activeProfileId: nextActiveId,
              profiles: merged,
            };
          });
        }
      } catch (err) {
        console.warn('Cloud workspace sync notice:', err);
      } finally {
        if (!cancelled) setCloudSyncing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Reset hydration ref on logout
  useEffect(() => {
    if (!user) {
      hydratedUidRef.current = null;
      lastSyncedHashRef.current = '';
    }
  }, [user]);

  // Debounced cloud sync of active workspace when signed into Firebase
  useEffect(() => {
    if (!user) return;
    const isUntouchedStarter =
      activeProfile.id === CLEAN_STARTER_PROFILE_ID &&
      !activeProfile.rawProblem &&
      activeProfile.tasks.length === 0 &&
      (activeProfile.projects?.length || 0) === 0 &&
      activeProfile.brainDumpHistory.length === 0 &&
      activeProfile.tracker.rows.length === 0;
    if (isUntouchedStarter) return;
    const payloadHash = `${user.uid}:${activeProfile.id}:${activeProfile.updatedAt}:${activeProfile.tasks.length}:${activeProfile.projects?.length || 0}:${activeProfile.completedLessonIds?.length || 0}`;
    if (payloadHash === lastSyncedHashRef.current) return;

    const timer = window.setTimeout(async () => {
      try {
        setCloudSyncing(true);
        await saveWorkspaceToCloud(user, activeProfile);
        lastSyncedHashRef.current = payloadHash;
      } catch (err) {
        console.warn('Background cloud save skipped:', err);
      } finally {
        setCloudSyncing(false);
      }
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [user, activeProfile]);

  // Apply active profile's dark mode & accent theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (activeProfile.preferences.colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', activeProfile.preferences.accentTheme);
  }, [activeProfile.preferences.colorMode, activeProfile.preferences.accentTheme]);

  // Pro Mode keyboard shortcuts: 1-9 to switch pages, n for New Workspace
  useEffect(() => {
    if (!isPro || authRoute) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (wizardOpen || settingsOpen) return;

      const matched = NAV_ITEMS.find((n) => n.shortcut === e.key);
      if (matched) {
        e.preventDefault();
        navigateToView(matched.id);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setWizardOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPro, wizardOpen, settingsOpen, authRoute, navigateToView]);

  const updateActiveProfile = useCallback(
    (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => {
      setAppState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === prev.activeProfileId ? updater(p) : p)),
      }));
    },
    []
  );

  const handleSelectProfile = (id: string) => {
    const target = appState.profiles.find((p) => p.id === id);
    if (!target) return;
    setAppState((prev) => ({ ...prev, activeProfileId: id }));
    navigateToView(target.preferences.defaultView || 'overview');
    setMobileMenuOpen(false);
  };

  const handleCreateProfile = (newProfile: WorkspaceProfile) => {
    setAppState((prev) => ({
      ...prev,
      activeProfileId: newProfile.id,
      profiles: [newProfile, ...prev.profiles],
    }));
    navigateToView(newProfile.preferences.defaultView || 'overview');
    setWizardOpen(false);
    setGuideDismissed(false);
    showToast(`Created workspace "${newProfile.name}"`);
  };

  const handleSaveSettings = (updated: WorkspaceProfile) => {
    setAppState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === updated.id ? updated : p)),
    }));
    showToast('Workspace preferences saved');
  };

  const handleDeleteProfile = (id: string) => {
    if (user) {
      deleteWorkspaceFromCloud(user, id).catch(() => {});
    }
    setAppState((prev) => {
      const remaining = prev.profiles.filter((p) => p.id !== id);
      if (remaining.length === 0) return prev;
      const nextActive = remaining[0];
      navigateToView(nextActive.preferences.defaultView || 'overview');
      return {
        ...prev,
        activeProfileId: nextActive.id,
        profiles: remaining,
      };
    });
    showToast('Workspace deleted');
  };

  const handleToggleColorMode = () => {
    updateActiveProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        colorMode: prev.preferences.colorMode === 'dark' ? 'light' : 'dark',
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSetExperienceLevel = (level: ExperienceLevel) => {
    updateActiveProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        experienceLevel: level,
      },
      updatedAt: new Date().toISOString(),
    }));
    if (level === 'beginner') {
      setGuideDismissed(false);
      showToast('Switched to Beginner / Guided Mode');
    } else {
      showToast('Pro Mode unlocked — shortcuts 1–9, sliders & strict ATS enabled');
    }
  };

  const handleExportJson = () => {
    exportStateAsJson(appState);
    showToast('Exported all PathFinder Studio workspaces as JSON');
  };

  const handleExportMarkdown = () => {
    exportWorkspaceAsMarkdown(activeProfile);
    showToast(`Exported "${activeProfile.name}" as Markdown`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const result = parseImportedState(text);
      if (!result.ok) {
        showToast(result.error, 'error');
        return;
      }
      setAppState(result.state);
      const nextActive =
        result.state.profiles.find((p) => p.id === result.state.activeProfileId) ??
        result.state.profiles[0];
      navigateToView(nextActive.preferences.defaultView || 'overview');
      showToast(`Imported ${result.state.profiles.length} workspace(s)`);
    } catch {
      showToast('Failed to read selected JSON file', 'error');
    }
  };

  const handleOpenProjectInStudio = useCallback(
    (projectId: string) => {
      setFocusedProjectId(projectId);
      setAuthRoute(null);
      setActiveView('projects');
      if (typeof window !== 'undefined' && window.location.pathname !== '/projects') {
        window.history.pushState({ view: 'projects' }, '', '/projects');
      }
    },
    []
  );

  const handleBuildProjectForTopic = useCallback(
    (topicTitle: string, topicNotes: string) => {
      const now = new Date().toISOString();
      const slug =
        topicTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 42) || 'topic-project';
      const newProj: UserProjectItem = {
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: `${topicTitle} — Portfolio Build`,
        tagline: topicNotes.slice(0, 120) || `Hands-on project demonstrating mastery of ${topicTitle}`,
        category: 'Mind Map Capstone',
        difficulty: 'Intermediate',
        buildMode: 'self-coded',
        status: 'in-progress',
        role: activeProfile.targetRole || 'Software Engineer',
        stack: activeProfile.skills.slice(0, 4).length ? activeProfile.skills.slice(0, 4) : ['TypeScript', 'Python'],
        problem: topicNotes || `Build a practical, verifiable implementation of ${topicTitle}.`,
        solution: `Designed a modular reference implementation of ${topicTitle} with automated tests and clean architecture.`,
        architecture: 'Core Module -> Validation & Tests -> CLI / Web Interface',
        impactMetrics: 'Add latency, accuracy, or reliability benchmarks after testing.',
        features: [
          `Production implementation of ${topicTitle}`,
          'Automated tests for edge cases',
          'Clean README & Git version control setup',
        ],
        folderStructure: `${slug}/\n├── src/\n│   └── main.ts\n├── tests/\n└── README.md`,
        readmeMarkdown: `# ${topicTitle}\n\n${topicNotes}\n\n## Overview\nHands-on portfolio build created from PathFinder Studio Mind Map.\n`,
        files: [
          {
            filename: 'src/main.ts',
            language: 'typescript',
            content: `// ${topicTitle} — Portfolio Implementation\nexport function run() {\n  console.log('Implementing ${topicTitle}');\n}\nrun();\n`,
          },
        ],
        gitConfig: {
          provider: 'github',
          username: 'your-username',
          repoName: slug,
          branch: 'main',
          visibility: 'public',
          commitMessage: `feat: initial implementation of ${topicTitle}`,
          liveDemoUrl: '',
        },
        addedToPortfolio: false,
        createdAt: now,
        updatedAt: now,
      };
      updateActiveProfile((prev) => ({
        ...prev,
        projects: [newProj, ...(prev.projects || [])],
        updatedAt: now,
      }));
      handleOpenProjectInStudio(newProj.id);
      showToast(`Created project for "${topicTitle}"`);
    },
    [activeProfile.skills, activeProfile.targetRole, updateActiveProfile, handleOpenProjectInStudio, showToast]
  );

  // ==================== STANDALONE SEPARATE ADMIN PORTAL (/admin-portal) ====================
  if (adminPortalRoute) {
    return (
      <Suspense fallback={<PageLoader />}>
        <SeparateAdminPortal
          onBackToApp={() => navigateToView(activeView)}
          onOpenSystemMonitor={() => navigateToView('admin')}
        />
      </Suspense>
    );
  }

  // ==================== AUTH SESSION HYDRATION SCREEN ====================
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center gap-3 px-4">
        <div className="font-display text-xl font-bold tracking-tight">PathFinder Studio</div>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin accent-text" />
          <span>Restoring your session…</span>
        </div>
      </div>
    );
  }

  // ==================== REQUIRED LOGIN / SIGNUP / RESET ENTRY GATE ====================
  if (!isAuthenticated || authRoute) {
    const effectiveAuthMode: AuthPageMode = authRoute || 'login';
    return (
      <AuthPage
        initialMode={effectiveAuthMode}
        onModeChange={(nextMode) => navigateToAuth(nextMode)}
        onSuccess={() => {
          showToast('Signed in successfully');
          navigateToView(activeView);
        }}
        onBackToApp={isAuthenticated ? () => navigateToView(activeView) : undefined}
      />
    );
  }

  const completedTasks = activeProfile.tasks.filter((t) => t.completed).length;
  const nextSuggestedView = NEXT_VIEW_MAP[activeView];
  const gatedFeatureKey = GATED_VIEW_FEATURE_MAP[activeView];
  const activeFeatureAccess = gatedFeatureKey
    ? checkFeatureAccess(gatedFeatureKey)
    : { allowed: true };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100">
      {/* Collapsible Desktop Sidebar with Clean Grouped Pages */}
      <aside
        className={`hidden md:flex md:flex-col md:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'md:w-[68px]' : 'md:w-64'
        }`}
      >
        {/* Brand + Collapse Toggle */}
        <div
          className={`h-14 flex items-center border-b border-slate-200 dark:border-slate-800 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => navigateToView('overview')}
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate"
            >
              PathFinder Studio
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Grouped Navigation Links */}
        <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto" aria-label="Workspace pages">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((i) => i.group === group.id);
            return (
              <div key={group.id} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.label}
                  </div>
                )}
                {items.map((item) => {
                  const active = activeView === item.id;
                  const fKey = GATED_VIEW_FEATURE_MAP[item.id];
                  const fAccess = fKey ? checkFeatureAccess(fKey) : { allowed: true };
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={sidebarCollapsed ? item.label : undefined}
                      onClick={() => navigateToView(item.id)}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                      } py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap text-left ${
                        active
                          ? 'accent-soft-bg accent-text'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={active ? 'accent-text' : 'text-slate-400 dark:text-slate-500'}
                        >
                          {item.icon}
                        </span>
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!sidebarCollapsed && !fAccess.allowed && (
                        <Lock className="w-3 h-3 text-amber-500 shrink-0 ml-1" />
                      )}
                      {!sidebarCollapsed && fAccess.allowed && isPro && item.shortcut && (
                        <span className="text-[10px] font-mono-num text-slate-400 ml-2">
                          {item.shortcut}
                        </span>
                      )}
                    </button>
                  );
                })}
                {group.id === 'system' && (
                  <button
                    type="button"
                    title={sidebarCollapsed ? 'Separate Admin Portal' : undefined}
                    onClick={navigateToAdminPortal}
                    className={`w-full flex items-center ${
                      sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                    } py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap text-left text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <KeyRound className="w-4 h-4 shrink-0 text-indigo-500" />
                      {!sidebarCollapsed && <span className="truncate">Admin Portal (Plans)</span>}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Workspace Summary + Account + Create CTA */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {!sidebarCollapsed && (
            <div className="px-1 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                  {COACH_TONE_META[activeProfile.preferences.coachTone].shortLabel} Coach
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open workspace settings"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="font-mono-num">
                {FRAMEWORK_META[activeProfile.preferences.prioritizationFramework].shortLabel} ·{' '}
                {completedTasks}/{activeProfile.tasks.length} done
              </p>
            </div>
          )}

          {!sidebarCollapsed && <PWAInstallButton />}

          <button
            type="button"
            title={sidebarCollapsed ? 'Create Custom Workspace' : undefined}
            onClick={() => setWizardOpen(true)}
            className={`w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-white accent-bg rounded-lg transition-colors whitespace-nowrap ${
              sidebarCollapsed ? 'px-2' : 'px-3'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Create Custom Workspace</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[84vw] bg-white dark:bg-[#111827] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                PathFinder Studio
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1">
                  <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </div>
                  {NAV_ITEMS.filter((i) => i.group === group.id).map((item) => {
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          navigateToView(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                          active
                            ? 'accent-soft-bg accent-text'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  {group.id === 'system' && (
                    <button
                      type="button"
                      onClick={navigateToAdminPortal}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                    >
                      <KeyRound className="w-4 h-4 shrink-0 text-indigo-500" />
                      <span>Admin Portal (Plans &amp; AI)</span>
                    </button>
                  )}
                </div>
              ))}
            </nav>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    setMobileMenuOpen(false);
                    navigateToAuth('login');
                    showToast('Signed out');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out ({displayName})
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigateToAuth('login');
                    }}
                    className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigateToAuth('signup');
                    }}
                    className="px-3 py-2 text-xs font-medium text-white accent-bg rounded-lg"
                  >
                    Sign Up
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Workspace Settings
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-3 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xs flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-bold text-slate-900 dark:text-slate-100 md:hidden whitespace-nowrap shrink-0">
                PathFinder
              </span>
              <span className="hidden lg:inline text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                {activeProfile.name}
              </span>
              <span className="hidden lg:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="hidden sm:inline font-medium text-slate-900 dark:text-slate-100 truncate">
                {VIEW_META[activeView].label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Plans / Free vs Pro Badge */}
            {(platformConfig?.showPricingInApp ?? true) && (
              <button
                type="button"
                onClick={() => setPricingModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 whitespace-nowrap shrink-0"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {entitlement?.tier === 'enterprise'
                    ? 'Enterprise'
                    : entitlement?.tier === 'pro'
                      ? 'Pro'
                      : platformConfig?.launchMode === 'free-beta'
                        ? 'Free Beta'
                        : 'Plans'}
                </span>
              </button>
            )}

            {/* Top-Bar Cross-Device PWA Install Button */}
            <PWAInstallButton compact externalOpenTrigger={installGuideTrigger} />

            {/* Guided / Pro Toggle */}
            <div
              role="group"
              aria-label="Experience mode"
              className="hidden sm:inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSetExperienceLevel('beginner')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  !isPro
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Compass className="w-3 h-3" />
                <span>Guided</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetExperienceLevel('pro')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  isPro
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Sliders className="w-3 h-3" />
                <span>Pro</span>
              </button>
            </div>

            <ProfileSwitcher
              profiles={appState.profiles}
              activeProfile={activeProfile}
              onSelectProfile={handleSelectProfile}
              onOpenWizard={() => setWizardOpen(true)}
              onOpenSettings={() => setSettingsOpen(true)}
              onToggleColorMode={handleToggleColorMode}
              onExportJson={handleExportJson}
              onExportMarkdown={handleExportMarkdown}
              onImportJson={handleImportJson}
            />

            {/* Account / Login & Signup Controls */}
            {isAuthenticated ? (
              <div className="hidden sm:flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-slate-800">
                <span
                  title={authBadgeLabel}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 rounded-lg whitespace-nowrap"
                >
                  {cloudSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin accent-text" />
                  ) : user ? (
                    <Cloud className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <UserCircle2 className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span className="max-w-[96px] truncate">{displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigateToAuth('login');
                    showToast('Signed out');
                  }}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => navigateToAuth('login')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => navigateToAuth('signup')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Guided Mode: Step-by-step Next Best Action Banner */}
        {!isPro && !guideDismissed && activeView !== 'overview' && activeView !== 'admin' && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4 max-w-7xl w-full mx-auto">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <Compass className="w-4 h-4 accent-text shrink-0 mt-0.5 sm:mt-0" />
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Guided Tip:{' '}
                  </span>
                  {VIEW_META[activeView].beginnerHint}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateToView(nextSuggestedView)}
                  className="inline-flex items-center gap-1 font-semibold accent-text hover:underline whitespace-nowrap"
                >
                  Next: {VIEW_META[nextSuggestedView].shortLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setGuideDismissed(true)}
                  aria-label="Dismiss guided tip"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toast feedback */}
        {toast && (
          <div className="fixed bottom-18 md:bottom-5 right-4 sm:right-5 z-50 max-w-sm">
            <div
              className={`px-4 py-2.5 rounded-lg border shadow-md text-xs font-medium ${
                toast.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        <OfflineIndicator />

        {/* Dedicated Route Viewport */}
        <main
          className={`flex-1 px-4 sm:px-6 lg:px-8 ${
            isPro ? 'py-4 sm:py-6' : 'py-5 sm:py-7'
          } pb-20 md:pb-8 max-w-7xl w-full mx-auto`}
        >
          <Suspense fallback={<PageLoader />}>
            {!activeFeatureAccess.allowed ? (
              <FeatureGateBanner
                access={activeFeatureAccess}
                onOpenSupport={handleOpenSupport}
                onGoOverview={() => navigateToView('overview')}
              />
            ) : (
              <>
                {activeView === 'overview' && (
                  <OverviewDashboardView
                    profile={activeProfile}
                    allProfiles={appState.profiles}
                    onNavigateView={navigateToView}
                    onSelectProfile={handleSelectProfile}
                    onUpdateProfile={updateActiveProfile}
                  />
                )}
                {activeView === 'brain-dump' && (
                  <BrainDumpView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onNavigateMatrix={() => navigateToView('matrix')}
                  />
                )}
                {activeView === 'matrix' && (
                  <PriorityMatrixView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                  />
                )}
                {activeView === 'mind-map' && (
                  <MindMapView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onBuildProjectForTopic={handleBuildProjectForTopic}
                  />
                )}
                {activeView === 'roadmap' && (
                  <RoadmapView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                  />
                )}
                {activeView === 'daily-focus' && (
                  <DailyFocusTrackerView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onOpenGoogleSheets={() => {
                      setWorkspaceHubInitialTab('sheets');
                      navigateToView('google-workspace');
                    }}
                    onShowToast={showToast}
                  />
                )}
                {activeView === 'courses' && (
                  <CoursesHubView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onOpenProjectInStudio={handleOpenProjectInStudio}
                  />
                )}
                {activeView === 'projects' && (
                  <ProjectsStudioView
                    key={focusedProjectId || 'projects-hub'}
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onNavigateView={navigateToView}
                    initialProjectId={focusedProjectId}
                  />
                )}
                {activeView === 'portfolio' && (
                  <PortfolioView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onNavigateView={navigateToView}
                  />
                )}
                {activeView === 'ats' && (
                  <AtsOutreachView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onShowToast={showToast}
                  />
                )}
                {activeView === 'google-workspace' && (
                  <GoogleWorkspaceHubView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onNavigateView={navigateToView}
                    onShowToast={showToast}
                    initialTab={workspaceHubInitialTab}
                  />
                )}
                {activeView === 'interview' && (
                  <MockInterviewerView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onOpenMindset={() => navigateToView('mindset')}
                  />
                )}
                {activeView === 'mindset' && (
                  <MindsetStudioView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                  />
                )}
                {activeView === 'growth-agent' && <GrowthAgentView />}
                {activeView === 'admin' && <AdminMonitorView />}
              </>
            )}
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom-Tab Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 grid grid-cols-5"
      >
        {MOBILE_PRIMARY_VIEWS.map((viewId) => {
          const item = NAV_ITEMS.find((n) => n.id === viewId)!;
          const active = activeView === viewId;
          return (
            <button
              key={viewId}
              type="button"
              onClick={() => navigateToView(viewId)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'accent-text' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[64px]">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            !MOBILE_PRIMARY_VIEWS.includes(activeView)
              ? 'accent-text'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span>More</span>
        </button>
      </nav>

      {/* Modals */}
      <OnboardingWizard
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreated={handleCreateProfile}
        defaultColorMode={activeProfile.preferences.colorMode}
      />

      <WorkspaceSettingsModal
        isOpen={settingsOpen}
        profile={activeProfile}
        canDelete={appState.profiles.length > 1}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onDelete={handleDeleteProfile}
      />

      {/* Live Free vs. Paid Plans Modal */}
      <PlansPricingModal onOpenSupport={handleOpenSupport} />

      {/* Live Real-Time AI Support Agent & Free Google AI Mode (Gemini) Widget */}
      <SupportAgentWidget
        currentRoute={VIEW_META[activeView]?.path || '/'}
        externalOpenPrompt={supportPromptTrigger}
        onNavigateView={navigateToView}
        onTriggerInstallGuide={() => setInstallGuideTrigger((n) => n + 1)}
        workspaceContext={{
          name: activeProfile.name,
          targetRole: activeProfile.targetRole || undefined,
          skills: activeProfile.skills.slice(0, 8),
        }}
      />
    </div>
  );
}
