import React, { useMemo, useState } from 'react';
import {
  FolderGit2,
  Plus,
  Sparkles,
  Code2,
  GitBranch,
  Globe,
  Check,
  Copy,
  Download,
  Trash2,
  ExternalLink,
  ArrowLeft,
  Loader2,
  FileCode2,
  Layers,
  Terminal,
  BookmarkCheck,
  BookmarkPlus,
  Wrench,
  Lock,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  GitProvider,
  PortfolioCaseStudy,
  ProjectBuildMode,
  ProjectGitConfig,
  ProjectStatus,
  UserProjectItem,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import {
  PROJECT_TEMPLATES,
  createProjectFromTemplate,
  getBaseTemplateById,
} from '../data/projectTemplates';
import { generateProjectScaffoldWithAI } from '../services/aiClient';
import { downloadTextFile } from '../utils/workspaceHelpers';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';
import { LexiconCoachBar } from './LexiconCoachBar';
import { matchRoleKeywordPack } from '../data/careerLexiconData';

interface ProjectsStudioViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onNavigateView: (view: WorkspaceView) => void;
  initialProjectId?: string | null;
}

type StudioSection = 'my-projects' | 'templates' | 'create-custom';
type EditorTab = 'overview' | 'code' | 'git-deploy';

const GIT_PROVIDERS: {
  id: GitProvider;
  label: string;
  createRepoUrl: (repoName: string) => string;
  remoteUrl: (user: string, repo: string) => string;
  browserUrl: (user: string, repo: string) => string;
  ciHint: string;
}[] = [
  {
    id: 'github',
    label: 'GitHub',
    createRepoUrl: (repo) => `https://github.com/new?name=${encodeURIComponent(repo)}`,
    remoteUrl: (u, r) => `https://github.com/${u || 'your-username'}/${r || 'my-project'}.git`,
    browserUrl: (u, r) => `https://github.com/${u || 'your-username'}/${r || 'my-project'}`,
    ciHint: 'Enable GitHub Pages (Settings → Pages) or connect directly to Vercel / Render for $0 hosting.',
  },
  {
    id: 'gitlab',
    label: 'GitLab',
    createRepoUrl: () => 'https://gitlab.com/projects/new#blank_project',
    remoteUrl: (u, r) => `https://gitlab.com/${u || 'your-username'}/${r || 'my-project'}.git`,
    browserUrl: (u, r) => `https://gitlab.com/${u || 'your-username'}/${r || 'my-project'}`,
    ciHint: 'Add a .gitlab-ci.yml pipeline to automate lint, tests, and GitLab Pages deployment.',
  },
  {
    id: 'bitbucket',
    label: 'Bitbucket',
    createRepoUrl: () => 'https://bitbucket.org/repo/create',
    remoteUrl: (u, r) => `https://bitbucket.org/${u || 'your-username'}/${r || 'my-project'}.git`,
    browserUrl: (u, r) => `https://bitbucket.org/${u || 'your-username'}/${r || 'my-project'}`,
    ciHint: 'Use Bitbucket Pipelines (bitbucket-pipelines.yml) for automated testing and deployment.',
  },
  {
    id: 'azure-devops',
    label: 'Azure DevOps',
    createRepoUrl: () => 'https://dev.azure.com/',
    remoteUrl: (u, r) =>
      `https://dev.azure.com/${u || 'your-org'}/${r || 'my-project'}/_git/${r || 'my-project'}`,
    browserUrl: (u, r) => `https://dev.azure.com/${u || 'your-org'}/${r || 'my-project'}`,
    ciHint: 'Pair with azure-pipelines.yml for enterprise CI/CD and Azure App Service / Container Apps.',
  },
];

function slugifyRepo(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'pathfinder-project'
  );
}

function createDefaultGitConfig(title: string, usernameHint = 'your-username'): ProjectGitConfig {
  return {
    provider: 'github',
    username: usernameHint,
    repoName: slugifyRepo(title),
    branch: 'main',
    visibility: 'public',
    commitMessage: `feat: initial implementation of ${title}`,
    liveDemoUrl: '',
  };
}

function projectToCaseStudy(project: UserProjectItem): PortfolioCaseStudy {
  const git = project.gitConfig;
  const providerMeta = git
    ? GIT_PROVIDERS.find((p) => p.id === git.provider) || GIT_PROVIDERS[0]
    : null;
  return {
    id: project.id,
    title: project.title,
    role: project.role || 'Builder / Engineer',
    stack: project.stack,
    problem: project.problem,
    solution: project.solution,
    architecture: project.architecture,
    impactMetrics: project.impactMetrics,
    repoUrl:
      git && providerMeta && git.username && git.username !== 'your-username'
        ? providerMeta.browserUrl(git.username, git.repoName)
        : undefined,
    liveDemoUrl: git?.liveDemoUrl || undefined,
  };
}

function syncProjectPortfolio(
  prev: WorkspaceProfile,
  updatedProjects: UserProjectItem[]
): WorkspaceProfile {
  const portfolioProjects = updatedProjects.filter((p) => p.addedToPortfolio);

  // If user intentionally removed portfolio data and has no projects opted in, keep savedPortfolio null
  if (!prev.savedPortfolio && portfolioProjects.length === 0) {
    return {
      ...prev,
      projects: updatedProjects,
      updatedAt: new Date().toISOString(),
    };
  }

  const existingPortfolio = prev.savedPortfolio || {
    displayName: prev.name,
    heroHeadline: `${prev.targetRole} · ${prev.yearsExperience || 'Portfolio'}`,
    aboutBio: prev.refinedProblemStatement || prev.background,
    coreSkills: prev.skills.length > 0 ? prev.skills : ['TypeScript', 'Python', 'AI Systems'],
    contactEmail: '',
    githubUrl: '',
    linkedinUrl: '',
    caseStudies: [],
  };

  // Preserve manual case studies that don't correspond to a project ID, and upsert synced ones
  const allKnownProjectIds = new Set([
    ...(prev.projects || []).map((p) => p.id),
    ...updatedProjects.map((p) => p.id),
  ]);
  const manualCases = existingPortfolio.caseStudies.filter(
    (cs) => !cs.id || !allKnownProjectIds.has(cs.id)
  );
  const syncedCases = portfolioProjects.map(projectToCaseStudy);

  return {
    ...prev,
    projects: updatedProjects,
    savedPortfolio: {
      ...existingPortfolio,
      caseStudies: [...syncedCases, ...manualCases],
    },
    updatedAt: new Date().toISOString(),
  };
}

