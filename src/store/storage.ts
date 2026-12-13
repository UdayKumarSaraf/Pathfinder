import { AppState, WorkspaceProfile } from '../types';
import { createSampleProfile } from '../data/sampleProfile';

const STORAGE_KEY = 'pathfinder_studio_state_v1';

function normalizeDefaultView(view: unknown): WorkspaceProfile['preferences']['defaultView'] {
  if (view === 'launchpad') return 'ats';
  const valid = new Set([
    'overview',
    'brain-dump',
    'matrix',
    'mind-map',
    'roadmap',
    'daily-focus',
    'courses',
    'projects',
    'portfolio',
    'ats',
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
      mindset: raw.mindset ?? sample.mindset,
    };
  }

  return {
    ...raw,
    currentRole: raw.currentRole || 'Software Engineer',
    targetRole: raw.targetRole || raw.name,
    yearsExperience: raw.yearsExperience || 'Not specified',
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    constraints: raw.constraints || raw.background || '',
    mindMapNodes: enrichedMindMapNodes,
    roadmapPhases: enrichedRoadmapPhases,
    customRoadmapMeta: raw.customRoadmapMeta ?? (isSample ? sample.customRoadmapMeta ?? null : null),
    preferences: {
      coachTone: raw.preferences?.coachTone || 'strategist',
      prioritizationFramework: raw.preferences?.prioritizationFramework || 'impact-speed',
      experienceLevel: raw.preferences?.experienceLevel || 'beginner',
      accentTheme: raw.preferences?.accentTheme || 'indigo',
      colorMode: raw.preferences?.colorMode || 'light',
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
    lessonNotes: raw.lessonNotes && typeof raw.lessonNotes === 'object' ? raw.lessonNotes : {},
    mindset:
      raw.mindset ??
      (isSample
        ? sample.mindset
        : {
            affirmations: [
              {
                id: 'aff_def_1',
                category: 'Experience',
                text: `My background as ${raw.currentRole || 'a builder'} gives me durable skills I can apply calmly under pressure.`,
                favorite: true,
              },
              {
                id: 'aff_def_2',
                category: 'Clarity',
                text: 'I can pause, take a slow breath, and communicate my ideas clearly without rushing.',
                favorite: false,
              },
              {
                id: 'aff_def_3',
                category: 'Momentum',
                text: `Focused daily execution moves me steadily toward ${raw.targetRole || raw.name}.`,
                favorite: false,
              },
            ],
            visualizationTitle: 'Steady Clarity Before Your Next Milestone',
            visualizationMilestone: `Showing up calm, prepared, and articulate for ${raw.targetRole || raw.name}`,
            visualizationScript:
              'Take a slow breath in for four counts, and exhale gently for six counts. Picture yourself arriving at your next milestone prepared, grounded, and unhurried. Hear yourself speaking clearly, pausing comfortably when needed, and trusting the work you have already done. Notice the calm confidence in your posture as you finish strong.',
            visualizationFavorite: false,
            savedVisualizations: [],
            calmResetScript:
              'Drop your shoulders and soften your jaw. Inhale slowly for four seconds, hold gently, and breathe out for six seconds. Remember: clarity beats speed. You have prepared for this moment, and you can answer one clear thought at a time. Take one more steady breath and begin.',
            preferredPreset: 'ambient-pad',
            speakingRate: 0.9,
            voiceVolume: 0.9,
            ambienceVolume: 0.35,
            sessionMinutes: 3,
          }),
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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

  const sample = createSampleProfile();
  return {
    version: 2,
    activeProfileId: sample.id,
    profiles: [sample],
  };
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save PathFinder Studio state to localStorage:', err);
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
