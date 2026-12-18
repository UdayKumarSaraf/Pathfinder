import { AppState, CareerProfileHubState, WorkspaceProfile } from '../types';
import { createSampleProfile } from '../data/sampleProfile';

const STORAGE_KEY_PREFIX = 'pathfinder_studio_state_v2';
export const CLEAN_STARTER_PROFILE_ID = 'personal-workspace-starter';

export function createEmptyCareerProfileHub(ownerName?: string): CareerProfileHubState {
  return {
    details: {
      profilePhotoUrl: '',
      fullName: ownerName?.trim() || '',
      preferredName: '',
      pronouns: '',
      headline: '',
      email: '',
      phone: '',
      location: '',
      timezone: '',
      nationality: '',
      dateOfBirth: '',
      personalInterests: [],
      shortBio: '',
      characterizationTraits: [],
      linkedinUrl: '',
      githubUrl: '',
      portfolioUrl: '',
      socialUrl: '',
      currentRole: '',
      desiredRole: '',
      industry: '',
      seniorityLevel: '',
      yearsExperience: '',
      workMode: 'flexible',
      targetLocations: '',
      workAuthorization: '',
      noticePeriod: '',
      expectedCompensation: '',
      summary: '',
      skills: [],
      certifications: [],
      languages: [],
      experiences: [],
      education: [],
    },
    documents: [],
    lastOptimization: null,
    optimizationHistory: [],
    tailoredResumes: [],
    linkedInChecklist: {},
    linkedInAssets: { posts: [] },
    futureSkillsReport: null,
    interlinkSettings: {
      autoSyncEnabled: true,
      syncProfileFields: true,
      dismissedSuggestionIds: [],
    },
  };
}

function getScopedStorageKey(scope?: string | null): string {
  const safeScope = scope ? scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) : 'guest';
  return `${STORAGE_KEY_PREFIX}_${safeScope}`;
}

export function createCleanStarterProfile(ownerName?: string): WorkspaceProfile {
  const now = new Date().toISOString();
  const cleanName = ownerName?.trim() ? `${ownerName.trim()}'s Workspace` : 'My Workspace';
  return {
    id: CLEAN_STARTER_PROFILE_ID,
    name: cleanName,
    domain: 'career',
    rawProblem: '',
    refinedProblemStatement: '',
    background: '',
    currentRole: '',
    targetRole: '',
    yearsExperience: '',
    skills: [],
    constraints: '',
    targetDeadline: '',
    createdAt: now,
    updatedAt: now,
    preferences: {
      coachTone: 'strategist',
      prioritizationFramework: 'impact-speed',
      experienceLevel: 'beginner',
      accentTheme: 'coral',
      colorMode: 'light',
      uiDesignStyle: 'neomorphism',
      uiDesignStyleCustomized: false,
      defaultView: 'overview',
      impactWeight: 3,
      speedWeight: 2,
    },
    blindSpots: [],
    tasks: [],
    mindMapNodes: [],
    roadmapPhases: [],
    tracker: {
      title: 'Execution Tracker',
      columns: [
        { key: 'item', label: 'Item / Role', type: 'text' },
        { key: 'category', label: 'Channel / Area', type: 'text' },
        { key: 'status', label: 'Status', type: 'status' },
        { key: 'nextStep', label: 'Next Step', type: 'text' },
      ],
      rows: [],
    },
    brainDumpHistory: [],
    atsVault: null,
    savedResumeText: '',
    savedRepoKit: null,
    savedPortfolio: null,
    projects: [],
    customCourses: [],
    completedLessonIds: [],
    lessonNotes: {},
    interviewReports: [],
    customRoadmapMeta: null,
    assistantHistory: [],
    careerProfileHub: createEmptyCareerProfileHub(ownerName),
    mindset: {
      affirmations: [],
      visualizationTitle: '',
      visualizationMilestone: '',
      visualizationScript: '',
      visualizationFavorite: false,
      savedVisualizations: [],
      calmResetScript: '',
      preferredPreset: 'ambient-pad',
      preferredLanguage: 'en-US',
      scriptLanguage: 'en-US',
      preferredVoice: 'Kore',
      speakingRate: 0.9,
      voiceVolume: 0.9,
      ambienceVolume: 0.35,
      sessionMinutes: 3,
    },
  };
}