export function ProjectsStudioView({
  profile,
  onUpdateProfile,
  onNavigateView,
  initialProjectId,
}: ProjectsStudioViewProps) {
  const projects = profile.projects || [];
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);
  const [section, setSection] = useState<StudioSection>(
    projects.length > 0 ? 'my-projects' : 'templates'
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    initialProjectId || null
  );
  const [editorTab, setEditorTab] = useState<EditorTab>('overview');
  const [overviewMobilePane, setOverviewMobilePane] = useState<'spec' | 'extras'>('spec');
  const [codeMobilePane, setCodeMobilePane] = useState<'files' | 'editor' | 'readme'>('files');
  const [gitMobilePane, setGitMobilePane] = useState<'config' | 'cli'>('config');
  const [activeFileIdx, setActiveFileIdx] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Custom Project Builder state
  const [customTitle, setCustomTitle] = useState('');
  const [customIdea, setCustomIdea] = useState('');
  const [customCategory, setCustomCategory] = useState('AI & Automation');
  const [customStackText, setCustomStackText] = useState(
    profile.skills.slice(0, 5).join(', ') || 'TypeScript, React, Python, FastAPI'
  );
  const [customMode, setCustomMode] = useState<ProjectBuildMode>('ai-assisted');
  const [customNotes, setCustomNotes] = useState('');
  const [scaffoldLoading, setScaffoldLoading] = useState(false);
  const [scaffoldError, setScaffoldError] = useState<string | null>(null);

  // Add file / stack inputs inside editor
  const [newFilename, setNewFilename] = useState('');
  const [newStackInput, setNewStackInput] = useState('');
  const [newFeatureInput, setNewFeatureInput] = useState('');

  // Dynamic reset & removal confirmation states (never window.confirm)
  const [confirmAction, setConfirmAction] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const flashStatus = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const templateCategories = useMemo(
    () => ['All', ...Array.from(new Set(PROJECT_TEMPLATES.map((t) => t.category)))],
    []
  );

  const filteredTemplates = useMemo(
    () =>
      categoryFilter === 'All'
        ? PROJECT_TEMPLATES
        : PROJECT_TEMPLATES.filter((t) => t.category === categoryFilter),
    [categoryFilter]
  );

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignore clipboard failure
    }
  };

  const updateProject = (
    projectId: string,
    updater: (project: UserProjectItem) => UserProjectItem
  ) => {
    onUpdateProfile((prev) => {
      const nextProjects = (prev.projects || []).map((p) =>
        p.id === projectId ? { ...updater(p), updatedAt: new Date().toISOString() } : p
      );
      return syncProjectPortfolio(prev, nextProjects);
    });
  };

  const handleUseTemplate = (tplId: string) => {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const usernameHint =
      profile.savedPortfolio?.githubUrl?.replace(/\/$/, '').split('/').pop() || 'your-username';
    const created = createProjectFromTemplate(tpl, usernameHint);
    onUpdateProfile((prev) => syncProjectPortfolio(prev, [created, ...(prev.projects || [])]));
    setSelectedProjectId(created.id);
    setActiveFileIdx(0);
    setEditorTab('overview');
  };

  const handleDeleteProject = (projectId: string) => {
    onUpdateProfile((prev) => {
      const nextProjects = (prev.projects || []).filter((p) => p.id !== projectId);
      return syncProjectPortfolio(prev, nextProjects);
    });
    setConfirmAction(null);
    if (selectedProjectId === projectId) {
      setSelectedProjectId(null);
      setSection('my-projects');
    }
    flashStatus('Removed project from your workspace data. Base templates remain untouched.');
  };

  const handleResetProjectToBaseTemplate = (project: UserProjectItem) => {
    const baseTpl = getBaseTemplateById(project.sourceTemplateId);
    if (!baseTpl) return;
    const usernameHint =
      profile.savedPortfolio?.githubUrl?.replace(/\/$/, '').split('/').pop() || 'your-username';
    updateProject(project.id, (p) => ({
      ...p,
      title: `${baseTpl.title} (My Copy)`,
      tagline: baseTpl.tagline,
      category: baseTpl.category,
      difficulty: baseTpl.difficulty,
      role: baseTpl.role,
      stack: [...baseTpl.stack],
      problem: baseTpl.problem,
      solution: baseTpl.solution,
      architecture: baseTpl.architecture,
      impactMetrics: baseTpl.impactMetrics,
      features: [...baseTpl.features],
      folderStructure: baseTpl.folderStructure,
      readmeMarkdown: baseTpl.readmeMarkdown,
      files: baseTpl.files.map((f) => ({ ...f })),
      gitConfig: p.gitConfig ? createDefaultGitConfig(baseTpl.title, usernameHint) : null,
      status: 'in-progress',
    }));
    setActiveFileIdx(0);
    setConfirmAction(null);
    flashStatus(`Reset copy back to "${baseTpl.title}" base template defaults.`);
  };

  const handleClearAllProjects = () => {
    onUpdateProfile((prev) => syncProjectPortfolio(prev, []));
    setSelectedProjectId(null);
    setConfirmAction(null);
    flashStatus('Removed all projects from your workspace data.');
  };

  const handleResetGitConfig = (project: UserProjectItem) => {
    const usernameHint =
      profile.savedPortfolio?.githubUrl?.replace(/\/$/, '').split('/').pop() || 'your-username';
    updateProject(project.id, (p) => ({
      ...p,
      gitConfig: createDefaultGitConfig(p.title, usernameHint),
    }));
    setConfirmAction(null);
    flashStatus('Version Control configuration reset to clean defaults.');
  };

  const handleRemoveGitConfig = (projectId: string) => {
    updateProject(projectId, (p) => ({
      ...p,
      gitConfig: null,
      status: p.status === 'deployed' ? 'ready' : p.status,
    }));
    setConfirmAction(null);
    flashStatus('Version Control data removed from this project.');
  };

  const handleEnableGitConfig = (project: UserProjectItem) => {
    const usernameHint =
      profile.savedPortfolio?.githubUrl?.replace(/\/$/, '').split('/').pop() || 'your-username';
    updateProject(project.id, (p) => ({
      ...p,
      gitConfig: createDefaultGitConfig(p.title, usernameHint),
    }));
    flashStatus('Version Control configuration enabled for this project.');
  };

  const handleCreateCustomProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    const stackList = customStackText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const usernameHint =
      profile.savedPortfolio?.githubUrl?.replace(/\/$/, '').split('/').pop() || 'your-username';
    const now = new Date().toISOString();

    if (customMode === 'self-coded') {
      const manualProject: UserProjectItem = {
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: customTitle.trim(),
        tagline: customIdea.trim().slice(0, 120) || 'Custom self-coded portfolio project',
        category: customCategory,
        difficulty: 'Intermediate',
        buildMode: 'self-coded',
        status: 'in-progress',
        role: profile.targetRole || 'Software Engineer',
        stack: stackList.length > 0 ? stackList : ['TypeScript', 'Node.js'],
        problem: customIdea.trim() || 'Define the real-world problem this project solves.',
        solution:
          customNotes.trim() ||
          'Built from scratch using my own coding skills and modular engineering practices.',
        architecture: 'Client / API / Storage — customize with your own architecture diagram.',
        impactMetrics: 'Add measurable latency, accuracy, or time-saved benchmarks here.',
        features: [
          'Core domain logic & clean modular architecture',
          'Automated unit/integration tests',
          'Production README and version-controlled Git repo',
        ],
        folderStructure: `${slugifyRepo(customTitle)}/\n├── src/\n│   └── index.ts\n├── tests/\n└── README.md`,
        readmeMarkdown: `# ${customTitle.trim()}\n\n${customIdea.trim()}\n\n## Tech Stack\n${stackList
          .map((s) => `- ${s}`)
          .join('\n')}\n\n## Setup\n\`\`\`bash\n# Add your install & run commands here\n\`\`\`\n`,
        files: [
          {
            filename: 'src/index.ts',
            language: 'typescript',
            content: `// ${customTitle.trim()}\n// Built with your own coding skills\n\nexport function main() {\n  console.log("Hello from ${customTitle.trim()}");\n}\n\nmain();\n`,
          },
        ],
        gitConfig: {
          provider: 'github',
          username: usernameHint,
          repoName: slugifyRepo(customTitle),
          branch: 'main',
          visibility: 'public',
          commitMessage: `feat: initial self-coded implementation of ${customTitle.trim()}`,
          liveDemoUrl: '',
        },
        addedToPortfolio: false,
        createdAt: now,
        updatedAt: now,
      };
      onUpdateProfile((prev) =>
        syncProjectPortfolio(prev, [manualProject, ...(prev.projects || [])])
      );
      setSelectedProjectId(manualProject.id);
      setActiveFileIdx(0);
      setEditorTab('code');
      setCustomTitle('');
      setCustomIdea('');
      setCustomNotes('');
      return;
    }

    // Free AI Scaffold mode
    setScaffoldLoading(true);
    setScaffoldError(null);
    try {
      const scaffold = await generateProjectScaffoldWithAI({
        title: customTitle.trim(),
        ideaDescription: customIdea.trim() || customTitle.trim(),
        category: customCategory,
        stack: stackList,
        customRequirements: customNotes.trim(),
        profile,
      });

      const aiProject: UserProjectItem = {
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: scaffold.title || customTitle.trim(),
        tagline: scaffold.tagline || customIdea.trim().slice(0, 120),
        category: customCategory,
        difficulty: 'Intermediate',
        buildMode: 'ai-assisted',
        status: 'in-progress',
        role: scaffold.role || profile.targetRole || 'Lead Builder',
        stack: scaffold.stack?.length ? scaffold.stack : stackList,
        problem: scaffold.problem,
        solution: scaffold.solution,
        architecture: scaffold.architecture,
        impactMetrics: scaffold.impactMetrics,
        features: scaffold.features || [],
        folderStructure: scaffold.folderStructure,
        readmeMarkdown: scaffold.readmeMarkdown,
        files:
          scaffold.files?.length > 0
            ? scaffold.files
            : [
                {
                  filename: 'src/main.ts',
                  language: 'typescript',
                  content: '// Starter implementation\n',
                },
              ],
        gitConfig: {
          provider: 'github',
          username: usernameHint,
          repoName: slugifyRepo(scaffold.title || customTitle),
          branch: 'main',
          visibility: 'public',
          commitMessage: `feat: scaffold ${scaffold.title || customTitle.trim()}`,
          liveDemoUrl: '',
        },
        addedToPortfolio: false,
        createdAt: now,
        updatedAt: now,
      };

      onUpdateProfile((prev) => syncProjectPortfolio(prev, [aiProject, ...(prev.projects || [])]));
      setSelectedProjectId(aiProject.id);
      setActiveFileIdx(0);
      setEditorTab('overview');
      setCustomTitle('');
      setCustomIdea('');
      setCustomNotes('');
    } catch (err) {
      setScaffoldError(
        err instanceof Error ? err.message : 'Failed to generate AI project scaffold.'
      );
    } finally {
      setScaffoldLoading(false);
    }
  };

  const buildBootstrapScript = (proj: UserProjectItem) => {
    const git = proj.gitConfig || createDefaultGitConfig(proj.title);
    const provider =
      GIT_PROVIDERS.find((p) => p.id === git.provider) || GIT_PROVIDERS[0];
    const remote = provider.remoteUrl(git.username, git.repoName);
    const lines: string[] = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      `PROJECT_DIR="${git.repoName || slugifyRepo(proj.title)}"`,
      'mkdir -p "$PROJECT_DIR"',
      'cd "$PROJECT_DIR"',
      '',
      'cat << \'EOF_README\' > README.md',
      proj.readmeMarkdown || `# ${proj.title}`,
      'EOF_README',
      '',
    ];

    proj.files.forEach((f, idx) => {
      const safePath = f.filename.replace(/^\/+/, '').replace(/\.\./g, '');
      const marker = `EOF_FILE_${idx}`;
      const dir = safePath.includes('/') ? safePath.slice(0, safePath.lastIndexOf('/')) : '';
      if (dir) lines.push(`mkdir -p "${dir}"`);
      lines.push(`cat << '${marker}' > "${safePath}"`);
      lines.push(f.content);
      lines.push(marker);
      lines.push('');
    });

    lines.push('git init');
    lines.push(`git branch -M ${git.branch || 'main'}`);
    lines.push('git add .');
    lines.push(
      `git commit -m "${(git.commitMessage || 'feat: initial commit').replace(/"/g, '\\"')}"`
    );
    lines.push(`git remote add origin ${remote}`);
    lines.push(`# Create the empty repo on ${provider.label} first, then push:`);
    lines.push(`git push -u origin ${git.branch || 'main'}`);
    return lines.join('\n');
  };

  // ==================== DEDICATED PROJECT EDITOR & GIT DEPLOY PAGE ====================
  if (selectedProject) {
    const gitCfg = selectedProject.gitConfig || null;
    const providerMeta = gitCfg
      ? GIT_PROVIDERS.find((p) => p.id === gitCfg.provider) || GIT_PROVIDERS[0]
      : GIT_PROVIDERS[0];
    const remoteUrl = gitCfg
      ? providerMeta.remoteUrl(gitCfg.username, gitCfg.repoName)
      : '';
    const activeFile = selectedProject.files[activeFileIdx] || selectedProject.files[0];
    const sourceBaseTemplate = getBaseTemplateById(selectedProject.sourceTemplateId);

    const gitCommands = gitCfg
      ? [
          {
            label: '1. Initialize repository & set branch',
            cmd: `git init && git branch -M ${gitCfg.branch || 'main'}`,
          },
          {
            label: '2. Stage & commit your project files',
            cmd: `git add . && git commit -m "${(gitCfg.commitMessage || 'feat: initial commit').replace(/"/g, '\\"')}"`,
          },
          {
            label: `3. Connect to ${providerMeta.label} remote`,
            cmd: `git remote add origin ${remoteUrl}`,
          },
          {
            label: '4. Push to remote repository',
            cmd: `git push -u origin ${gitCfg.branch || 'main'}`,
          },
        ]
      : [];

    return (
      <div className="space-y-6 cq-panel">
        {statusNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              aria-label="Dismiss notice"
              className="text-emerald-600 hover:text-emerald-900 dark:hover:text-emerald-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId(null);
                setSection('my-projects');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Projects
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display fluid-h2 font-bold text-slate-900 dark:text-slate-100 break-words">
                  {selectedProject.title}
                </h1>
                {sourceBaseTemplate && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                    Your Editable Copy of Base Template
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedProject.category} ·{' '}
                {selectedProject.buildMode === 'ai-assisted'
                  ? 'Built with Free AI Scaffold'
                  : 'Built with Own Coding Skills'}
                {selectedProject.sourceTemplateTitle
                  ? ` · Base: ${selectedProject.sourceTemplateTitle}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedProject.status}
              onChange={(e) =>
                updateProject(selectedProject.id, (p) => ({
                  ...p,
                  status: e.target.value as ProjectStatus,
                }))
              }
              className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
            >
              <option value="idea">Status: Idea</option>
              <option value="in-progress">Status: In Progress</option>
              <option value="ready">Status: Portfolio Ready</option>
              <option value="deployed">Status: Deployed to Git</option>
            </select>

            <button
              type="button"
              onClick={() =>
                updateProject(selectedProject.id, (p) => ({
                  ...p,
                  addedToPortfolio: !p.addedToPortfolio,
                }))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                selectedProject.addedToPortfolio
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'accent-bg text-white'
              }`}
            >
              {selectedProject.addedToPortfolio ? (
                <>
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  In Portfolio
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Add to Portfolio
                </>
              )}
            </button>

            {selectedProject.addedToPortfolio && (
              <button
                type="button"
                onClick={() => onNavigateView('portfolio')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5" />
                View Portfolio
              </button>
            )}
          </div>
        </div>

        {/* Sub-page tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit max-w-full">
          {(
            [
              { id: 'overview', label: 'Customize Spec & Case Study', icon: <Layers className="w-3.5 h-3.5" /> },
              { id: 'code', label: `Code Files & README (${selectedProject.files.length})`, icon: <Code2 className="w-3.5 h-3.5" /> },
              { id: 'git-deploy', label: 'Deploy to Version Control', icon: <GitBranch className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setEditorTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                editorTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Customize Spec & Portfolio Case Study */}
        {editorTab === 'overview' && (
          <div className="space-y-4">
            <div
              role="tablist"
              aria-label="Project specification panels"
              className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={overviewMobilePane === 'spec'}
                onClick={() => setOverviewMobilePane('spec')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  overviewMobilePane === 'spec'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Project Spec
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={overviewMobilePane === 'extras'}
                onClick={() => setOverviewMobilePane('extras')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  overviewMobilePane === 'extras'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Stack &amp; Resume Bullets
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div
                className={`lg:col-span-7 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 ${
                  overviewMobilePane === 'spec' ? 'block' : 'hidden lg:block'
                }`}
              >
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Project Identity & Portfolio Details
                </h2>
                <div className="auto-grid-sm gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Project Title
                  </label>
                  <input
                    type="text"
                    value={selectedProject.title}
                    onChange={(e) =>
                      updateProject(selectedProject.id, (p) => ({ ...p, title: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Your Role
                  </label>
                  <input
                    type="text"
                    value={selectedProject.role}
                    onChange={(e) =>
                      updateProject(selectedProject.id, (p) => ({ ...p, role: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  One-Line Tagline
                </label>
                <input
                  type="text"
                  value={selectedProject.tagline}
                  onChange={(e) =>
                    updateProject(selectedProject.id, (p) => ({ ...p, tagline: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Problem Solved
                </label>
                <textarea
                  rows={3}
                  value={selectedProject.problem}
                  onChange={(e) =>
                    updateProject(selectedProject.id, (p) => ({ ...p, problem: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Engineering Solution
                </label>
                <textarea
                  rows={3}
                  value={selectedProject.solution}
                  onChange={(e) =>
                    updateProject(selectedProject.id, (p) => ({ ...p, solution: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  System Architecture
                </label>
                <textarea
                  rows={2}
                  value={selectedProject.architecture}
                  onChange={(e) =>
                    updateProject(selectedProject.id, (p) => ({
                      ...p,
                      architecture: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Quantified Impact & Metrics
                </label>
                <textarea
                  rows={2}
                  value={selectedProject.impactMetrics}
                  onChange={(e) =>
                    updateProject(selectedProject.id, (p) => ({
                      ...p,
                      impactMetrics: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
                <LexiconCoachBar
                  text={`${selectedProject.problem}\n${selectedProject.solution}\n${selectedProject.impactMetrics}`}
                  targetRole={selectedProject.role || profile.targetRole}
                  contextLabel="Project Impact & Verb Audit"
                  compact
                  onInsertToken={(tok) =>
                    updateProject(selectedProject.id, (p) => ({
                      ...p,
                      solution: p.solution.trim() ? `${p.solution.trim()} ${tok}` : tok,
                    }))
                  }
                />
              </div>
            </div>

            <div
              className={`lg:col-span-5 min-w-0 space-y-4 ${
                overviewMobilePane === 'extras' ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Stack */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Tech Stack
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {selectedProject.stack.map((tech, idx) => (
                    <span
                      key={`${tech}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      {tech}
                      <button
                        type="button"
                        onClick={() =>
                          updateProject(selectedProject.id, (p) => ({
                            ...p,
                            stack: p.stack.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-slate-400 hover:text-rose-500"
                        aria-label={`Remove ${tech}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newStackInput}
                    onChange={(e) => setNewStackInput(e.target.value)}
                    placeholder="Add technology (e.g. Redis)"
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newStackInput.trim()) return;
                      updateProject(selectedProject.id, (p) => ({
                        ...p,
                        stack: [...p.stack, newStackInput.trim()],
                      }));
                      setNewStackInput('');
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Key Features */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Key Features & Deliverables
                </h3>
                <ul className="space-y-2">
                  {selectedProject.features.map((feat, idx) => (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <span>• {feat}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateProject(selectedProject.id, (p) => ({
                            ...p,
                            features: p.features.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-slate-400 hover:text-rose-500 shrink-0"
                        aria-label="Remove feature"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFeatureInput}
                    onChange={(e) => setNewFeatureInput(e.target.value)}
                    placeholder="Add deliverable or feature..."
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newFeatureInput.trim()) return;
                      updateProject(selectedProject.id, (p) => ({
                        ...p,
                        features: [...p.features, newFeatureInput.trim()],
                      }));
                      setNewFeatureInput('');
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Harvard OCS Resume Bullet Drafts (Project -> Resume Sync) */}
              {(() => {
                const pack = matchRoleKeywordPack(selectedProject.role || profile.targetRole);
                const verb1 = pack.powerVerbs[0] || 'Architected';
                const verb2 = pack.powerVerbs[1] || 'Engineered';
                const stackList = selectedProject.stack.slice(0, 4).join(', ') || 'TypeScript, Python';
                const cleanSolution = selectedProject.solution.trim().replace(/^[•\-*\s]+/, '');
                const cleanImpact = selectedProject.impactMetrics.trim().replace(/^[•\-*\s]+/, '');
                const draftBullets = [
                  `${verb1} ${selectedProject.title} (${stackList})${cleanSolution ? ` to ${cleanSolution.charAt(0).toLowerCase()}${cleanSolution.slice(1).replace(/\.$/, '')}` : ''}${cleanImpact ? `, achieving ${cleanImpact.replace(/\.$/, '')}` : ''}.`,
                  `${verb2} ${selectedProject.architecture || `modular ${stackList} architecture`}${selectedProject.features[0] ? ` delivering ${selectedProject.features[0].toLowerCase().replace(/\.$/, '')}` : ''}.`,
                ];
                return (
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Harvard OCS Resume Bullet Drafts
                      </h3>
                      <button
                        type="button"
                        onClick={() => copyText('proj-bullets', draftBullets.map((b) => `• ${b}`).join('\n'))}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline"
                      >
                        {copiedKey === 'proj-bullets' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedKey === 'proj-bullets' ? 'Copied' : 'Copy All'}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {draftBullets.map((b, idx) => (
                        <p
                          key={idx}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                        >
                          • {b}
                        </p>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Dynamic Data Control: Reset Copy or Remove from Workspace Data */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Project Data Controls
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {sourceBaseTemplate
                      ? 'You are editing your personal copy. You can reset it to the protected base template or remove it from your data anytime.'
                      : 'Remove this project anytime if you do not want it included in your workspace data.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sourceBaseTemplate &&
                    (confirmAction === `reset-tpl-${selectedProject.id}` ? (
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
                        <span className="text-amber-800 dark:text-amber-200 font-medium">
                          Reset all edits to base template?
                        </span>
                        <button
                          type="button"
                          onClick={() => handleResetProjectToBaseTemplate(selectedProject)}
                          className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                        >
                          Yes, Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="px-2 py-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmAction(`reset-tpl-${selectedProject.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Copy to Base Template
                      </button>
                    ))}

                  {confirmAction === `del-proj-${selectedProject.id}` ? (
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs">
                      <span className="text-rose-700 dark:text-rose-200 font-medium">
                        Remove from your data?
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(selectedProject.id)}
                        className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="px-2 py-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmAction(`del-proj-${selectedProject.id}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove from My Data
                    </button>
                  )}
                </div>
            </div>
          </div>
          </div>
          </div>
        )}

        {/* Tab 2: Multi-File Code Editor & README */}
        {editorTab === 'code' && (
          <div className="space-y-4">
            <div
              role="tablist"
              aria-label="Code workspace panels"
              className="lg:hidden grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={codeMobilePane === 'files'}
                onClick={() => setCodeMobilePane('files')}
                className={`px-2 py-2 text-xs font-semibold rounded-lg transition-colors truncate ${
                  codeMobilePane === 'files'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Files ({selectedProject.files.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={codeMobilePane === 'editor'}
                onClick={() => setCodeMobilePane('editor')}
                className={`px-2 py-2 text-xs font-semibold rounded-lg transition-colors truncate ${
                  codeMobilePane === 'editor'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Editor
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={codeMobilePane === 'readme'}
                onClick={() => setCodeMobilePane('readme')}
                className={`px-2 py-2 text-xs font-semibold rounded-lg transition-colors truncate ${
                  codeMobilePane === 'readme'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                README
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* File Sidebar */}
              <div
                className={`lg:col-span-4 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 ${
                  codeMobilePane === 'files' ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Project Files
                  </h3>
                  <span className="text-[11px] font-mono-num text-slate-500">
                    {selectedProject.files.length} files
                  </span>
                </div>

                <div className="space-y-1">
                  {selectedProject.files.map((file, idx) => (
                    <div
                      key={`${file.filename}-${idx}`}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                        activeFileIdx === idx
                          ? 'accent-soft-bg accent-text font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                      onClick={() => {
                        setActiveFileIdx(idx);
                        setCodeMobilePane('editor');
                      }}
                    >
                    <span className="inline-flex items-center gap-1.5 truncate font-mono">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      {file.filename}
                    </span>
                    {selectedProject.files.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateProject(selectedProject.id, (p) => ({
                            ...p,
                            files: p.files.filter((_, i) => i !== idx),
                          }));
                          setActiveFileIdx(0);
                        }}
                        className="text-slate-400 hover:text-rose-500"
                        aria-label={`Delete ${file.filename}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Add New Code File
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFilename}
                    onChange={(e) => setNewFilename(e.target.value)}
                    placeholder="e.g. src/api.ts"
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newFilename.trim();
                      if (!clean) return;
                      const ext = clean.split('.').pop()?.toLowerCase() || 'text';
                      const langMap: Record<string, string> = {
                        ts: 'typescript',
                        tsx: 'typescript',
                        js: 'javascript',
                        py: 'python',
                        yml: 'yaml',
                        yaml: 'yaml',
                        json: 'json',
                        md: 'markdown',
                      };
                      const nextIdx = selectedProject.files.length;
                      updateProject(selectedProject.id, (p) => ({
                        ...p,
                        files: [
                          ...p.files,
                          {
                            filename: clean,
                            language: langMap[ext] || ext,
                            content: `// ${clean}\n`,
                          },
                        ],
                      }));
                      setActiveFileIdx(nextIdx);
                      setCodeMobilePane('editor');
                      setNewFilename('');
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Folder Tree
                </h4>
                <pre className="text-[11px] font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 overflow-x-auto text-slate-700 dark:text-slate-300">
                  {selectedProject.folderStructure}
                </pre>
              </div>
            </div>

            {/* Code Editor + README */}
            <div
              className={`lg:col-span-8 min-w-0 space-y-4 ${
                codeMobilePane === 'files' ? 'hidden lg:block' : 'block'
              }`}
            >
              {activeFile && (
                <div
                  className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 ${
                    codeMobilePane === 'readme' ? 'hidden lg:block' : 'block'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {activeFile.filename}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => copyText('active-code', activeFile.content)}
                        className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                      >
                        {copiedKey === 'active-code' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === 'active-code' ? 'Copied' : 'Copy File'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            activeFile.filename.split('/').pop() || 'code.txt',
                            activeFile.content
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={14}
                    value={activeFile.content}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateProject(selectedProject.id, (p) => ({
                        ...p,
                        files: p.files.map((f, i) =>
                          i === activeFileIdx ? { ...f, content: val } : f
                        ),
                      }));
                    }}
                    spellCheck={false}
                    className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed bg-slate-950 text-slate-100 border border-slate-800 rounded-lg resize-y"
                  />
                </div>
              )}

              <div
                className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 ${
                  codeMobilePane === 'editor' ? 'hidden lg:block' : 'block'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    README.md (Editable)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'README.md',
                        selectedProject.readmeMarkdown,
                        'text/markdown;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download README.md
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={selectedProject.readmeMarkdown}
                  onChange={(e) =>
                    updateProject(selectedProject.id, (p) => ({
                      ...p,
                      readmeMarkdown: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 resize-y"
                />
              </div>
            </div>
          </div>
          </div>
        )}

        {/* Tab 3: Deploy into Version Control Tools (Optional, Resettable & Removable) */}
        {editorTab === 'git-deploy' && (
          !gitCfg ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4 max-w-2xl">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-500 dark:text-slate-400">
                <GitBranch className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Version Control Excluded from Project Data
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  No Git repository, remote URL, or commit configuration is stored for this project. Enable Version Control anytime if you decide to connect GitHub, GitLab, Bitbucket, or Azure DevOps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleEnableGitConfig(selectedProject)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white accent-bg rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Enable Version Control for This Project
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Version control workspace panels"
                className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={gitMobilePane === 'config'}
                  onClick={() => setGitMobilePane('config')}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    gitMobilePane === 'config'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Git Config
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={gitMobilePane === 'cli'}
                  onClick={() => setGitMobilePane('cli')}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    gitMobilePane === 'cli'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  CLI &amp; Deploy
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div
                  className={`lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 ${
                    gitMobilePane === 'config' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        Version Control Configuration
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure your target Git platform, reset to defaults, or remove Version Control from your project data.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Git Hosting Platform
                    </label>
                    <div className="auto-grid-sm gap-2">
                      {GIT_PROVIDERS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            updateProject(selectedProject.id, (proj) => ({
                              ...proj,
                              gitConfig: { ...(proj.gitConfig || gitCfg), provider: p.id },
                            }))
                          }
                          className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                            gitCfg.provider === p.id
                              ? 'accent-border accent-soft-bg accent-text'
                              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="auto-grid-sm gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Username / Org
                    </label>
                    <input
                      type="text"
                      value={gitCfg.username}
                      onChange={(e) =>
                        updateProject(selectedProject.id, (proj) => ({
                          ...proj,
                          gitConfig: { ...(proj.gitConfig || gitCfg), username: e.target.value },
                        }))
                      }
                      placeholder="your-handle"
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Repository Name
                    </label>
                    <input
                      type="text"
                      value={gitCfg.repoName}
                      onChange={(e) =>
                        updateProject(selectedProject.id, (proj) => ({
                          ...proj,
                          gitConfig: { ...(proj.gitConfig || gitCfg), repoName: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="auto-grid-sm gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Default Branch
                    </label>
                    <input
                      type="text"
                      value={gitCfg.branch}
                      onChange={(e) =>
                        updateProject(selectedProject.id, (proj) => ({
                          ...proj,
                          gitConfig: { ...(proj.gitConfig || gitCfg), branch: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Live Demo URL (optional)
                    </label>
                    <input
                      type="url"
                      value={gitCfg.liveDemoUrl || ''}
                      onChange={(e) =>
                        updateProject(selectedProject.id, (proj) => ({
                          ...proj,
                          gitConfig: { ...(proj.gitConfig || gitCfg), liveDemoUrl: e.target.value },
                        }))
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Initial Commit Message
                  </label>
                  <input
                    type="text"
                    value={gitCfg.commitMessage}
                    onChange={(e) =>
                      updateProject(selectedProject.id, (proj) => ({
                        ...proj,
                        gitConfig: { ...(proj.gitConfig || gitCfg), commitMessage: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="pt-2 flex flex-wrap gap-2">
                  <a
                    href={providerMeta.createRepoUrl(gitCfg.repoName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Create Empty Repo on {providerMeta.label}
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const script = buildBootstrapScript(selectedProject);
                      downloadTextFile(
                        `setup-${gitCfg.repoName || 'project'}.sh`,
                        script,
                        'text/x-shellscript;charset=utf-8'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download 1-Click Setup & Git Push Script (.sh)
                  </button>
                </div>

                {/* Reset or Remove Version Control Config */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleResetGitConfig(selectedProject)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Git Config
                  </button>

                  {confirmAction === `remove-git-${selectedProject.id}` ? (
                    <div className="flex items-center gap-2 p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs">
                      <span className="text-rose-700 dark:text-rose-200">Remove VC data?</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveGitConfig(selectedProject.id)}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="px-1.5 py-0.5 text-slate-600 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmAction(`remove-git-${selectedProject.id}`)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove VC from Data
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`lg:col-span-7 min-w-0 space-y-4 ${
                  gitMobilePane === 'cli' ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-4 h-4 accent-text" />
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Step-by-Step Git CLI Commands ({providerMeta.label})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'all-git',
                          gitCommands.map((c) => c.cmd).join('\n')
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                    >
                      {copiedKey === 'all-git' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'all-git' ? 'Copied All' : 'Copy All'}
                    </button>
                  </div>

                  <div className="space-y-3">
                    {gitCommands.map((item, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span>{item.label}</span>
                          <button
                            type="button"
                            onClick={() => copyText(`git-${idx}`, item.cmd)}
                            className="accent-text hover:underline"
                          >
                            {copiedKey === `git-${idx}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <pre className="px-3 py-2 text-xs font-mono bg-slate-950 text-emerald-300 rounded-lg overflow-x-auto">
                          {item.cmd}
                        </pre>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-slate-100">CI/CD & Hosting Tip:</strong>{' '}
                    {providerMeta.ciHint}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Finished pushing your repo? Mark it deployed and add to Portfolio.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject(selectedProject.id, (p) => ({
                          ...p,
                          status: 'deployed',
                          addedToPortfolio: true,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark Deployed & Sync Portfolio
                    </button>
                  </div>
                </div>
              </div>
            </div>
            </div>
          )
        )}
      </div>
    );
  }

  // ==================== MAIN PROJECTS STUDIO HUB ====================
  return (
    <div className="space-y-6 cq-panel">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            Project Studio & Version Control
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Build your own projects from scratch or customize curated templates, push to GitHub/GitLab/Bitbucket, and sync directly into your portfolio.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          {(
            [
              { id: 'my-projects', label: `My Projects (${projects.length})`, icon: <FolderGit2 className="w-3.5 h-3.5" /> },
              { id: 'templates', label: 'Templates & Ideas', icon: <Layers className="w-3.5 h-3.5" /> },
              { id: 'create-custom', label: 'Build Custom Project', icon: <Plus className="w-3.5 h-3.5" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Resume-Linked Project Suggestions (Optional & User-Controlled) */}
      {(() => {
        const dismissed = new Set(interlinkBundle.settings.dismissedSuggestionIds);
        const existingTitles = new Set(projects.map((p) => p.title.trim().toLowerCase()));
        const projectItems: InterlinkStripItem[] = interlinkBundle.suggestedProjectIdeas
          .filter((idea) => !dismissed.has(idea.id))
          .map((idea) => ({
            id: idea.id,
            title: idea.title,
            detail: idea.summary,
            meta: `${idea.gapAddressed} · Stack: ${idea.techStack.slice(0, 4).join(', ')}`,
            applied: existingTitles.has(idea.title.trim().toLowerCase()),
            actionLabel: 'Use in Custom Builder',
            onApply: () => {
              setCustomTitle(idea.title);
              setCustomIdea(idea.summary);
              setCustomStackText(idea.techStack.join(', '));
              setSection('create-custom');
              flashStatus(
                `Loaded "${idea.title}" into Custom Project Builder — edit freely before generating.`
              );
            },
          }));

        return (
          <ResumeInterlinkStrip
            profile={profile}
            bundle={interlinkBundle}
            onUpdateProfile={onUpdateProfile}
            featureLabel="Projects"
            subtitle="Portfolio-ready capstones targeting your resume gaps — customize any field before building"
            items={projectItems}
          />
        );
      })()}

      {statusNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-600 hover:text-emerald-900 dark:hover:text-emerald-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SECTION 1: MY PROJECTS */}
      {section === 'my-projects' && (
        <div className="space-y-4">
          {projects.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No projects included in your workspace data.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Copy any protected base template to customize for your own needs, or create a brand-new project from scratch.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSection('templates')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white accent-bg rounded-lg"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Browse Base Templates
                </button>
                <button
                  type="button"
                  onClick={() => setSection('create-custom')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Custom Project
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Dynamic Projects Data Control Bar */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-900 dark:text-slate-100">{projects.length}</strong>{' '}
                  project{projects.length === 1 ? '' : 's'} in your workspace ·{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {projects.filter((p) => p.addedToPortfolio).length}
                  </strong>{' '}
                  in Portfolio ·{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {projects.filter((p) => Boolean(p.gitConfig)).length}
                  </strong>{' '}
                  with Version Control
                </div>

                {confirmAction === 'clear-all-projects' ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-rose-600 dark:text-rose-400 font-medium">
                      Remove all {projects.length} project(s) from your data?
                    </span>
                    <button
                      type="button"
                      onClick={handleClearAllProjects}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                    >
                      Yes, Clear All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('clear-all-projects')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset / Remove All Projects from Data
                  </button>
                )}
              </div>

              <div className="auto-grid gap-4">
                {projects.map((proj) => (
                  <div
                    key={proj.id}
                    className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {proj.category} ·{' '}
                            {proj.buildMode === 'ai-assisted' ? 'Free AI Scaffold' : 'Self-Coded'}
                            {proj.sourceTemplateTitle ? ' · Template Copy' : ''}
                          </span>
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                            {proj.title}
                          </h3>
                        </div>
                        <span className="text-[11px] font-mono-num uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0">
                          {proj.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {proj.tagline || proj.problem}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono truncate">
                          {proj.stack.slice(0, 5).join(' · ')}
                        </span>
                        {!proj.gitConfig && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                            VC Excluded
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() =>
                          updateProject(proj.id, (p) => ({
                            ...p,
                            addedToPortfolio: !p.addedToPortfolio,
                          }))
                        }
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          proj.addedToPortfolio
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {proj.addedToPortfolio ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            In Portfolio
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            Add to Portfolio
                          </>
                        )}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {confirmAction === `card-del-${proj.id}` ? (
                          <div className="inline-flex items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleDeleteProject(proj.id)}
                              className="px-2 py-1 rounded-md bg-rose-600 text-white font-semibold"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction(null)}
                              className="px-2 py-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmAction(`card-del-${proj.id}`)}
                            title="Remove this project from your data"
                            aria-label={`Remove ${proj.title}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:border-rose-200 dark:hover:border-rose-900/60"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(proj.id);
                            setActiveFileIdx(0);
                            setEditorTab('git-deploy');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          Git
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(proj.id);
                            setActiveFileIdx(0);
                            setEditorTab('overview');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap"
                        >
                          Customize
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* SECTION 2: PROTECTED BASE TEMPLATES GALLERY (COPY & CUSTOMIZE ONLY — NEVER DELETABLE) */}
      {section === 'templates' && (
        <div className="space-y-4">
          <div className="px-4 py-3 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 accent-text shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-900 dark:text-slate-100">
                Protected Base Templates (Read-Only):
              </strong>{' '}
              Base templates cannot be modified or deleted. Click <strong>Use &amp; Make Copy</strong>{' '}
              to clone a template into <em>My Projects</em> and customize every file, architecture detail, or Git config to match your requirements.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {templateCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'accent-border accent-soft-bg accent-text'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="auto-grid gap-4">
            {filteredTemplates.map((tpl) => {
              const userCopyCount = projects.filter((p) => p.sourceTemplateId === tpl.id).length;
              return (
                <div
                  key={tpl.id}
                  className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="w-3 h-3 text-slate-400" />
                        <span>Base Template · {tpl.category}</span>
                      </span>
                      <span className="font-mono-num">{tpl.difficulty}</span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {tpl.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {tpl.tagline}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {tpl.stack.join(' · ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tpl.files.length} starter files · Read-only base
                      {userCopyCount > 0 ? ` · ${userCopyCount} copy created` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUseTemplate(tpl.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Use &amp; Make Copy
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: BUILD CUSTOM PROJECT */}
      {section === 'create-custom' && (
        <form
          onSubmit={handleCreateCustomProject}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-3xl space-y-5"
        >
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Create Your Own Custom Portfolio Project
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose whether to scaffold starter code & architecture with Free AI or build completely with your own coding skills.
            </p>
          </div>

          {/* Build Mode Selector */}
          <div className="auto-grid-sm gap-3">
            <button
              type="button"
              onClick={() => setCustomMode('ai-assisted')}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                customMode === 'ai-assisted'
                  ? 'accent-border accent-soft-bg'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Sparkles className="w-4 h-4 accent-text" />
                Build with Free AI Tools
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Automatically generates architecture, README, folder structure, and customizable starter files.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setCustomMode('self-coded')}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                customMode === 'self-coded'
                  ? 'accent-border accent-soft-bg'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Wrench className="w-4 h-4 accent-text" />
                Build with Own Coding Skills
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Opens a clean manual project workspace so you write 100% of the code, architecture, and README yourself.
              </p>
            </button>
          </div>

          <div className="auto-grid-sm gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Project Title
              </label>
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g. Multi-Agent Invoice Reconciliation Engine"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              >
                <option value="AI & Automation">AI & Automation</option>
                <option value="Full-Stack Web">Full-Stack Web</option>
                <option value="Data & Analytics">Data & Analytics</option>
                <option value="Cloud & DevOps">Cloud & DevOps</option>
                <option value="Backend & System Design">Backend & System Design</option>
                <option value="Custom Domain">Custom Domain</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Project Idea & Problem Statement
            </label>
            <textarea
              rows={3}
              required
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder="Describe what you want to build, who uses it, and what measurable result it delivers..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Tech Stack (comma-separated)
            </label>
            <input
              type="text"
              value={customStackText}
              onChange={(e) => setCustomStackText(e.target.value)}
              placeholder="Python, FastAPI, React, PostgreSQL, Docker"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Custom Requirements / Constraints (optional)
            </label>
            <input
              type="text"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="e.g. Must run at $0 hosting cost, include unit tests and Docker setup"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          {scaffoldError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{scaffoldError}</p>
          )}

          <button
            type="submit"
            disabled={scaffoldLoading || !customTitle.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white accent-bg rounded-lg transition-colors disabled:opacity-50"
          >
            {scaffoldLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Scaffolding Project…
              </>
            ) : customMode === 'ai-assisted' ? (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Free AI Project Scaffold
              </>
            ) : (
              <>
                <Code2 className="w-4 h-4" />
                Create Self-Coded Project Workspace
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
