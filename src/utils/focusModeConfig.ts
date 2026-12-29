import { WorkspaceView } from '../types';

export type FocusGoalId = 'all' | 'job-hunt' | 'upskill' | 'interview-week';

export const FOCUS_MODE_STORAGE_KEY = 'pf_goal_focus_mode_v1';

export interface FocusActionStep {
  view: WorkspaceView;
  label: string;
  hint: string;
}

export interface FocusModeDefinition {
  id: FocusGoalId;
  label: string;
  shortLabel: string;
  tagline: string;
  primaryViews: WorkspaceView[];
  quickSteps: FocusActionStep[];
}

export const FOCUS_MODE_ORDER: FocusGoalId[] = ['job-hunt', 'interview-week', 'upskill', 'all'];

export const FOCUS_MODES: Record<FocusGoalId, FocusModeDefinition> = {
  'job-hunt': {
    id: 'job-hunt',
    label: 'Active Job Hunt',
    shortLabel: 'Job Hunt',
    tagline: 'Streamlined for sourcing roles, tailoring ATS resumes, applying fast, and tracking offers.',
    primaryViews: ['overview', 'jobs', 'profile', 'ats', 'google-workspace', 'interview'],
    quickSteps: [
      { view: 'jobs', label: 'Sync or Clip Jobs', hint: 'LinkedIn, Naukri & India tech stack' },
      { view: 'profile', label: 'Tailor & Export Resume', hint: 'ATS PDF or editable .docx' },
      { view: 'ats', label: 'Scan JD & Send Outreach', hint: 'Catch missing keywords first' },
    ],
  },
  'interview-week': {
    id: 'interview-week',
    label: 'Interview Next Week',
    shortLabel: 'Interview Prep',
    tagline: 'Focused sprint mode for live mock interviews, speech pacing, role review, and calm focus.',
    primaryViews: ['overview', 'interview', 'jobs', 'profile', 'mindset', 'daily-focus'],
    quickSteps: [
      { view: 'interview', label: 'Run Live Mock Interview', hint: 'STAR + filler & WPM coach' },
      { view: 'jobs', label: 'Review Target Roles', hint: 'Check skills & follow-up reminders' },
      { view: 'mindset', label: '5-Min Calm Reset', hint: 'Steady breathing before your call' },
    ],
  },
  upskill: {
    id: 'upskill',
    label: 'Upskill & Build',
    shortLabel: 'Upskill',
    tagline: 'Build proof of work with a clear roadmap, daily habit tracker, courses, projects, and portfolio.',
    primaryViews: ['overview', 'roadmap', 'daily-focus', 'courses', 'projects', 'portfolio', 'mind-map'],
    quickSteps: [
      { view: 'roadmap', label: 'Plan Learning Roadmap', hint: 'Break skills into weekly sprints' },
      { view: 'courses', label: 'Track Active Courses', hint: 'Log lessons & key takeaways' },
      { view: 'portfolio', label: 'Publish Portfolio Proof', hint: 'Turn shipped work into case studies' },
    ],
  },
  all: {
    id: 'all',
    label: 'Full Workspace',
    shortLabel: 'All Tools',
    tagline: 'Every PathFinder Studio module visible across planning, learning, projects, and career tools.',
    primaryViews: [],
    quickSteps: [],
  },
};

export function isValidFocusGoalId(value: unknown): value is FocusGoalId {
  return value === 'all' || value === 'job-hunt' || value === 'upskill' || value === 'interview-week';
}

export function filterItemsByFocusMode<T extends { id: WorkspaceView }>(
  items: T[],
  mode: FocusGoalId,
  showAllOverride: boolean = false
): T[] {
  if (mode === 'all' || showAllOverride) return items;
  const allowed = new Set<WorkspaceView>(FOCUS_MODES[mode].primaryViews);
  return items.filter((item) => allowed.has(item.id) || item.id === 'admin');
}

export function loadFocusMode(): FocusGoalId {
  try {
    const raw = localStorage.getItem(FOCUS_MODE_STORAGE_KEY);
    return isValidFocusGoalId(raw) ? raw : 'all';
  } catch {
    return 'all';
  }
}

export function saveFocusMode(mode: FocusGoalId): void {
  try {
    localStorage.setItem(FOCUS_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage quota failures
  }
}