function normalizeDefaultView(view: unknown): WorkspaceProfile['preferences']['defaultView'] {
  if (view === 'launchpad') return 'ats';
  const valid = new Set([
    'overview',
    'profile',
    'brain-dump',
    'matrix',
    'mind-map',
    'roadmap',
    'daily-focus',
    'courses',
    'well-kept-secrets',
    'projects',
    'portfolio',
    'ats',
    'google-workspace',
    'interview',
    'mindset',
    'admin',
  ]);
  if (typeof view === 'string' && valid.has(view)) {
    return view as WorkspaceProfile['preferences']['defaultView'];
  }
  return 'overview';
}

function normalizeProfile(raw: WorkspaceProfile): WorkspaceProfile {
  const sample = createSampleProfile();
  const isSample = raw.id === sample.id;

  // Enrich sample mind map nodes and roadmap milestones with priority metadata if missing
  const sampleNodeMap = isSample
    ? new Map(sample.mindMapNodes.map((n) => [n.id, n]))
    : null;
  const sampleMilestoneMap = isSample
    ? new Map(
        sample.roadmapPhases.flatMap((ph) => ph.milestones.map((m) => [m.id, m]))
      )
    : null;

  const stripExternalRoadmapUrl = (url?: string) =>
    url && /roadmap/i.test(url) ? undefined : url;

  const enrichedMindMapNodes = Array.isArray(raw.mindMapNodes)
    ? raw.mindMapNodes.map((n) => {
        const cleanedNode = {
          ...n,
          label: n.label.replace(/\s*\([^)]*roadmap[^)]*\)/gi, '').trim(),
          sourceUrl: stripExternalRoadmapUrl(n.sourceUrl),
        };
        if (!sampleNodeMap || cleanedNode.importance) return cleanedNode;
        const match = sampleNodeMap.get(cleanedNode.id);
        if (!match) return cleanedNode;
        return {
          ...cleanedNode,
          importance: match.importance,
          whyImportant: cleanedNode.whyImportant ?? match.whyImportant,
        };
      })
    : isSample
      ? sample.mindMapNodes
      : [];

  const enrichedRoadmapPhases = Array.isArray(raw.roadmapPhases)
    ? raw.roadmapPhases.map((ph) => ({
        ...ph,
        milestones: (ph.milestones || []).map((m) => {
          const cleaned = {
            ...m,
            sourceUrl: stripExternalRoadmapUrl(m.sourceUrl),
          };
          if (!sampleMilestoneMap || cleaned.importance) return cleaned;
          const match = sampleMilestoneMap.get(cleaned.id);
          if (!match) return cleaned;
          return {
            ...cleaned,
            importance: match.importance,
            whyImportant: cleaned.whyImportant ?? match.whyImportant,
          };
        }),
      }))
    : isSample
      ? sample.roadmapPhases
      : [];

  const isOldSample = isSample && !raw.atsVault;
  if (isOldSample) {
    // Seamlessly enrich an older cached sample profile with new defaults while preserving user edits
    return {
      ...sample,
      ...raw,
      currentRole: raw.currentRole || sample.currentRole,
      targetRole: raw.targetRole || sample.targetRole,
      yearsExperience: raw.yearsExperience || sample.yearsExperience,
      skills: Array.isArray(raw.skills) && raw.skills.length > 0 ? raw.skills : sample.skills,
      constraints: raw.constraints || sample.constraints,
      preferences: {
        ...sample.preferences,
        ...raw.preferences,
        defaultView: normalizeDefaultView(raw.preferences?.defaultView),
        accentTheme: raw.preferences?.uiDesignStyleCustomized
          ? raw.preferences?.accentTheme || 'coral'
          : raw.preferences?.accentTheme && raw.preferences.accentTheme !== 'indigo'
            ? raw.preferences.accentTheme
            : 'coral',
        uiDesignStyle: raw.preferences?.uiDesignStyleCustomized
          ? raw.preferences?.uiDesignStyle || 'neomorphism'
          : 'neomorphism',
        uiDesignStyleCustomized: Boolean(raw.preferences?.uiDesignStyleCustomized),
        experienceLevel: raw.preferences?.experienceLevel || 'beginner',
        impactWeight: raw.preferences?.impactWeight ?? 3,
        speedWeight: raw.preferences?.speedWeight ?? 2,
      },
      tasks: (raw.tasks || []).map((t) => ({
        ...t,
        impact: t.impact <= 5 ? t.impact * 2 : t.impact,
        speed: t.speed <= 5 ? t.speed * 2 : t.speed,
      })),
      mindMapNodes: enrichedMindMapNodes,
      roadmapPhases: enrichedRoadmapPhases,
      customRoadmapMeta: raw.customRoadmapMeta ?? sample.customRoadmapMeta ?? null,
      atsVault: raw.atsVault ?? sample.atsVault,
      savedResumeText: raw.savedResumeText ?? sample.savedResumeText,
      projects: Array.isArray(raw.projects) ? raw.projects : [],
      customCourses: Array.isArray(raw.customCourses) ? raw.customCourses : [],
      completedLessonIds: Array.isArray(raw.completedLessonIds) ? raw.completedLessonIds : [],
      lessonNotes: raw.lessonNotes && typeof raw.lessonNotes === 'object' ? raw.lessonNotes : {},
      interviewReports: Array.isArray(raw.interviewReports) && raw.interviewReports.length > 0
        ? raw.interviewReports
        : sample.interviewReports,
      assistantHistory: Array.isArray(raw.assistantHistory) ? raw.assistantHistory : [],
      mindset: raw.mindset ?? sample.mindset,
    };
  }

  // Scrub legacy pre-seeded starter placeholders on untouched clean-starter workspaces
  const isUntouchedStarter =
    raw.id === CLEAN_STARTER_PROFILE_ID &&
    !raw.rawProblem &&
    (raw.tasks || []).length === 0 &&
    (raw.projects || []).length === 0 &&
    (raw.brainDumpHistory || []).length === 0 &&
    (raw.interviewReports || []).length === 0 &&
    (raw.tracker?.rows || []).length === 0;

  const cleanedMindMapNodes =
    isUntouchedStarter &&
    enrichedMindMapNodes.length === 1 &&
    enrichedMindMapNodes[0].id === 'root_starter'
      ? []
      : enrichedMindMapNodes;

  const cleanedRoadmapPhases =
    isUntouchedStarter &&
    enrichedRoadmapPhases.length === 1 &&
    enrichedRoadmapPhases[0].id === 'phase_starter_1' &&
    enrichedRoadmapPhases[0].milestones.every((m) => m.id === 'ms_starter_1' && !m.completed)
      ? []
      : enrichedRoadmapPhases;

  const defaultLegacyStatement =
    'Define your target role, project, or learning goal to generate a tailored roadmap, mind map, and daily execution plan.';
  const cleanedStatement =
    isUntouchedStarter && raw.refinedProblemStatement === defaultLegacyStatement
      ? ''
      : raw.refinedProblemStatement || '';

  const rawAffirmations = raw.mindset?.affirmations || [];
  const hasOnlyLegacyStarterAffirmations =
    isUntouchedStarter &&
    rawAffirmations.length > 0 &&
    rawAffirmations.every((a) => a.id === 'aff_starter_1' || a.id === 'aff_starter_2');

  const cleanedMindset =
    raw.mindset && !hasOnlyLegacyStarterAffirmations
      ? raw.mindset
      : isSample
        ? sample.mindset
        : {
            affirmations: [],
            visualizationTitle: '',
            visualizationMilestone: '',
            visualizationScript: '',
            visualizationFavorite: false,
            savedVisualizations: [],
            calmResetScript: '',
            preferredPreset: raw.mindset?.preferredPreset || 'ambient-pad',
            preferredLanguage: raw.mindset?.preferredLanguage || 'en-US',
            scriptLanguage: raw.mindset?.scriptLanguage || 'en-US',
            preferredVoice: raw.mindset?.preferredVoice || 'Kore',
            speakingRate: raw.mindset?.speakingRate ?? 0.9,
            voiceVolume: raw.mindset?.voiceVolume ?? 0.9,
            ambienceVolume: raw.mindset?.ambienceVolume ?? 0.35,
            sessionMinutes: raw.mindset?.sessionMinutes ?? 3,
          };

  const cleanedTargetDeadline =
    isUntouchedStarter && raw.targetDeadline === '4 weeks'
      ? ''
      : typeof raw.targetDeadline === 'string'
        ? raw.targetDeadline
        : '';

  const emptyHub = createEmptyCareerProfileHub();
  const normalizedCareerHub: CareerProfileHubState = raw.careerProfileHub
    ? {
        details: {
          ...emptyHub.details,
          ...(raw.careerProfileHub.details || {}),
          personalInterests: Array.isArray(raw.careerProfileHub.details?.personalInterests)
            ? raw.careerProfileHub.details.personalInterests
            : [],
          characterizationTraits: Array.isArray(raw.careerProfileHub.details?.characterizationTraits)
            ? raw.careerProfileHub.details.characterizationTraits
            : [],
          skills: Array.isArray(raw.careerProfileHub.details?.skills)
            ? raw.careerProfileHub.details.skills
            : [],
          certifications: Array.isArray(raw.careerProfileHub.details?.certifications)
            ? raw.careerProfileHub.details.certifications
            : [],
          languages: Array.isArray(raw.careerProfileHub.details?.languages)
            ? raw.careerProfileHub.details.languages
            : [],
          experiences: Array.isArray(raw.careerProfileHub.details?.experiences)
            ? raw.careerProfileHub.details.experiences
            : [],
          education: Array.isArray(raw.careerProfileHub.details?.education)
            ? raw.careerProfileHub.details.education
            : [],
        },
        documents: Array.isArray(raw.careerProfileHub.documents)
          ? raw.careerProfileHub.documents
          : [],
        lastOptimization: raw.careerProfileHub.lastOptimization ?? null,
        optimizationHistory: Array.isArray(raw.careerProfileHub.optimizationHistory)
          ? raw.careerProfileHub.optimizationHistory
          : [],
        tailoredResumes: Array.isArray(raw.careerProfileHub.tailoredResumes)
          ? raw.careerProfileHub.tailoredResumes
          : [],
        linkedInChecklist:
          raw.careerProfileHub.linkedInChecklist &&
          typeof raw.careerProfileHub.linkedInChecklist === 'object'
            ? raw.careerProfileHub.linkedInChecklist
            : {},
        linkedInAssets:
          raw.careerProfileHub.linkedInAssets &&
          typeof raw.careerProfileHub.linkedInAssets === 'object'
            ? {
                ...raw.careerProfileHub.linkedInAssets,
                posts: Array.isArray(raw.careerProfileHub.linkedInAssets.posts)
                  ? raw.careerProfileHub.linkedInAssets.posts
                  : [],
              }
            : { posts: [] },
        futureSkillsReport: raw.careerProfileHub.futureSkillsReport ?? null,
        interlinkSettings: {
          autoSyncEnabled:
            typeof raw.careerProfileHub.interlinkSettings?.autoSyncEnabled === 'boolean'
              ? raw.careerProfileHub.interlinkSettings.autoSyncEnabled
              : true,
          syncProfileFields:
            typeof raw.careerProfileHub.interlinkSettings?.syncProfileFields === 'boolean'
              ? raw.careerProfileHub.interlinkSettings.syncProfileFields
              : true,
          dismissedSuggestionIds: Array.isArray(
            raw.careerProfileHub.interlinkSettings?.dismissedSuggestionIds
          )
            ? raw.careerProfileHub.interlinkSettings.dismissedSuggestionIds
            : [],
          lastSyncedAt: raw.careerProfileHub.interlinkSettings?.lastSyncedAt,
        },
      }
    : emptyHub;

  const isEmptyLegacySample =
    /rpa to ai career sprint\s*\(sample\)/i.test(raw.name || '') &&
    (!Array.isArray(raw.tasks) || raw.tasks.length === 0) &&
    cleanedRoadmapPhases.length === 0 &&
    (!Array.isArray(raw.projects) || raw.projects.length === 0) &&
    !(raw.savedResumeText || '').trim() &&
    normalizedCareerHub.documents.length === 0;

  return {
    ...raw,
    name: isEmptyLegacySample ? 'My Career Workspace' : raw.name,
    refinedProblemStatement: cleanedStatement,
    targetDeadline: cleanedTargetDeadline,
    currentRole: raw.currentRole || '',
    targetRole: raw.targetRole || '',
    yearsExperience: raw.yearsExperience || '',
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    constraints: raw.constraints || raw.background || '',
    mindMapNodes: cleanedMindMapNodes,
    mindMapSources: Array.isArray(raw.mindMapSources) ? raw.mindMapSources : [],
    mindMapLastReport: raw.mindMapLastReport ?? null,
    roadmapPhases: cleanedRoadmapPhases,
    customRoadmapMeta: raw.customRoadmapMeta ?? (isSample ? sample.customRoadmapMeta ?? null : null),
    preferences: {
      coachTone: raw.preferences?.coachTone || 'strategist',
      prioritizationFramework: raw.preferences?.prioritizationFramework || 'impact-speed',
      experienceLevel: raw.preferences?.experienceLevel || 'beginner',
      accentTheme: raw.preferences?.uiDesignStyleCustomized
        ? raw.preferences?.accentTheme || 'coral'
        : raw.preferences?.accentTheme && raw.preferences.accentTheme !== 'indigo'
          ? raw.preferences.accentTheme
          : 'coral',
      colorMode: raw.preferences?.colorMode || 'light',
      uiDesignStyle: raw.preferences?.uiDesignStyleCustomized
        ? raw.preferences?.uiDesignStyle || 'neomorphism'
        : 'neomorphism',
      uiDesignStyleCustomized: Boolean(raw.preferences?.uiDesignStyleCustomized),
      defaultView: normalizeDefaultView(raw.preferences?.defaultView),
      impactWeight: raw.preferences?.impactWeight ?? 3,
      speedWeight: raw.preferences?.speedWeight ?? 2,
    },
    interviewReports: Array.isArray(raw.interviewReports) ? raw.interviewReports : [],
    atsVault: raw.atsVault ?? null,
    savedResumeText: raw.savedResumeText ?? '',
    savedRepoKit: raw.savedRepoKit ?? null,
    savedPortfolio: raw.savedPortfolio ?? null,
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    customCourses: Array.isArray(raw.customCourses) ? raw.customCourses : [],
    completedLessonIds: Array.isArray(raw.completedLessonIds) ? raw.completedLessonIds : [],
    completedSecretLessonIds: Array.isArray(raw.completedSecretLessonIds)
      ? raw.completedSecretLessonIds
      : [],
    lessonNotes: raw.lessonNotes && typeof raw.lessonNotes === 'object' ? raw.lessonNotes : {},
    assistantHistory: Array.isArray(raw.assistantHistory) ? raw.assistantHistory : [],
    careerProfileHub: normalizedCareerHub,
    mindset: cleanedMindset,
  };
}

