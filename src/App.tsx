import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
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
  Shield,
  ShieldCheck,
  Crown,
  KeyRound,
  Lock,
  Mail,
  FolderOpen,
  Briefcase,
} from 'lucide-react';
import {
  ACCENT_META,
  AccentTheme,
  AppState,
  AssistantHistoryEntry,
  COACH_TONE_META,
  ExperienceLevel,
  FRAMEWORK_META,
  JobHandoffPayload,
  JobHandoffTarget,
  TrackedJobItem,
  UiDesignStyle,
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
import { UiStyleQuickSwitcher } from './components/UiStyleQuickSwitcher';
import { UI_DESIGN_STYLE_META } from './data/uiDesignSystems';
import { OnboardingWizard } from './components/OnboardingWizard';
import { WorkspaceSettingsModal } from './components/WorkspaceSettingsModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AppLayout } from './components/AppLayout';
import { BrandLogo } from './components/branding/BrandLogo';
import { MobileBottomSheet } from './components/MobileBottomSheet';
import { ProjectDocsModal } from './components/ProjectDocsModal';
import {
  HeaderPageNavigator,
  PageFooterNavigator,
  SwipeGestureEdgeOverlay,
} from './components/PageNavigatorControls';
import { usePageSwipeNavigation } from './hooks/usePageSwipeNavigation';
import { useDeviceViewport } from './hooks/useDeviceViewport';
import { usePWAInstall } from './hooks/usePWAInstall';
import { AuthPage, AuthPageMode } from './components/AuthPage';
import { PlansPricingModal } from './components/PlansPricingModal';
import { FeatureGateBanner } from './components/FeatureGateBanner';
import { SupportAgentWidget } from './components/SupportAgentWidget';
import { GoalFocusBar } from './components/GoalFocusBar';
import { PublicSharePage } from './components/PublicSharePage';
import {
  FOCUS_MODES,
  FocusGoalId,
  filterItemsByFocusMode,
  loadFocusMode,
  saveFocusMode,
} from './utils/focusModeConfig';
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
const CareerProfileStudioView = React.lazy(() =>
  import('./components/CareerProfileStudioView').then((m) => ({
    default: m.CareerProfileStudioView,
  }))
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
const WellKeptSecretsView = React.lazy(() =>
  import('./components/WellKeptSecretsView').then((m) => ({ default: m.WellKeptSecretsView }))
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
const LinkedInNaukriHubView = React.lazy(() =>
  import('./components/LinkedInNaukriHubView').then((m) => ({ default: m.LinkedInNaukriHubView }))
);
const GoogleWorkspaceHubView = React.lazy(() =>
  import('./components/GoogleWorkspaceHubView').then((m) => ({ default: m.GoogleWorkspaceHubView }))
);
import type { WorkspaceHubTab } from './components/GoogleWorkspaceHubView';
import { WorkspaceQuickDrawer } from './components/WorkspaceQuickDrawer';
const MockInterviewerView = React.lazy(() =>
  import('./components/MockInterviewerView').then((m) => ({ default: m.MockInterviewerView }))
);
const MindsetStudioView = React.lazy(() =>
  import('./components/MindsetStudioView').then((m) => ({ default: m.MindsetStudioView }))
);
const SeparateAdminApp = React.lazy(() =>
  import('./components/SeparateAdminApp').then((m) => ({ default: m.SeparateAdminApp }))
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
    id: 'profile',
    group: 'home',
    label: 'Profile & AI Resumes',
    shortLabel: 'Profile',
    icon: <UserCircle2 className="w-4 h-4 shrink-0" />,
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
    id: 'well-kept-secrets',
    group: 'learn-build',
    label: 'Well-Kept Secrets Lab',
    shortLabel: 'Security Lab',
    icon: <Shield className="w-4 h-4 shrink-0" />,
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
    id: 'jobs',
    group: 'career',
    label: 'LinkedIn & Naukri Jobs',
    shortLabel: 'Jobs',
    icon: <Briefcase className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'google-workspace',
    group: 'career',
    label: 'Google Workspace Suite',
    shortLabel: 'Workspace',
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
];

const NEXT_VIEW_MAP: Record<WorkspaceView, WorkspaceView> = {
  overview: 'profile',
  profile: 'brain-dump',
  'brain-dump': 'matrix',
  matrix: 'mind-map',
  'mind-map': 'roadmap',
  roadmap: 'daily-focus',
  'daily-focus': 'courses',
  courses: 'well-kept-secrets',
  'well-kept-secrets': 'projects',
  projects: 'portfolio',
  portfolio: 'ats',
  ats: 'jobs',
  jobs: 'google-workspace',
  'google-workspace': 'interview',
  interview: 'mindset',
  mindset: 'overview',
  admin: 'overview',
};

const MOBILE_PRIMARY_VIEWS: WorkspaceView[] = ['overview', 'daily-focus', 'courses', 'projects'];

function resolveRouteFromPathname(
  pathname: string,
  fallbackView: WorkspaceView
): {
  authRoute: AuthPageMode | null;
  adminAppRoute: boolean;
  adminPortalRoute: boolean;
  view: WorkspaceView;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (
    clean === '/admin-portal' ||
    clean === '/admin-portal/login' ||
    clean === '/admin-portal/signup'
  ) {
    return { authRoute: null, adminAppRoute: false, adminPortalRoute: true, view: fallbackView };
  }
  if (clean === '/admin' || clean === '/admin-app') {
    return { authRoute: null, adminAppRoute: true, adminPortalRoute: false, view: fallbackView };
  }
  if (clean === '/login' || clean === '/signin') {
    return { authRoute: 'login', adminAppRoute: false, adminPortalRoute: false, view: fallbackView };
  }
  if (clean === '/signup' || clean === '/register') {
    return { authRoute: 'signup', adminAppRoute: false, adminPortalRoute: false, view: fallbackView };
  }
  if (clean === '/reset-password') {
    return { authRoute: 'reset', adminAppRoute: false, adminPortalRoute: false, view: fallbackView };
  }
  const ROUTE_ALIASES: Record<string, WorkspaceView> = {
    '/interview': 'interview',
    '/career-profile': 'profile',
    '/workspace-sync': 'google-workspace',
    '/linkedin': 'jobs',
    '/naukri': 'jobs',
    '/job-tracker': 'jobs',
  };
  if (ROUTE_ALIASES[clean]) {
    return {
      authRoute: null,
      adminAppRoute: false,
      adminPortalRoute: false,
      view: ROUTE_ALIASES[clean],
    };
  }
  const match = (Object.keys(VIEW_META) as WorkspaceView[]).find(
    (v) => v !== 'admin' && VIEW_META[v].path === clean
  );
  if (match) {
    return { authRoute: null, adminAppRoute: false, adminPortalRoute: false, view: match };
  }
  return { authRoute: null, adminAppRoute: false, adminPortalRoute: false, view: fallbackView };
}

const GATED_VIEW_FEATURE_MAP: Partial<Record<WorkspaceView, FeatureKey>> = {
  'brain-dump': 'brain-dump',
  matrix: 'matrix',
  'mind-map': 'mind-map',
  roadmap: 'roadmap',
  'daily-focus': 'daily-focus',
  courses: 'courses',
  'well-kept-secrets': 'well-kept-secrets',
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
  const {
    user,
    localGuest,
    authReady,
    isAuthenticated,
    isEmailVerified,
    needsEmailVerification,
    isAppOwner,
    displayName,
    userEmail,
    authBadgeLabel,
    logout,
  } = useAuth();
  const {
    config: platformConfig,
    entitlement,
    checkFeatureAccess,
    setPricingModalOpen,
  } = usePlatformConfig();

  const { isInstalled } = usePWAInstall();

  const storageScope = user?.uid || localGuest?.uid || null;
  const [appState, setAppState] = useState<AppState>(() => loadAppState(storageScope, displayName));
  const activeProfile =
    appState.profiles.find((p) => p.id === appState.activeProfileId) ?? appState.profiles[0];

  const initialRoute = resolveRouteFromPathname(
    typeof window !== 'undefined' ? window.location.pathname : '/',
    activeProfile.preferences.defaultView || 'overview'
  );

  const [authRoute, setAuthRoute] = useState<AuthPageMode | null>(initialRoute.authRoute);
  const [adminAppRoute, setAdminAppRoute] = useState<boolean>(initialRoute.adminAppRoute);
  const [adminPortalRoute, setAdminPortalRoute] = useState<boolean>(initialRoute.adminPortalRoute);
  const initialNormalizedView: WorkspaceView =
    initialRoute.view === 'admin' ? 'overview' : initialRoute.view;
  const [activeView, setActiveView] = useState<WorkspaceView>(initialNormalizedView);
  const [navTrail, setNavTrail] = useState<{ stack: WorkspaceView[]; cursor: number }>({
    stack: [initialNormalizedView],
    cursor: 0,
  });
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [focusedCourseTarget, setFocusedCourseTarget] = useState<{
    courseId?: string;
    lessonId?: string;
    createTopic?: string;
    createGoal?: string;
    seq: number;
  } | null>(null);
  const [focusedSecurityChapterId, setFocusedSecurityChapterId] = useState<string | null>(null);
  const [workspaceHubInitialTab, setWorkspaceHubInitialTab] = useState<WorkspaceHubTab>('overview');
  const [jobHandoff, setJobHandoff] = useState<JobHandoffPayload | null>(null);
  const [workspaceDrawerOpen, setWorkspaceDrawerOpen] = useState(false);
  const [supportPromptTrigger, setSupportPromptTrigger] = useState<{ id: number; text?: string } | null>(null);
  const [installGuideTrigger, setInstallGuideTrigger] = useState<number>(0);
  const [styleSwitcherTrigger, setStyleSwitcherTrigger] = useState<number>(0);

  const deviceViewport = useDeviceViewport();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024
  );
  const userToggledSidebarRef = useRef(false);
  const [guideDismissed, setGuideDismissed] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  useEffect(() => {
    if (userToggledSidebarRef.current) return;
    if (deviceViewport.isTablet) {
      setSidebarCollapsed(true);
    } else if (deviceViewport.isDesktop) {
      setSidebarCollapsed(false);
    }
  }, [deviceViewport.isTablet, deviceViewport.isDesktop]);

  const lastSyncedHashRef = useRef<string>('');
  const hydratedUidRef = useRef<string | null>(null);

  const isPro = activeProfile.preferences.experienceLevel === 'pro';

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  }, []);

  const [focusMode, setFocusMode] = useState<FocusGoalId>(() => loadFocusMode());
  const [showAllNavInFocus, setShowAllNavInFocus] = useState(false);

  const handleChangeFocusMode = useCallback(
    (nextMode: FocusGoalId) => {
      setFocusMode(nextMode);
      saveFocusMode(nextMode);
      setShowAllNavInFocus(false);
      showToast(
        nextMode === 'all'
          ? 'Showing full workspace navigation.'
          : `Focused on ${FOCUS_MODES[nextMode].label}. Click "Show all" in sidebar anytime.`,
        'success'
      );
    },
    [showToast]
  );

  const visibleNavGroups = useMemo(
    () => (isAppOwner ? NAV_GROUPS : NAV_GROUPS.filter((g) => g.id !== 'system')),
    [isAppOwner]
  );
  const visibleNavItems = useMemo(
    () =>
      isAppOwner
        ? NAV_ITEMS
        : NAV_ITEMS.filter((i) => i.group !== 'system' && i.id !== 'admin'),
    [isAppOwner]
  );
  const sidebarNavItems = useMemo(
    () => filterItemsByFocusMode(visibleNavItems, focusMode, showAllNavInFocus),
    [visibleNavItems, focusMode, showAllNavInFocus]
  );
  const sidebarNavGroups = useMemo(
    () =>
      visibleNavGroups.filter((group) =>
        sidebarNavItems.some((item) => item.group === group.id)
      ),
    [visibleNavGroups, sidebarNavItems]
  );
  const orderedViews = useMemo(() => visibleNavItems.map((i) => i.id), [visibleNavItems]);

  const applyViewState = useCallback(
    (view: WorkspaceView) => {
      setAuthRoute(null);
      setAdminAppRoute(false);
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
    },
    []
  );

  const navigateToView = useCallback(
    (view: WorkspaceView) => {
      if (view === 'admin') {
        if (!isAppOwner) {
          applyViewState('overview');
          setNavTrail((prev) => {
            if (prev.stack[prev.cursor] === 'overview') return prev;
            const trimmed = prev.stack.slice(0, prev.cursor + 1);
            const nextStack = [...trimmed, 'overview' as WorkspaceView].slice(-40);
            return { stack: nextStack, cursor: nextStack.length - 1 };
          });
          return;
        }
        setAuthRoute(null);
        setAdminPortalRoute(false);
        setAdminAppRoute(true);
        setMobileMenuOpen(false);
        if (typeof window !== 'undefined' && window.location.pathname !== '/admin') {
          window.history.pushState({ adminApp: true }, '', '/admin');
        }
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        return;
      }
      applyViewState(view);
      setNavTrail((prev) => {
        if (prev.stack[prev.cursor] === view) return prev;
        const trimmed = prev.stack.slice(0, prev.cursor + 1);
        const nextStack = [...trimmed, view].slice(-40);
        return { stack: nextStack, cursor: nextStack.length - 1 };
      });
    },
    [isAppOwner, applyViewState]
  );

  const backTarget = useMemo(() => {
    const idx = orderedViews.indexOf(activeView);
    if (idx <= 0) {
      return null;
    }
    if (navTrail.cursor > 0 && navTrail.stack[navTrail.cursor - 1]) {
      return { view: navTrail.stack[navTrail.cursor - 1], isHistory: true };
    }
    return { view: orderedViews[idx - 1], isHistory: false };
  }, [navTrail, orderedViews, activeView]);

  const forwardTarget = useMemo(() => {
    if (
      navTrail.cursor < navTrail.stack.length - 1 &&
      navTrail.stack[navTrail.cursor + 1]
    ) {
      return { view: navTrail.stack[navTrail.cursor + 1], isHistory: true };
    }
    const idx = Math.max(0, orderedViews.indexOf(activeView));
    const nextIdx = (idx + 1) % Math.max(1, orderedViews.length);
    return { view: orderedViews[nextIdx] || 'overview', isHistory: false };
  }, [navTrail, orderedViews, activeView]);

  const navigateBackOrPrev = useCallback(() => {
    if (!backTarget) return;
    if (navTrail.cursor > 0 && navTrail.stack[navTrail.cursor - 1]) {
      const targetView = navTrail.stack[navTrail.cursor - 1];
      setNavTrail((prev) => ({
        ...prev,
        cursor: Math.max(0, prev.cursor - 1),
      }));
      applyViewState(targetView);
      return;
    }
    const targetView = backTarget.view;
    setNavTrail((prev) => {
      const nextStack = [targetView, ...prev.stack.slice(prev.cursor)].slice(0, 40);
      return { stack: nextStack, cursor: 0 };
    });
    applyViewState(targetView);
  }, [navTrail, backTarget, applyViewState]);

  const navigateForwardOrNext = useCallback(() => {
    if (!forwardTarget) return;
    if (
      navTrail.cursor < navTrail.stack.length - 1 &&
      navTrail.stack[navTrail.cursor + 1]
    ) {
      const targetView = navTrail.stack[navTrail.cursor + 1];
      setNavTrail((prev) => ({
        ...prev,
        cursor: Math.min(prev.stack.length - 1, prev.cursor + 1),
      }));
      applyViewState(targetView);
      return;
    }
    const targetView = forwardTarget.view;
    setNavTrail((prev) => {
      const trimmed = prev.stack.slice(0, prev.cursor + 1);
      const nextStack = [...trimmed, targetView].slice(-40);
      return { stack: nextStack, cursor: nextStack.length - 1 };
    });
    applyViewState(targetView);
  }, [navTrail, forwardTarget, applyViewState]);

  const swipeEnabled =
    isAuthenticated &&
    !needsEmailVerification &&
    !authRoute &&
    !adminAppRoute &&
    !adminPortalRoute &&
    !wizardOpen &&
    !settingsOpen &&
    !mobileMenuOpen &&
    !workspaceDrawerOpen;

  const { swipePreview, gestureHandlers } = usePageSwipeNavigation({
    enabled: swipeEnabled,
    canNavigateBack: Boolean(backTarget),
    canNavigateForward: Boolean(forwardTarget),
    onNavigateBackOrPrev: navigateBackOrPrev,
    onNavigateForwardOrNext: navigateForwardOrNext,
  });

  const navigateToAdminApp = useCallback(() => {
    if (!isAppOwner) {
      navigateToView('overview');
      return;
    }
    setAuthRoute(null);
    setAdminPortalRoute(false);
    setAdminAppRoute(true);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/admin') {
      window.history.pushState({ adminApp: true }, '', '/admin');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [isAppOwner, navigateToView]);

  const navigateToAdminPortal = useCallback(() => {
    if (!isAppOwner) {
      navigateToView('overview');
      return;
    }
    setAuthRoute(null);
    setAdminAppRoute(false);
    setAdminPortalRoute(true);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/admin-portal') {
      window.history.pushState({ adminPortal: true }, '', '/admin-portal');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [isAppOwner, navigateToView]);

  const navigateToAuth = useCallback((mode: AuthPageMode) => {
    setAdminAppRoute(false);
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

  // Redirect any non-owner away from /admin, /admin-app, or /admin-portal immediately once auth state resolves
  useEffect(() => {
    if (!authReady || isAppOwner) return;
    if (adminPortalRoute || adminAppRoute || activeView === 'admin') {
      setAdminAppRoute(false);
      setAdminPortalRoute(false);
      setActiveView('overview');
      if (typeof window !== 'undefined') {
        window.history.replaceState({ view: 'overview' }, '', '/');
      }
    }
  }, [authReady, isAppOwner, adminPortalRoute, adminAppRoute, activeView]);

  // Browser back/forward URL sync
  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveRouteFromPathname(
        window.location.pathname,
        activeProfile.preferences.defaultView || 'overview'
      );
      if (!isAppOwner && (resolved.adminPortalRoute || resolved.adminAppRoute || resolved.view === 'admin')) {
        setAuthRoute(null);
        setAdminAppRoute(false);
        setAdminPortalRoute(false);
        setActiveView('overview');
        window.history.replaceState({ view: 'overview' }, '', '/');
        return;
      }
      const nextView: WorkspaceView = resolved.view === 'admin' ? 'overview' : resolved.view;
      setAuthRoute(resolved.authRoute);
      setAdminAppRoute(resolved.adminAppRoute);
      setAdminPortalRoute(resolved.adminPortalRoute);
      setActiveView(nextView);
      if (!resolved.authRoute && !resolved.adminAppRoute && !resolved.adminPortalRoute) {
        setNavTrail((prev) => {
          const prevIdx = prev.cursor > 0 && prev.stack[prev.cursor - 1] === nextView ? prev.cursor - 1 : -1;
          if (prevIdx >= 0) return { ...prev, cursor: prevIdx };
          const fwdIdx = prev.cursor < prev.stack.length - 1 && prev.stack[prev.cursor + 1] === nextView ? prev.cursor + 1 : -1;
          if (fwdIdx >= 0) return { ...prev, cursor: fwdIdx };
          if (prev.stack[prev.cursor] === nextView) return prev;
          const trimmed = prev.stack.slice(0, prev.cursor + 1);
          const nextStack = [...trimmed, nextView].slice(-40);
          return { stack: nextStack, cursor: nextStack.length - 1 };
        });
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeProfile.preferences.defaultView, isAppOwner]);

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

  // Persist locally on every state update (only when authenticated & verified so unauthenticated/unverified visits stay clean)
  useEffect(() => {
    if (!isAuthenticated || needsEmailVerification || !storageScope) return;
    saveAppState(appState, storageScope);
  }, [appState, isAuthenticated, needsEmailVerification, storageScope]);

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

  // Hydrate cloud workspaces once when verified Firebase user signs in
  useEffect(() => {
    if (!user || (!user.isAnonymous && !isEmailVerified) || hydratedUidRef.current === user.uid) return;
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

  // Debounced cloud sync of active workspace when signed into verified Firebase account
  useEffect(() => {
    if (!user || (!user.isAnonymous && !isEmailVerified)) return;
    const isUntouchedStarter =
      activeProfile.id === CLEAN_STARTER_PROFILE_ID &&
      !activeProfile.rawProblem &&
      !activeProfile.targetDeadline &&
      !activeProfile.targetRole &&
      !activeProfile.currentRole &&
      activeProfile.skills.length === 0 &&
      activeProfile.tasks.length === 0 &&
      (activeProfile.projects?.length || 0) === 0 &&
      activeProfile.brainDumpHistory.length === 0 &&
      activeProfile.tracker.rows.length === 0 &&
      (activeProfile.assistantHistory?.length || 0) === 0 &&
      (activeProfile.careerProfileHub?.documents?.length || 0) === 0 &&
      (activeProfile.careerProfileHub?.tailoredResumes?.length || 0) === 0 &&
      !activeProfile.careerProfileHub?.details?.headline &&
      !activeProfile.careerProfileHub?.details?.summary &&
      !activeProfile.careerProfileHub?.details?.shortBio &&
      !activeProfile.careerProfileHub?.details?.profilePhotoUrl &&
      !activeProfile.savedPortfolio;
    if (isUntouchedStarter) return;
    const payloadHash = `${user.uid}:${activeProfile.id}:${activeProfile.updatedAt}:${activeProfile.targetDeadline}:${activeProfile.tasks.length}:${activeProfile.projects?.length || 0}:${activeProfile.completedLessonIds?.length || 0}:${activeProfile.assistantHistory?.length || 0}:${activeProfile.careerProfileHub?.documents?.length || 0}:${activeProfile.careerProfileHub?.tailoredResumes?.length || 0}:${activeProfile.careerProfileHub?.details?.profilePhotoUrl ? 1 : 0}:${activeProfile.careerProfileHub?.details?.shortBio?.length || 0}:${activeProfile.savedPortfolio ? 1 : 0}`;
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

  // Apply active profile's dark mode, accent theme, and mobile status-bar color
  useEffect(() => {
    const root = document.documentElement;
    const isDark = activeProfile.preferences.colorMode === 'dark';
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', activeProfile.preferences.accentTheme);
    root.setAttribute('data-ui-style', activeProfile.preferences.uiDesignStyle || 'neomorphism');
    const themeColor = isDark ? '#0B0F19' : '#f8fafc';
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', themeColor);
    });
  }, [
    activeProfile.preferences.colorMode,
    activeProfile.preferences.accentTheme,
    activeProfile.preferences.uiDesignStyle,
  ]);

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

      const matched = visibleNavItems.find((n) => n.shortcut === e.key);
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
  }, [isPro, wizardOpen, settingsOpen, authRoute, visibleNavItems, navigateToView]);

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

  const handleRenameProfile = (id: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    setAppState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === id ? { ...p, name: trimmed, updatedAt: new Date().toISOString() } : p
      ),
    }));
    showToast(`Renamed workspace to "${trimmed}"`);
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

  const handleSelectUiStyle = (nextStyle: UiDesignStyle) => {
    updateActiveProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        uiDesignStyle: nextStyle,
        uiDesignStyleCustomized: true,
      },
      updatedAt: new Date().toISOString(),
    }));
    const label = UI_DESIGN_STYLE_META[nextStyle]?.name || nextStyle;
    showToast(`UI style switched to ${label}`);
  };

  const handleSelectAccentTheme = (nextAccent: AccentTheme) => {
    updateActiveProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        accentTheme: nextAccent,
      },
      updatedAt: new Date().toISOString(),
    }));
    showToast(`Accent color switched to ${ACCENT_META[nextAccent].label}`);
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
      setNavTrail((prev) => {
        if (prev.stack[prev.cursor] === 'projects') return prev;
        const trimmed = prev.stack.slice(0, prev.cursor + 1);
        const nextStack = [...trimmed, 'projects' as WorkspaceView].slice(-40);
        return { stack: nextStack, cursor: nextStack.length - 1 };
      });
      if (typeof window !== 'undefined' && window.location.pathname !== '/projects') {
        window.history.pushState({ view: 'projects' }, '', '/projects');
      }
    },
    []
  );

  const handleOpenCourseLesson = useCallback(
    (courseId: string, lessonId?: string) => {
      setFocusedCourseTarget({ courseId, lessonId, seq: Date.now() });
      navigateToView('courses');
    },
    [navigateToView]
  );

  const handleCreateCourseForTopic = useCallback(
    (topicTitle: string, goalNote?: string) => {
      setFocusedCourseTarget({
        createTopic: topicTitle,
        createGoal: goalNote,
        seq: Date.now(),
      });
      navigateToView('courses');
    },
    [navigateToView]
  );

  const handleOpenSecurityLab = useCallback(
    (chapterId?: string) => {
      setFocusedSecurityChapterId(chapterId || null);
      navigateToView('well-kept-secrets');
    },
    [navigateToView]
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

  // ==================== PUBLIC SHAREABLE RESUME / PORTFOLIO (/s/:slug) ====================
  const publicShareMatch =
    typeof window !== 'undefined'
      ? window.location.pathname.match(/^\/s\/([a-z0-9][a-z0-9-]{2,47})\/?$/i)
      : null;
  if (publicShareMatch) {
    const shareSlug = publicShareMatch[1].toLowerCase();
    return (
      <PublicSharePage
        slug={shareSlug}
        onBackHome={() => {
          window.history.pushState({}, '', '/');
          window.location.href = '/';
        }}
      />
    );
  }

  // ==================== AUTH SESSION HYDRATION SCREEN ====================
  if (!authReady) {
    return (
      <AppLayout variant="public">
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-4 sm:px-6 lg:px-8">
          <BrandLogo layout="horizontal" size="md" />
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin accent-text" />
            <span>Restoring your session…</span>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ==================== REQUIRED LOGIN / SIGNUP / VERIFY / RESET ENTRY GATE ====================
  if (!isAuthenticated || needsEmailVerification || authRoute) {
    const effectiveAuthMode: AuthPageMode = authRoute || 'login';
    return (
      <AuthPage
        initialMode={effectiveAuthMode}
        onModeChange={(nextMode) => navigateToAuth(nextMode)}
        onSuccess={() => {
          showToast('Signed in successfully');
          navigateToView(activeView);
        }}
        onBackToApp={
          isAuthenticated && !needsEmailVerification ? () => navigateToView(activeView) : undefined
        }
      />
    );
  }

  // ==================== OWNER-ONLY SEPARATE ADMIN APPLICATION (/admin, /admin-app) ====================
  if (adminAppRoute && isAppOwner) {
    return (
      <AppLayout variant="public">
        <Suspense fallback={<PageLoader />}>
          <SeparateAdminApp
            onBackToApp={() => navigateToView(activeView)}
            onOpenAdminPortal={navigateToAdminPortal}
            ownerEmail={user?.email}
          />
        </Suspense>
      </AppLayout>
    );
  }

  // ==================== OWNER-ONLY SEPARATE ADMIN PORTAL (/admin-portal) ====================
  if (adminPortalRoute && isAppOwner) {
    return (
      <AppLayout variant="public">
        <Suspense fallback={<PageLoader />}>
          <SeparateAdminPortal
            onBackToApp={() => navigateToView(activeView)}
            onOpenSystemMonitor={navigateToAdminApp}
          />
        </Suspense>
      </AppLayout>
    );
  }

  const completedTasks = activeProfile.tasks.filter((t) => t.completed).length;
  const nextSuggestedView = NEXT_VIEW_MAP[activeView];

  const handleJobHandoff = (job: TrackedJobItem, target: JobHandoffTarget) => {
    const descParts = [
      `Role: ${job.title}`,
      job.company ? `Company: ${job.company}` : '',
      job.location ? `Location: ${job.location}${job.workMode ? ` (${job.workMode})` : ''}` : '',
      job.salary ? `Compensation: ${job.salary}` : '',
      job.requiredSkills?.length ? `Key Skills: ${job.requiredSkills.join(', ')}` : '',
      job.descriptionSnippet ? `\nDescription:\n${job.descriptionSnippet}` : '',
      job.emailSubject ? `\nAlert Subject: ${job.emailSubject}` : '',
      job.notes ? `\nTracker Notes: ${job.notes}` : '',
    ].filter(Boolean);

    const payload: JobHandoffPayload = {
      seq: Date.now(),
      target,
      jobId: job.id,
      title: job.title,
      company: job.company,
      location: job.location || '',
      source: job.source,
      salary: job.salary,
      url: job.url,
      requiredSkills: job.requiredSkills || [],
      descriptionText: descParts.join('\n'),
      recruiterName: job.recruiterName,
    };

    setJobHandoff(payload);
    if (target === 'tailor-resume') {
      navigateToView('profile');
      showToast(`Loaded "${job.title}" into AI Tailored Resume Builder.`, 'success');
    } else if (target === 'ats-scan') {
      navigateToView('ats');
      showToast(`Loaded "${job.title}" into ATS Scanner.`, 'success');
    } else if (target === 'outreach') {
      navigateToView('ats');
      showToast(`Loaded "${job.title}" into Outreach Studio.`, 'success');
    } else {
      navigateToView('interview');
      showToast(`Loaded "${job.title}" into Live Scenario Mock Interview.`, 'success');
    }
  };
  const gatedFeatureKey = GATED_VIEW_FEATURE_MAP[activeView];
  const activeFeatureAccess = gatedFeatureKey
    ? checkFeatureAccess(gatedFeatureKey)
    : { allowed: true };
  const projectDocsAccess = checkFeatureAccess('project-docs');

  const sidebarNode = (
    <aside
      data-app-sidebar="true"
      className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] sticky top-[var(--edge-breathe-y)] h-[calc(100dvh-2*var(--edge-breathe-y))] transition-all duration-200 ${
        sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-[268px] 2xl:w-72'
      }`}
    >
      {/* Brand + Collapse Toggle */}
      <div
        className={`h-14 flex items-center border-b border-slate-200 dark:border-slate-800 ${
          sidebarCollapsed ? 'justify-center gap-1 px-1.5' : 'justify-between gap-1.5 px-3'
        }`}
      >
        {sidebarCollapsed ? (
          <BrandLogo
            layout="icon-only"
            size="sm"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToView('overview');
            }}
          />
        ) : (
          <BrandLogo
            layout="horizontal"
            size="sm"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToView('overview');
            }}
          />
        )}
        <button
          type="button"
          onClick={() => {
            userToggledSidebarRef.current = true;
            setSidebarCollapsed((c) => !c);
          }}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg transition-colors shrink-0"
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
          {!sidebarCollapsed && focusMode !== 'all' && (
            <div className="mx-1 px-2.5 py-1.5 rounded-lg bg-slate-100/90 dark:bg-slate-800/70 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {showAllNavInFocus ? 'All tools' : `Focus: ${FOCUS_MODES[focusMode].shortLabel}`}
              </span>
              <button
                type="button"
                onClick={() => setShowAllNavInFocus((prev) => !prev)}
                className="font-semibold accent-text hover:underline shrink-0"
              >
                {showAllNavInFocus ? 'Focus' : 'Show all'}
              </button>
            </div>
          )}
          {sidebarNavGroups.map((group) => {
            const items = sidebarNavItems.filter((i) => i.group === group.id);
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
                    title={sidebarCollapsed ? 'Project File & SDLC Docs (.zip)' : undefined}
                    onClick={() => setDocsOpen(true)}
                    className={`w-full flex items-center ${
                      sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                    } py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap text-left text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <FolderOpen className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      {!sidebarCollapsed && <span className="truncate">Project File &amp; Docs</span>}
                    </span>
                    {!sidebarCollapsed && !projectDocsAccess.allowed && (
                      <Lock className="w-3 h-3 text-amber-500 shrink-0 ml-1" />
                    )}
                  </button>
                )}
                {isAppOwner && group.id === 'system' && (
                  <>
                    <button
                      type="button"
                      title={sidebarCollapsed ? 'Separate Admin Application (/admin)' : undefined}
                      onClick={navigateToAdminApp}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                      } py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap text-left text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ShieldCheck className="w-4 h-4 shrink-0 text-indigo-500" />
                        {!sidebarCollapsed && <span className="truncate">Admin Application</span>}
                      </span>
                    </button>
                    <button
                      type="button"
                      title={sidebarCollapsed ? 'Separate Admin Portal (/admin-portal)' : undefined}
                      onClick={navigateToAdminPortal}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                      } py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap text-left text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <KeyRound className="w-4 h-4 shrink-0 text-indigo-500" />
                        {!sidebarCollapsed && <span className="truncate">Admin Portal</span>}
                      </span>
                    </button>
                  </>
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
  );

  const headerNode = (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/92 dark:bg-[#111827]/92 backdrop-blur-md">
      <div className="landscape-compact-header h-[var(--mobile-header-h)] sm:h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-3 w-full">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-slate-900 rounded-xl active:bg-slate-100 dark:active:bg-slate-800 shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <HeaderPageNavigator
            currentView={activeView}
            orderedViews={orderedViews}
            historyStack={navTrail.stack}
            historyCursor={navTrail.cursor}
            backTarget={backTarget}
            forwardTarget={forwardTarget}
            onBackOrPrev={navigateBackOrPrev}
            onForwardOrNext={navigateForwardOrNext}
            onSelectView={navigateToView}
          />

          <div className="flex items-center gap-2 text-sm min-w-0 flex-1 overflow-hidden">
            {activeView === 'overview' ? (
              <>
                <span className="hidden md:inline-flex lg:hidden items-center">
                  <BrandLogo
                    layout="horizontal"
                    size="sm"
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToView('overview');
                    }}
                  />
                </span>
                <span className="inline-flex md:hidden items-center gap-1.5 min-w-0">
                  <BrandLogo
                    layout="icon-only"
                    size="sm"
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToView('overview');
                    }}
                  />
                  <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                    PathFinder
                  </span>
                </span>
              </>
            ) : (
              <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100 lg:hidden whitespace-nowrap truncate">
                {VIEW_META[activeView].shortLabel}
              </span>
            )}
            <span className="hidden lg:inline font-semibold text-slate-900 dark:text-slate-100 truncate">
              {VIEW_META[activeView].label}
            </span>
          </div>
        </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
            {/* Quick Google Workspace Drawer Trigger */}
            <button
              type="button"
              onClick={() => setWorkspaceDrawerOpen(true)}
              aria-label="Open Workspace Quick Drawer"
              title="Quick Tasks, Notes, Meet & Chat"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Mail className="w-3.5 h-3.5 accent-text shrink-0" />
              <span className="hidden lg:inline">Workspace Drawer</span>
            </button>

            {/* Plans / Free vs Pro Badge (XL desktop; mobile & compact laptop live in Bottom Sheet / Switcher) */}
            {(platformConfig?.showPricingInApp ?? true) && (
              <button
                type="button"
                onClick={() => setPricingModalOpen(true)}
                className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 whitespace-nowrap shrink-0"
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

            {/* Top-Bar Cross-Device PWA Install & Phone QR Button */}
            <div className="hidden xl:flex shrink-0">
              <PWAInstallButton compact externalOpenTrigger={installGuideTrigger} />
            </div>

            {/* Guided / Pro Toggle (XL desktop; available inside Workspace Switcher on smaller widths) */}
            <div
              role="group"
              aria-label="Experience mode"
              className="hidden xl:inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shrink-0"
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

            <UiStyleQuickSwitcher
              uiDesignStyle={activeProfile.preferences.uiDesignStyle || 'neomorphism'}
              colorMode={activeProfile.preferences.colorMode}
              accentTheme={activeProfile.preferences.accentTheme}
              onSelectStyle={handleSelectUiStyle}
              onSelectAccentTheme={handleSelectAccentTheme}
              onToggleColorMode={handleToggleColorMode}
              onOpenFullSettings={() => setSettingsOpen(true)}
              externalOpenTrigger={styleSwitcherTrigger}
            />

            <ProfileSwitcher
              profiles={appState.profiles}
              activeProfile={activeProfile}
              onSelectProfile={handleSelectProfile}
              onRenameProfile={handleRenameProfile}
              onDeleteProfile={handleDeleteProfile}
              onSetExperienceLevel={handleSetExperienceLevel}
              onOpenWizard={() => setWizardOpen(true)}
              onOpenSettings={() => setSettingsOpen(true)}
              onToggleColorMode={handleToggleColorMode}
              onExportJson={handleExportJson}
              onExportMarkdown={handleExportMarkdown}
              onImportJson={handleImportJson}
            />

            {/* Account / Login & Signup Controls */}
            {isAuthenticated ? (
              <div className="hidden lg:flex items-center gap-1.5 pl-1.5 border-l border-slate-200 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateToView('profile')}
                  title={`${authBadgeLabel} — Open User Profile`}
                  className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap transition-colors"
                >
                  {activeProfile.careerProfileHub?.details?.profilePhotoUrl || user?.photoURL ? (
                    <img
                      src={activeProfile.careerProfileHub?.details?.profilePhotoUrl || user?.photoURL || ''}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                    />
                  ) : cloudSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin accent-text shrink-0" />
                  ) : user ? (
                    <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <UserCircle2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <span className="max-w-[96px] truncate">{displayName}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigateToAuth('login');
                    showToast('Signed out');
                  }}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-slate-800">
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
      </div>
    </header>
  );

  const topBannerNode =
    !isPro && !guideDismissed && activeView !== 'overview' && activeView !== 'admin' ? (
      <div className="px-4 sm:px-6 lg:px-8 pt-4 w-full">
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
    ) : null;

  return (
    <AppLayout
      variant="workspace"
      sidebar={sidebarNode}
      header={headerNode}
      topBanner={topBannerNode}
      mainContainerProps={gestureHandlers}
      overlays={
        <>
          <MobileBottomSheet
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
            navGroups={visibleNavGroups}
            navItems={visibleNavItems.map((item) => {
              const fKey = GATED_VIEW_FEATURE_MAP[item.id];
              const fAccess = fKey ? checkFeatureAccess(fKey) : { allowed: true };
              return {
                id: item.id,
                group: item.group,
                label: item.label,
                shortLabel: item.shortLabel,
                icon: item.icon,
                locked: !fAccess.allowed,
              };
            })}
            activeView={activeView}
            onNavigateView={navigateToView}
            onNavigateAdminApp={navigateToAdminApp}
            onNavigateAdminPortal={navigateToAdminPortal}
            profiles={appState.profiles}
            activeProfile={activeProfile}
            onSelectProfile={handleSelectProfile}
            onOpenWizard={() => setWizardOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleColorMode={handleToggleColorMode}
            onSetExperienceLevel={handleSetExperienceLevel}
            onOpenPricing={() => setPricingModalOpen(true)}
            onOpenInstallGuide={() => setInstallGuideTrigger((n) => n + 1)}
            onOpenStyleStudio={() => setStyleSwitcherTrigger((n) => n + 1)}
            onOpenProjectDocs={() => setDocsOpen(true)}
            projectDocsLocked={!projectDocsAccess.allowed}
            showPricing={platformConfig?.showPricingInApp ?? true}
            tierLabel={
              entitlement?.tier === 'enterprise'
                ? 'Enterprise'
                : entitlement?.tier === 'pro'
                  ? 'Pro'
                  : platformConfig?.launchMode === 'free-beta'
                    ? 'Free Beta'
                    : 'Plans'
            }
            displayName={displayName}
            profilePhotoUrl={
              activeProfile.careerProfileHub?.details?.profilePhotoUrl || user?.photoURL || ''
            }
            isCloudUser={Boolean(user)}
            isAppOwner={isAppOwner}
            isInstalled={isInstalled}
            onLogout={async () => {
              await logout();
              navigateToAuth('login');
              showToast('Signed out');
            }}
          />

          {toast && (
            <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px)+var(--edge-breathe-y))] md:bottom-[calc(1.25rem+var(--edge-breathe-y))] left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm">
              <div
                className={`px-4 py-2.5 rounded-xl border shadow-md text-xs font-medium ${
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

          <SwipeGestureEdgeOverlay
            swipePreview={swipePreview}
            backTarget={backTarget}
            forwardTarget={forwardTarget}
          />

          {/* Mobile Portrait Bottom Tab Bar (Automatically hidden on tablets, desktops & short landscape) */}
          <nav
            aria-label="Mobile quick navigation"
            className="portrait-bottom-nav fixed bottom-0 inset-x-0 z-30 bg-white/92 dark:bg-[#111827]/92 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe pl-safe pr-safe"
          >
            <div className="landscape-compact-tabbar h-[var(--mobile-tabbar-h)] grid grid-cols-5 items-stretch">
              {MOBILE_PRIMARY_VIEWS.map((viewId) => {
                const item = NAV_ITEMS.find((n) => n.id === viewId)!;
                const active = activeView === viewId;
                return (
                  <button
                    key={viewId}
                    type="button"
                    onClick={() => navigateToView(viewId)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold tracking-tight transition-transform active:scale-95 ${
                      active ? 'accent-text' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 inset-x-3 h-0.5 rounded-full accent-bg"
                      />
                    )}
                    <span className="[&>svg]:w-[18px] [&>svg]:h-[18px]">{item.icon}</span>
                    <span className="truncate max-w-full px-1">{item.shortLabel}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open all tools and settings"
                className={`relative min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold tracking-tight transition-transform active:scale-95 ${
                  !MOBILE_PRIMARY_VIEWS.includes(activeView)
                    ? 'accent-text'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {!MOBILE_PRIMARY_VIEWS.includes(activeView) && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 rounded-full accent-bg"
                  />
                )}
                <Menu className="w-[18px] h-[18px] shrink-0" />
                <span>Menu</span>
              </button>
            </div>
          </nav>

          {/* Modals & Drawers */}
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

          <PlansPricingModal onOpenSupport={handleOpenSupport} />

          <ProjectDocsModal
            open={docsOpen}
            onClose={() => setDocsOpen(false)}
            onShowToast={showToast}
            onOpenSupport={handleOpenSupport}
          />

          <WorkspaceQuickDrawer
            isOpen={workspaceDrawerOpen}
            onClose={() => setWorkspaceDrawerOpen(false)}
            profile={activeProfile}
            onUpdateProfile={updateActiveProfile}
            onNavigateWorkspaceHub={(tab) => {
              setWorkspaceHubInitialTab(tab);
              navigateToView('google-workspace');
            }}
            onNavigateView={navigateToView}
            onOpenPricingModal={() => setPricingModalOpen(true)}
            onShowToast={showToast}
          />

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
            assistantHistory={activeProfile.assistantHistory || []}
            onAddHistoryEntry={(entry: AssistantHistoryEntry) => {
              updateActiveProfile((prev) => ({
                ...prev,
                assistantHistory: [entry, ...(prev.assistantHistory || [])].slice(0, 120),
                updatedAt: new Date().toISOString(),
              }));
            }}
            onToggleKeepHistory={(id: string) => {
              updateActiveProfile((prev) => ({
                ...prev,
                assistantHistory: (prev.assistantHistory || []).map((item) =>
                  item.id === id ? { ...item, kept: !item.kept } : item
                ),
                updatedAt: new Date().toISOString(),
              }));
            }}
            onDeleteHistoryEntry={(id: string) => {
              updateActiveProfile((prev) => ({
                ...prev,
                assistantHistory: (prev.assistantHistory || []).filter((item) => item.id !== id),
                updatedAt: new Date().toISOString(),
              }));
            }}
            onClearHistoryChannel={(channel: 'ai-mode' | 'help', unkeptOnly: boolean) => {
              updateActiveProfile((prev) => ({
                ...prev,
                assistantHistory: (prev.assistantHistory || []).filter((item) => {
                  if (item.channel !== channel) return true;
                  return unkeptOnly ? item.kept : false;
                }),
                updatedAt: new Date().toISOString(),
              }));
            }}
          />
        </>
      }
    >
      {/* Dedicated Route Viewport (Fluid container gutters & vertical spacing per device viewport) */}
      <main
        className={`flex-1 min-w-0 px-4 sm:px-6 lg:px-8 ${
          isPro
            ? 'pt-4 sm:pt-6'
            : 'pt-4 sm:pt-7'
        } pb-[calc(var(--mobile-tabbar-h)+4.5rem+env(safe-area-inset-bottom,0px))] md:pb-20 w-full overflow-x-hidden`}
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
                  <>
                    <GoalFocusBar
                      focusMode={focusMode}
                      onChangeFocusMode={handleChangeFocusMode}
                      onNavigateView={navigateToView}
                    />
                    <OverviewDashboardView
                      profile={activeProfile}
                      allProfiles={appState.profiles}
                      onNavigateView={navigateToView}
                      onSelectProfile={handleSelectProfile}
                      onUpdateProfile={updateActiveProfile}
                      onOpenWizard={() => setWizardOpen(true)}
                      onRenameProfile={handleRenameProfile}
                      onDeleteProfile={handleDeleteProfile}
                      onOpenSettings={() => setSettingsOpen(true)}
                      onOpenProjectDocs={() => setDocsOpen(true)}
                      projectDocsLocked={!projectDocsAccess.allowed}
                    />
                  </>
                )}
                {activeView === 'profile' && (
                  <CareerProfileStudioView
                    profile={activeProfile}
                    accountDisplayName={displayName}
                    accountEmail={userEmail || ''}
                    accountPhotoUrl={user?.photoURL || ''}
                    onUpdateProfile={updateActiveProfile}
                    onShowToast={showToast}
                    jobHandoff={jobHandoff?.target === 'tailor-resume' ? jobHandoff : null}
                    onConsumeJobHandoff={() => setJobHandoff(null)}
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
                    onOpenCourseLesson={handleOpenCourseLesson}
                    onCreateCourseForTopic={handleCreateCourseForTopic}
                    onOpenSecurityLab={handleOpenSecurityLab}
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
                    initialCourseId={focusedCourseTarget?.courseId ?? null}
                    initialLessonId={focusedCourseTarget?.lessonId ?? null}
                    initialGeneratorTopic={focusedCourseTarget?.createTopic ?? null}
                    initialGeneratorGoal={focusedCourseTarget?.createGoal ?? null}
                    navigationSeq={focusedCourseTarget?.seq ?? 0}
                  />
                )}
                {activeView === 'well-kept-secrets' && (
                  <WellKeptSecretsView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    initialChapterId={focusedSecurityChapterId}
                    onNavigateToMindMap={() => navigateToView('mind-map')}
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
                    jobHandoff={
                      jobHandoff &&
                      (jobHandoff.target === 'ats-scan' || jobHandoff.target === 'outreach')
                        ? jobHandoff
                        : null
                    }
                    onConsumeJobHandoff={() => setJobHandoff(null)}
                  />
                )}
                {activeView === 'jobs' && (
                  <LinkedInNaukriHubView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                    onShowToast={showToast}
                    onHandoffJob={handleJobHandoff}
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
                    jobHandoff={jobHandoff?.target === 'interview' ? jobHandoff : null}
                    onConsumeJobHandoff={() => setJobHandoff(null)}
                  />
                )}
                {activeView === 'mindset' && (
                  <MindsetStudioView
                    profile={activeProfile}
                    onUpdateProfile={updateActiveProfile}
                  />
                )}
              </>
            )}
          </Suspense>

          <PageFooterNavigator
            currentView={activeView}
            orderedViews={orderedViews}
            backTarget={backTarget}
            forwardTarget={forwardTarget}
            onBackOrPrev={navigateBackOrPrev}
            onForwardOrNext={navigateForwardOrNext}
          />
        </main>
    </AppLayout>
  );
}