export function loadAppState(scope?: string | null, ownerName?: string): AppState {
  const key = getScopedStorageKey(scope);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        const normalized = parsed.profiles.map(normalizeProfile);
        const activeExists = normalized.some((p: WorkspaceProfile) => p.id === parsed.activeProfileId);
        return {
          version: 2,
          activeProfileId: activeExists ? parsed.activeProfileId : normalized[0].id,
          profiles: normalized,
        };
      }
    }

  } catch (err) {
    console.warn('Failed to read PathFinder Studio state from localStorage:', err);
  }

  // Always start brand-new users and guests with a completely clean 0% workspace
  const starter = createCleanStarterProfile(ownerName);
  return {
    version: 2,
    activeProfileId: starter.id,
    profiles: [starter],
  };
}

export interface StorageDiagnostics {
  totalBytes: number;
  totalKb: number;
  cloudLimitKb: number;
  utilizationPct: number;
  status: 'healthy' | 'moderate' | 'heavy';
  largestSections: { label: string; kb: number }[];
}

export function getStorageDiagnostics(state: AppState): StorageDiagnostics {
  const serialized = JSON.stringify(state);
  const totalBytes = new Blob([serialized]).size;
  const totalKb = Math.round((totalBytes / 1024) * 10) / 10;
  // Firestore single document cap is ~1024 KB; keep comfortable 800 KB target budget
  const cloudLimitKb = 800;
  const utilizationPct = Math.min(100, Math.round((totalKb / cloudLimitKb) * 100));
  const status: StorageDiagnostics['status'] =
    utilizationPct >= 80 ? 'heavy' : utilizationPct >= 45 ? 'moderate' : 'healthy';

  const active = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
  const measureKb = (val: unknown) =>
    Math.round((new Blob([JSON.stringify(val ?? null)]).size / 1024) * 10) / 10;

  const largestSections = active
    ? [
        { label: 'Projects & Code Files', kb: measureKb(active.projects) },
        { label: 'Career Resumes & Drafts', kb: measureKb(active.careerProfileHub) },
        { label: 'Custom Courses & Notes', kb: measureKb({ c: active.customCourses, n: active.lessonNotes }) },
        { label: 'Interview Reports', kb: measureKb(active.interviewReports) },
        { label: 'Help / AI Mode History', kb: measureKb(active.assistantHistory) },
        { label: 'Mind Map & Roadmap', kb: measureKb({ m: active.mindMapNodes, r: active.roadmapPhases }) },
      ].sort((a, b) => b.kb - a.kb)
    : [];

  return {
    totalBytes,
    totalKb,
    cloudLimitKb,
    utilizationPct,
    status,
    largestSections,
  };
}

export function compactWorkspaceProfile(profile: WorkspaceProfile): WorkspaceProfile {
  return {
    ...profile,
    brainDumpHistory: (profile.brainDumpHistory || []).slice(0, 12),
    assistantHistory: (profile.assistantHistory || []).slice(0, 25),
    interviewReports: (profile.interviewReports || []).slice(0, 10),
    careerProfileHub: profile.careerProfileHub
      ? {
          ...profile.careerProfileHub,
          optimizationHistory: (profile.careerProfileHub.optimizationHistory || []).slice(0, 8),
          tailoredResumes: (profile.careerProfileHub.tailoredResumes || []).slice(0, 12),
          linkedInAssets: profile.careerProfileHub.linkedInAssets
            ? {
                ...profile.careerProfileHub.linkedInAssets,
                posts: (profile.careerProfileHub.linkedInAssets.posts || []).slice(0, 12),
              }
            : { posts: [] },
        }
      : undefined,
    updatedAt: new Date().toISOString(),
  };
}

export function saveAppState(state: AppState, scope?: string | null): void {
  const key = getScopedStorageKey(scope);
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch (err) {
    // Auto-compact large histories if browser storage hits QuotaExceededError
    try {
      const compacted: AppState = {
        ...state,
        profiles: state.profiles.map(compactWorkspaceProfile),
      };
      localStorage.setItem(key, JSON.stringify(compacted));
    } catch {
      console.warn('Failed to save PathFinder Studio state to localStorage:', err);
    }
  }
}

export function exportStateAsJson(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `pathfinder-studio-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedState(
  jsonText: string
): { ok: true; state: AppState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
      const validProfiles = parsed.profiles.filter(isValidProfile).map(normalizeProfile);
      if (validProfiles.length === 0) {
        return { ok: false, error: 'No valid PathFinder Studio workspaces found in JSON file.' };
      }
      const activeId = validProfiles.some((p: WorkspaceProfile) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : validProfiles[0].id;
      return {
        ok: true,
        state: {
          version: 2,
          activeProfileId: activeId,
          profiles: validProfiles,
        },
      };
    }

    if (isValidProfile(parsed)) {
      const norm = normalizeProfile(parsed);
      return {
        ok: true,
        state: {
          version: 2,
          activeProfileId: norm.id,
          profiles: [norm],
        },
      };
    }

    return {
      ok: false,
      error: 'Unrecognized JSON structure. Please select a PathFinder Studio export file.',
    };
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please verify the file contents.' };
  }
}

function isValidProfile(p: unknown): p is WorkspaceProfile {
  if (!p || typeof p !== 'object') return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.preferences === 'object' &&
    obj.preferences !== null &&
    Array.isArray(obj.tasks)
  );
}
