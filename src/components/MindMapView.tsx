import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  GitFork,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  ArrowUpRight,
  Check,
  Wand2,
  Star,
  Sparkles,
  FileText,
  ChevronRight,
  ChevronDown,
  BookOpen,
  Link2,
  Download,
  Copy,
  X,
  Search,
  Upload,
  Layers,
  Shield,
  SlidersHorizontal,
  ArrowRight,
  FileDown,
} from 'lucide-react';
import {
  COACH_TONE_META,
  MindMapNode,
  MindMapNodeDetail,
  MindMapSourceItem,
  MindMapSourceKind,
  TaskItem,
  TopicImportance,
  WorkspaceProfile,
} from '../types';
import {
  autoLayoutMindMap,
  buildMindMapNodesFromTree,
  buildRoadmapPhasesFromPayload,
  downloadTextFile,
  normalizeImportance,
  uid,
} from '../utils/workspaceHelpers';
import {
  CustomRoleRoadmapResponse,
  MindMapSourcePayload,
  expandMindMapNodeWithAI,
  generateMindMapFromSourcesWithAI,
  generateMindMapNodeDetailWithAI,
  generateMindMapReportWithAI,
} from '../services/aiClient';
import {
  CustomRoadmapGeneratorModal,
  RoadmapApplyMode,
} from './CustomRoadmapGeneratorModal';
import { MindMapNodeDetailPage } from './MindMapNodeDetailPage';
import {
  applyAllMindMapBranchesToProfile,
  applyMindMapBranchToProfile,
  buildResumeInterlinkBundle,
} from '../utils/resumeInterlink';
import { ResumeInterlinkStrip } from './ResumeInterlinkStrip';
import { CURATED_COURSES } from '../data/coursesCatalog';
import {
  buildInstantMindMapReportMarkdown,
  buildMindMapOutlineText,
  buildPrintableReportHtml,
  computeNotebookLmTreeLayout,
  findConnectedCourseMatches,
  findMatchingSecurityLabTopic,
} from '../utils/mindMapHelpers';
import { ModalPortal } from './ModalPortal';

interface MindMapViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onBuildProjectForTopic?: (topicTitle: string, topicNotes: string) => void;
  onOpenCourseLesson?: (courseId: string, lessonId?: string) => void;
  onCreateCourseForTopic?: (topicTitle: string, goalNote?: string) => void;
  onOpenSecurityLab?: (chapterId?: string) => void;
}

const NODE_WIDTH = 228;
const NODE_HEIGHT = 68;

const BRANCH_STYLES = [
  {
    stroke: '#6366f1',
    chipBg: 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800/80',
    dot: 'bg-indigo-500',
  },
  {
    stroke: '#10b981',
    chipBg: 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/80',
    dot: 'bg-emerald-500',
  },
  {
    stroke: '#f59e0b',
    chipBg: 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80',
    dot: 'bg-amber-500',
  },
  {
    stroke: '#0ea5e9',
    chipBg: 'bg-sky-50/90 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/80',
    dot: 'bg-sky-500',
  },
  {
    stroke: '#ec4899',
    chipBg: 'bg-pink-50/90 dark:bg-pink-950/50 border-pink-200 dark:border-pink-800/80',
    dot: 'bg-pink-500',
  },
  {
    stroke: '#8b5cf6',
    chipBg: 'bg-violet-50/90 dark:bg-violet-950/50 border-violet-200 dark:border-violet-800/80',
    dot: 'bg-violet-500',
  },
];

const IMPORTANCE_META: Record<
  TopicImportance,
  { label: string; short: string; textClass: string }
> = {
  'must-know': {
    label: 'Must-Know (Critical)',
    short: 'Must-Know',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  recommended: {
    label: 'Recommended',
    short: 'Recommended',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  optional: {
    label: 'Optional / Deep Dive',
    short: 'Optional',
    textClass: 'text-slate-500 dark:text-slate-400',
  },
};

export function MindMapView({
  profile,
  onUpdateProfile,
  onBuildProjectForTopic,
  onOpenCourseLesson,
  onCreateCourseForTopic,
  onOpenSecurityLab,
}: MindMapViewProps) {
  const nodes = profile.mindMapNodes;
  const savedSources = profile.mindMapSources || [];
  const allCourses = useMemo(
    () => [...(profile.customCourses || []), ...CURATED_COURSES],
    [profile.customCourses]
  );
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);
  const containerRef = useRef<HTMLDivElement>(null);
  const sourceFileRef = useRef<HTMLInputElement>(null);

  // Canvas & NotebookLM tree state
  const [layoutMode, setLayoutMode] = useState<'notebook' | 'free'>('notebook');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(nodes[0]?.id ?? null);
  const [detailPageNodeId, setDetailPageNodeId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'brief' | 'edit'>('brief');
  const [mindMapMobilePane, setMindMapMobilePane] = useState<'canvas' | 'brief'>('canvas');
  const [autoBriefOnClick, setAutoBriefOnClick] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 64, y: 240 });
  const [initializedCenter, setInitializedCenter] = useState(false);
  const [importanceFilter, setImportanceFilter] = useState<'all' | TopicImportance>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [blueprintNotice, setBlueprintNotice] = useState<string | null>(null);

  // NotebookLM Optional Sources panel state
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [sourceFocusTopic, setSourceFocusTopic] = useState(
    profile.targetRole || profile.customRoadmapMeta?.targetRole || ''
  );
  const [useResumeAsSource, setUseResumeAsSource] = useState(Boolean(interlinkBundle.hasResume));
  const [newSourceKind, setNewSourceKind] = useState<MindMapSourceKind>('notes');
  const [newSourceTitle, setNewSourceTitle] = useState('');
  const [newSourceContent, setNewSourceContent] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [selectedCourseSourceId, setSelectedCourseSourceId] = useState(allCourses[0]?.id || '');
  const [synthesizingFromSources, setSynthesizingFromSources] = useState(false);
  const [sourceSynthError, setSourceSynthError] = useState<string | null>(null);

  // Node detail generation state
  const [loadingDetailNodeId, setLoadingDetailNodeId] = useState<string | null>(null);
  const [inlineDetailError, setInlineDetailError] = useState<string | null>(null);
  const autoRequestedRef = useRef<Set<string>>(new Set());

  // Report Document Modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [reportAiLoading, setReportAiLoading] = useState(false);
  const [reportAiError, setReportAiError] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  // Drag / Pan states
  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [panning, setPanning] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    panX: number;
    panY: number;
    midX: number;
    midY: number;
  } | null>(null);

  // Inspector edit states
  const [newChildLabel, setNewChildLabel] = useState('');
  const [newChildImportance, setNewChildImportance] = useState<TopicImportance>('recommended');
  const [isExpanding, setIsExpanding] = useState(false);
  const [expandError, setExpandError] = useState<string | null>(null);
  const [coachInsight, setCoachInsight] = useState<string | null>(null);
  const [promotedId, setPromotedId] = useState<string | null>(null);

  useEffect(() => {
    if (!nodes.some((n) => n.id === selectedId)) {
      setSelectedId(nodes[0]?.id ?? null);
    }
    setCoachInsight(null);
    setExpandError(null);
  }, [profile.id, nodes, selectedId]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, MindMapNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const notebookLayout = useMemo(
    () => computeNotebookLmTreeLayout(nodes, collapsedIds, 290, 84),
    [nodes, collapsedIds]
  );

  // Effective active sources payload sent to Gemini
  const activeSourcePayloads = useMemo((): MindMapSourcePayload[] => {
    const list: MindMapSourcePayload[] = [];
    if (useResumeAsSource && (interlinkBundle.primaryResume?.content || profile.savedResumeText)) {
      list.push({
        title: interlinkBundle.primaryResume?.title || 'Primary Resume',
        kind: 'resume',
        content: (interlinkBundle.primaryResume?.content || profile.savedResumeText || '').slice(
          0,
          2400
        ),
      });
    }
    for (const s of savedSources) {
      if (!s.enabled) continue;
      list.push({
        title: s.title,
        kind: s.kind,
        content: s.content,
        url: s.url,
      });
    }
    return list;
  }, [useResumeAsSource, interlinkBundle.primaryResume, profile.savedResumeText, savedSources]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) ?? null : null;

  const selectedAncestorPath = useMemo(() => {
    if (!selectedNode) return [] as MindMapNode[];
    const path: MindMapNode[] = [];
    let cursor: MindMapNode | undefined = selectedNode;
    while (cursor) {
      path.unshift(cursor);
      cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : undefined;
    }
    return path;
  }, [selectedNode, nodeMap]);

  const connectedCourseMatches = useMemo(() => {
    if (!selectedNode) return [];
    return findConnectedCourseMatches(
      selectedNode,
      selectedAncestorPath.map((a) => a.label),
      allCourses,
      3
    );
  }, [selectedNode, selectedAncestorPath, allCourses]);

  const matchingSecurityTopic = useMemo(() => {
    if (!selectedNode) return null;
    return findMatchingSecurityLabTopic(selectedNode.label, selectedNode.notes);
  }, [selectedNode]);

  const freeEdges = useMemo(() => {
    return nodes
      .filter((n) => n.parentId && nodeMap.has(n.parentId))
      .map((child) => ({
        parent: nodeMap.get(child.parentId!)!,
        child,
      }));
  }, [nodes, nodeMap]);

  const importanceCounts = useMemo(() => {
    const nonRoot = nodes.filter((n) => n.parentId !== null);
    return {
      mustKnow: nonRoot.filter((n) => n.importance === 'must-know'),
      recommended: nonRoot.filter((n) => !n.importance || n.importance === 'recommended'),
      optional: nonRoot.filter((n) => n.importance === 'optional'),
    };
  }, [nodes]);

  const centerView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    const coords =
      layoutMode === 'notebook'
        ? notebookLayout.visibleNodes.map((v) => ({ x: v.x, y: v.y }))
        : nodes.map((n) => ({ x: n.x, y: n.y }));

    if (coords.length === 0) {
      setPan({ x: rect.width / 2, y: rect.height / 2 });
      setZoom(0.9);
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of coords) {
      minX = Math.min(minX, pt.x - NODE_WIDTH / 2);
      maxX = Math.max(maxX, pt.x + NODE_WIDTH / 2);
      minY = Math.min(minY, pt.y - NODE_HEIGHT / 2);
      maxY = Math.max(maxY, pt.y + NODE_HEIGHT / 2);
    }
    const contentW = Math.max(340, maxX - minX + 140);
    const contentH = Math.max(260, maxY - minY + 120);
    const scale = Math.max(
      0.42,
      Math.min(1.0, Math.min(rect.width / contentW, rect.height / contentH))
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    setZoom(scale);
    setPan({
      x: rect.width / 2 - midX * scale,
      y: rect.height / 2 - midY * scale,
    });
  }, [layoutMode, notebookLayout.visibleNodes, nodes]);

  const focusNodeOnCanvas = useCallback(
    (node: MindMapNode) => {
      // Ensure ancestors are expanded in NotebookLM mode
      const toExpand = new Set<string>();
      let cur: MindMapNode | undefined = node;
      while (cur?.parentId) {
        toExpand.add(cur.parentId);
        cur = nodeMap.get(cur.parentId);
      }
      if (toExpand.size > 0) {
        setCollapsedIds((prev) => {
          const next = new Set(prev);
          toExpand.forEach((id) => next.delete(id));
          return next;
        });
      }
      setSelectedId(node.id);
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const targetPos =
        layoutMode === 'notebook'
          ? notebookLayout.visibleNodes.find((v) => v.node.id === node.id) ?? {
              x: node.x,
              y: node.y,
            }
          : { x: node.x, y: node.y };
      const targetZoom = Math.max(zoom, 0.88);
      setZoom(targetZoom);
      setPan({
        x: rect.width / 2 - targetPos.x * targetZoom,
        y: rect.height / 2 - targetPos.y * targetZoom,
      });
    },
    [layoutMode, nodeMap, notebookLayout.visibleNodes, zoom]
  );

  useEffect(() => {
    if (!initializedCenter && containerRef.current) {
      centerView();
      setInitializedCenter(true);
    }
  }, [initializedCenter, centerView]);

  useEffect(() => {
    setInitializedCenter(false);
  }, [profile.id, layoutMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastW = Math.round(el.getBoundingClientRect().width);
    let timerId: number | null = null;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.round(entry.contentRect.width);
      if (Math.abs(nextW - lastW) > 24 && nextW > 0) {
        lastW = nextW;
        if (timerId !== null) window.clearTimeout(timerId);
        timerId = window.setTimeout(() => {
          centerView();
        }, 120);
      }
    });
    ro.observe(el);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      ro.disconnect();
    };
  }, [centerView]);

  const generateNodeDetail = useCallback(
    async (targetNode: MindMapNode) => {
      if (loadingDetailNodeId === targetNode.id) return;
      setInlineDetailError(null);
      setLoadingDetailNodeId(targetNode.id);
      try {
        const path: string[] = [];
        let cursor: MindMapNode | undefined = targetNode;
        while (cursor) {
          path.unshift(cursor.label);
          cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : undefined;
        }

        const matchedCourses = findConnectedCourseMatches(targetNode, path, allCourses, 2);
        const courseHint =
          matchedCourses.length > 0
            ? matchedCourses
                .map(
                  (m) =>
                    `${m.course.title} -> ${m.lesson.title}: ${m.previewExcerpt.slice(0, 200)}`
                )
                .join(' | ')
            : '';

        const res = await generateMindMapNodeDetailWithAI({
          nodeLabel: targetNode.label,
          nodeNotes: targetNode.notes,
          whyImportant: targetNode.whyImportant,
          importance: targetNode.importance,
          ancestorPath: path,
          sourceUrl: targetNode.sourceUrl,
          sources: activeSourcePayloads,
          connectedCourseHint: courseHint,
          profile,
        });

        const detail: MindMapNodeDetail = {
          overview: res.overview,
          courseBridgeExcerpt: res.courseBridgeExcerpt || '',
          sourceCitations: res.sourceCitations || [],
          keyConcepts: res.keyConcepts || [],
          prerequisites: res.prerequisites || [],
          pitfalls: res.pitfalls || [],
          codeOrExample: res.codeOrExample || '',
          interviewQuestions: res.interviewQuestions || [],
          resources: res.resources || [],
          practiceChecklist: (res.practiceChecklist || []).map((text) => ({
            id: uid('chk'),
            text,
            done: false,
          })),
          generatedAt: new Date().toISOString(),
        };

        onUpdateProfile((prev) => ({
          ...prev,
          mindMapNodes: prev.mindMapNodes.map((n) =>
            n.id === targetNode.id ? { ...n, detail } : n
          ),
          updatedAt: new Date().toISOString(),
        }));
      } catch (err) {
        setInlineDetailError(
          err instanceof Error ? err.message : 'Unable to generate node briefing right now.'
        );
      } finally {
        setLoadingDetailNodeId((curr) => (curr === targetNode.id ? null : curr));
      }
    },
    [loadingDetailNodeId, nodeMap, allCourses, activeSourcePayloads, profile, onUpdateProfile]
  );

  const handleSelectNodeAndBrief = useCallback(
    (node: MindMapNode) => {
      setSelectedId(node.id);
      setExpandError(null);
      setInlineDetailError(null);
      setInspectorTab('brief');

      if (autoBriefOnClick && !node.detail && !autoRequestedRef.current.has(node.id)) {
        autoRequestedRef.current.add(node.id);
        void generateNodeDetail(node);
      }
    },
    [autoBriefOnClick, generateNodeDetail]
  );

  const toggleCollapseNode = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleCollapseToLevel1 = () => {
    const level1WithKids = nodes
      .filter((n) => n.depth >= 1 && nodes.some((c) => c.parentId === n.id))
      .map((n) => n.id);
    setCollapsedIds(new Set(level1WithKids));
    setTimeout(() => centerView(), 40);
  };

  const handleExpandAllBranches = () => {
    setCollapsedIds(new Set());
    setTimeout(() => centerView(), 40);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-zoom-toolbar="true"]')) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && containerRef.current) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const rect = containerRef.current.getBoundingClientRect();
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      pinchStartRef.current = {
        dist,
        zoom,
        panX: pan.x,
        panY: pan.y,
        midX: (p1.x + p2.x) / 2 - rect.left,
        midY: (p1.y + p2.y) / 2 - rect.top,
      };
      setDraggingNode(null);
      setPanning(null);
      return;
    }

    if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failure on synthetic/touch events
    }
    setPanning({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, node: MindMapNode) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size >= 2) return;
    e.stopPropagation();
    if (layoutMode === 'notebook') {
      handleSelectNodeAndBrief(node);
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    handleSelectNodeAndBrief(node);
    setDraggingNode({
      id: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size >= 2 && pinchStartRef.current && containerRef.current) {
      const [p1, p2] = Array.from(activePointersRef.current.values()).slice(0, 2);
      const rect = containerRef.current.getBoundingClientRect();
      const curDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const curMidX = (p1.x + p2.x) / 2 - rect.left;
      const curMidY = (p1.y + p2.y) / 2 - rect.top;
      const start = pinchStartRef.current;
      const nextZoom = Math.max(0.35, Math.min(2, start.zoom * (curDist / start.dist)));
      const worldAnchorX = (start.midX - start.panX) / start.zoom;
      const worldAnchorY = (start.midY - start.panY) / start.zoom;
      setZoom(nextZoom);
      setPan({
        x: curMidX - worldAnchorX * nextZoom,
        y: curMidY - worldAnchorY * nextZoom,
      });
      return;
    }

    if (draggingNode && layoutMode === 'free') {
      const dx = (e.clientX - draggingNode.startClientX) / zoom;
      const dy = (e.clientY - draggingNode.startClientY) / zoom;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        const nextX = Math.round(draggingNode.origX + dx);
        const nextY = Math.round(draggingNode.origY + dy);
        onUpdateProfile((prev) => ({
          ...prev,
          mindMapNodes: prev.mindMapNodes.map((n) =>
            n.id === draggingNode.id ? { ...n, x: nextX, y: nextY } : n
          ),
        }));
      }
      return;
    }

    if (panning) {
      setPan({
        x: panning.origPanX + (e.clientX - panning.startClientX),
        y: panning.origPanY + (e.clientY - panning.startClientY),
      });
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e) {
      activePointersRef.current.delete(e.pointerId);
    } else {
      activePointersRef.current.clear();
    }
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    setDraggingNode(null);
    setPanning(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;
    const delta = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = Math.max(0.35, Math.min(2, zoom * delta));
    const ratio = nextZoom / zoom;
    setPan({
      x: pointerX - (pointerX - pan.x) * ratio,
      y: pointerY - (pointerY - pan.y) * ratio,
    });
    setZoom(nextZoom);
  };

  const updateSelectedNode = (
    patch: Partial<Pick<MindMapNode, 'label' | 'notes' | 'importance' | 'whyImportant'>>
  ) => {
    if (!selectedNode) return;
    onUpdateProfile((prev) => ({
      ...prev,
      mindMapNodes: prev.mindMapNodes.map((n) =>
        n.id === selectedNode.id ? { ...n, ...patch } : n
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddChild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !newChildLabel.trim()) return;
    const siblings = nodes.filter((n) => n.parentId === selectedNode.id);
    const dir = selectedNode.x < 0 ? -1 : 1;
    const newNode: MindMapNode = {
      id: uid('node'),
      parentId: selectedNode.id,
      label: newChildLabel.trim(),
      notes: '',
      x: selectedNode.x + dir * 265,
      y: selectedNode.y + (siblings.length - 0.5) * 96,
      depth: selectedNode.depth + 1,
      importance: newChildImportance,
    };
    onUpdateProfile((prev) => ({
      ...prev,
      mindMapNodes: [...prev.mindMapNodes, newNode],
      updatedAt: new Date().toISOString(),
    }));
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      next.delete(selectedNode.id);
      return next;
    });
    setNewChildLabel('');
    setSelectedId(newNode.id);
  };

  const handleDeleteNode = (nodeId: string) => {
    const target = nodeMap.get(nodeId);
    if (!target || target.parentId === null) return;

    const toDelete = new Set<string>([nodeId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const n of nodes) {
        if (n.parentId && toDelete.has(n.parentId) && !toDelete.has(n.id)) {
          toDelete.add(n.id);
          changed = true;
        }
      }
    }

    onUpdateProfile((prev) => ({
      ...prev,
      mindMapNodes: prev.mindMapNodes.filter((n) => !toDelete.has(n.id)),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedId(target.parentId);
  };

  const handleExpandWithAI = async () => {
    if (!selectedNode || isExpanding) return;
    setExpandError(null);
    setCoachInsight(null);
    setIsExpanding(true);

    try {
      const path = selectedAncestorPath.map((a) => a.label);
      const existingChildren = nodes
        .filter((n) => n.parentId === selectedNode.id)
        .map((n) => n.label);

      const res = await expandMindMapNodeWithAI({
        nodeLabel: selectedNode.label,
        nodeNotes: selectedNode.notes,
        ancestorPath: path,
        existingChildren,
        profile,
      });

      const dir = selectedNode.x < 0 ? -1 : 1;
      const newChildren: MindMapNode[] = (res.children || []).map((c, idx) => ({
        id: uid('node'),
        parentId: selectedNode.id,
        label: c.label,
        notes: c.notes,
        x: selectedNode.x + dir * 265,
        y: selectedNode.y + (idx - (res.children.length - 1) / 2) * 102,
        depth: selectedNode.depth + 1,
        aiGenerated: true,
        importance: idx === 0 ? 'must-know' : 'recommended',
        sourceUrl: selectedNode.sourceUrl,
      }));

      if (newChildren.length > 0) {
        const merged = autoLayoutMindMap([...nodes, ...newChildren]);
        onUpdateProfile((prev) => ({
          ...prev,
          mindMapNodes: merged,
          updatedAt: new Date().toISOString(),
        }));
        setCollapsedIds((prev) => {
          const next = new Set(prev);
          next.delete(selectedNode.id);
          return next;
        });
      }
      if (res.coachInsight) {
        setCoachInsight(res.coachInsight);
      }
    } catch (err: unknown) {
      setExpandError(err instanceof Error ? err.message : 'Unable to expand node right now.');
    } finally {
      setIsExpanding(false);
    }
  };

  // ==================== OPTIONAL SOURCES HANDLERS ====================
  const handleAddCustomSource = (e: React.FormEvent) => {
    e.preventDefault();
    let newSrc: MindMapSourceItem | null = null;
    const now = new Date().toISOString();

    if (newSourceKind === 'course') {
      const course = allCourses.find((c) => c.id === selectedCourseSourceId);
      if (!course) return;
      const summaryText = [
        course.subtitle,
        ...course.modules.map(
          (m) => `${m.title}: ${m.lessons.map((l) => l.title).join(', ')}`
        ),
      ].join('\n');
      newSrc = {
        id: uid('src'),
        kind: 'course',
        title: course.title,
        content: summaryText,
        courseId: course.id,
        enabled: true,
        addedAt: now,
      };
    } else if (newSourceKind === 'url') {
      const cleanUrl = newSourceUrl.trim();
      if (!cleanUrl) return;
      newSrc = {
        id: uid('src'),
        kind: 'url',
        title: newSourceTitle.trim() || cleanUrl.replace(/^https?:\/\//, '').slice(0, 48),
        url: cleanUrl,
        content: newSourceContent.trim() || `Reference documentation URL: ${cleanUrl}`,
        enabled: true,
        addedAt: now,
      };
    } else {
      if (!newSourceTitle.trim() && !newSourceContent.trim()) return;
      newSrc = {
        id: uid('src'),
        kind: 'notes',
        title: newSourceTitle.trim() || 'Custom Study Notes',
        content: newSourceContent.trim(),
        enabled: true,
        addedAt: now,
      };
    }

    onUpdateProfile((prev) => ({
      ...prev,
      mindMapSources: [newSrc!, ...(prev.mindMapSources || [])],
      updatedAt: now,
    }));
    setNewSourceTitle('');
    setNewSourceContent('');
    setNewSourceUrl('');
  };

  const handleUploadSourceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const newSrc: MindMapSourceItem = {
        id: uid('src'),
        kind: 'file',
        title: file.name,
        content: text.slice(0, 8000),
        enabled: true,
        addedAt: new Date().toISOString(),
      };
      onUpdateProfile((prev) => ({
        ...prev,
        mindMapSources: [newSrc, ...(prev.mindMapSources || [])],
        updatedAt: new Date().toISOString(),
      }));
    } catch {
      setSourceSynthError('Could not read the uploaded file. Please use a .txt, .md, .csv, or .json file.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleSourceEnabled = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      mindMapSources: (prev.mindMapSources || []).map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const removeSource = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      mindMapSources: (prev.mindMapSources || []).filter((s) => s.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSynthesizeMindMapFromSources = async () => {
    const topic = sourceFocusTopic.trim() || profile.targetRole || 'FDE Engineer';
    setSourceSynthError(null);
    setSynthesizingFromSources(true);
    try {
      const res = await generateMindMapFromSourcesWithAI({
        focusTopic: topic,
        sources: activeSourcePayloads,
        profile,
      });
      const builtNodes = buildMindMapNodesFromTree(res.mindMap, topic);
      onUpdateProfile((prev) => ({
        ...prev,
        mindMapNodes: builtNodes,
        updatedAt: new Date().toISOString(),
      }));
      autoRequestedRef.current.clear();
      setCollapsedIds(new Set());
      setSelectedId(builtNodes[0]?.id ?? null);
      setBlueprintNotice(
        `${res.summary} (${activeSourcePayloads.length} optional source${activeSourcePayloads.length === 1 ? '' : 's'} attached)`
      );
      setSourcesOpen(false);
      setTimeout(() => centerView(), 60);
    } catch (err) {
      setSourceSynthError(
        err instanceof Error ? err.message : 'Unable to generate mind map from sources right now.'
      );
    } finally {
      setSynthesizingFromSources(false);
    }
  };

  // ==================== DETAILED REPORT DOCUMENT HANDLERS ====================
  const handleOpenReportModal = () => {
    setReportAiError(null);
    const instant = buildInstantMindMapReportMarkdown(profile, nodes, savedSources, allCourses);
    setReportTitle(instant.title);
    setReportMarkdown(instant.markdown);
    setReportOpen(true);
  };

  const handleEnhanceReportWithAI = async () => {
    setReportAiError(null);
    setReportAiLoading(true);
    try {
      const rootNode = nodes.find((n) => n.parentId === null) || nodes[0];
      const outlineText = buildMindMapOutlineText(nodes);
      const matchedCourseTitles = Array.from(
        new Set(
          nodes.flatMap((n) =>
            findConnectedCourseMatches(n, [rootNode?.label || ''], allCourses, 1).map(
              (m) => `${m.course.title} (${m.lesson.title})`
            )
          )
        )
      ).slice(0, 8);

      const res = await generateMindMapReportWithAI({
        rootLabel: rootNode?.label || profile.targetRole || profile.name,
        outlineText,
        sources: activeSourcePayloads.map((s) => ({ title: s.title, kind: s.kind })),
        connectedCourses: matchedCourseTitles,
        profile,
      });

      setReportTitle(res.title);
      setReportMarkdown(res.markdown);
      onUpdateProfile((prev) => ({
        ...prev,
        mindMapLastReport: res,
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setReportAiError(
        err instanceof Error ? err.message : 'Unable to synthesize AI Executive Report right now.'
      );
    } finally {
      setReportAiLoading(false);
    }
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // ignore
    }
  };

  const handlePromoteToTask = () => {
    if (!selectedNode) return;
    const isCritical = selectedNode.importance === 'must-know';
    const newTask: TaskItem = {
      id: uid('task'),
      title: selectedNode.label,
      description:
        selectedNode.whyImportant || selectedNode.notes || 'Promoted from Interactive Mind Map.',
      impact: isCritical ? 10 : 8,
      speed: 8,
      urgent: isCritical,
      important: true,
      ruleTier: isCritical ? 'big' : 'medium',
      effort: '1h',
      category: isCritical ? 'Must-Know' : 'Mind Map',
      phaseIndex: 0,
      completed: false,
      pinnedToday: isCritical,
      createdAt: new Date().toISOString(),
    };
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      updatedAt: new Date().toISOString(),
    }));
    setPromotedId(selectedNode.id);
    setTimeout(() => setPromotedId(null), 2000);
  };

  const handleApplyCustomRoadmap = (
    result: CustomRoleRoadmapResponse,
    applyMode: RoadmapApplyMode
  ) => {
    const customMeta = {
      targetRole: result.meta.targetRole,
      currentSkills: result.meta.currentSkills,
      targetSkills: result.meta.targetSkills,
      experienceLevel: result.meta.experienceLevel,
      timeline: result.meta.timeline,
      generatedAt: new Date().toISOString(),
    };

    const nextMindMap = buildMindMapNodesFromTree(result.mindMap, result.meta.targetRole);
    const nextPhases = buildRoadmapPhasesFromPayload(result.roadmapPhases);

    onUpdateProfile((prev) => {
      let updatedNodes = prev.mindMapNodes;
      let updatedPhases = prev.roadmapPhases;

      if (applyMode === 'replace-both' || applyMode === 'replace-mindmap') {
        updatedNodes = nextMindMap;
      } else if (applyMode === 'merge-mindmap') {
        const root = prev.mindMapNodes.find((n) => n.parentId === null) ?? prev.mindMapNodes[0];
        if (root) {
          const branchId = uid('node');
          const mergedExtras: MindMapNode[] = [
            {
              id: branchId,
              parentId: root.id,
              label: `${result.meta.targetRole} Track`,
              notes: result.blueprintSummary,
              x: 0,
              y: 0,
              depth: 1,
              importance: 'must-know',
              aiGenerated: true,
            },
          ];
          (result.mindMap.branches || []).forEach((b) => {
            const subId = uid('node');
            mergedExtras.push({
              id: subId,
              parentId: branchId,
              label: b.label,
              notes: b.notes,
              x: 0,
              y: 0,
              depth: 2,
              importance: normalizeImportance(b.importance),
              whyImportant: b.whyImportant,
              aiGenerated: true,
            });
            (b.children || []).forEach((c) => {
              mergedExtras.push({
                id: uid('node'),
                parentId: subId,
                label: c.label,
                notes: c.notes,
                x: 0,
                y: 0,
                depth: 3,
                importance: normalizeImportance(c.importance),
                whyImportant: c.whyImportant,
                aiGenerated: true,
              });
            });
          });
          updatedNodes = autoLayoutMindMap([...prev.mindMapNodes, ...mergedExtras]);
        }
      }

      if (applyMode === 'replace-both' || applyMode === 'replace-roadmap') {
        updatedPhases = nextPhases;
      }

      return {
        ...prev,
        mindMapNodes: updatedNodes,
        roadmapPhases: updatedPhases,
        customRoadmapMeta: customMeta,
        updatedAt: new Date().toISOString(),
      };
    });

    autoRequestedRef.current.clear();
    setCollapsedIds(new Set());
    setBlueprintNotice(result.blueprintSummary);
    setTimeout(() => centerView(), 60);
  };

  if (detailPageNodeId) {
    return (
      <MindMapNodeDetailPage
        profile={profile}
        nodeId={detailPageNodeId}
        onUpdateProfile={onUpdateProfile}
        onBackToMap={() => setDetailPageNodeId(null)}
        onSelectNode={(id) => {
          setSelectedId(id);
          setDetailPageNodeId(id);
        }}
        onBuildProjectForTopic={onBuildProjectForTopic}
        onOpenCourseLesson={onOpenCourseLesson}
        onCreateCourseForTopic={onCreateCourseForTopic}
        onOpenSecurityLab={onOpenSecurityLab}
      />
    );
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-4 cq-panel">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
              Interactive Mind Map Studio
            </h1>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              {nodes.length} nodes · {activeSourcePayloads.length} source{activeSourcePayloads.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            NotebookLM-style collapsible knowledge tree — attach optional sources, click any node for instant detailed study notes &amp; connected course continuation, or export a full report document.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSourcesOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              sourcesOpen
                ? 'accent-soft-bg accent-border accent-text'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Optional Sources ({activeSourcePayloads.length})
          </button>

          <button
            type="button"
            onClick={handleOpenReportModal}
            disabled={nodes.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 accent-text" />
            Generate Report Doc
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg transition-opacity hover:opacity-95 whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Role &amp; Skills Blueprint
          </button>
        </div>
      </div>

      {/* Resume-Linked Mind Map Suggestions */}
      <ResumeInterlinkStrip
        profile={profile}
        bundle={interlinkBundle}
        onUpdateProfile={onUpdateProfile}
        featureLabel="Mind Map"
        subtitle="Add resume strengths and target role skill-gap branches while preserving custom nodes"
        items={interlinkBundle.suggestedMindMapBranches.map((branch) => ({
          id: branch.id,
          title: branch.label,
          detail: branch.notes,
          meta: `${branch.children.length} sub-topics · ${branch.importance}`,
          applied: branch.alreadyAdded,
          actionLabel: 'Add Branch',
          onApply: () =>
            onUpdateProfile((prev) => applyMindMapBranchToProfile(prev, branch)),
        }))}
        onApplyAll={() =>
          onUpdateProfile((prev) =>
            applyAllMindMapBranchesToProfile(prev, interlinkBundle.suggestedMindMapBranches)
          )
        }
        applyAllLabel="Add All Branches"
      />

      {blueprintNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{blueprintNotice}</span>
          <button
            type="button"
            onClick={() => setBlueprintNotice(null)}
            aria-label="Dismiss notice"
            className="p-0.5 hover:opacity-75"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ==================== NOTEBOOKLM OPTIONAL SOURCES DRAWER ==================== */}
      {sourcesOpen && (
        <section
          aria-label="Optional Mind Map Sources"
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Layers className="w-4 h-4 accent-text" />
                NotebookLM Grounding Sources (Optional)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Attach your resume, connected courses, notes, files, or doc URLs — then synthesize a fresh mind map or ground every clicked node&apos;s deep-dive briefing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSourcesOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Active Source List */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Attached Sources ({activeSourcePayloads.length} active)
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {/* Workspace Primary Resume Source Toggle */}
                {(interlinkBundle.hasResume || Boolean(profile.savedResumeText)) && (
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useResumeAsSource}
                      onChange={(e) => setUseResumeAsSource(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 accent-indigo-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {interlinkBundle.primaryResume?.title || 'Workspace Primary Resume'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Resume · {interlinkBundle.effectiveSkills.length} detected skills
                      </div>
                    </div>
                  </label>
                )}

                {savedSources.map((src) => (
                  <div
                    key={src.id}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40"
                  >
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={src.enabled}
                        onChange={() => toggleSourceEnabled(src.id)}
                        className="mt-0.5 rounded border-slate-300 accent-indigo-600"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {src.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize truncate">
                          {src.kind}
                          {src.url ? ` · ${src.url}` : ` · ${src.content.length} chars`}
                        </div>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => removeSource(src.id)}
                      aria-label={`Remove source ${src.title}`}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {savedSources.length === 0 && !interlinkBundle.hasResume && !profile.savedResumeText && (
                  <div className="p-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    No optional sources attached yet. Add notes, a course, a file, or a doc URL on the right — or generate directly from any Focus Topic below.
                  </div>
                )}
              </div>

              {/* Synthesize From Sources Bar */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Focus Topic / Target Role (e.g., FDE Engineer, AI Evals, System Design)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sourceFocusTopic}
                    onChange={(e) => setSourceFocusTopic(e.target.value)}
                    placeholder="e.g., FDE Engineer (Forward Deployed Engineer)"
                    className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                  <button
                    type="button"
                    disabled={synthesizingFromSources}
                    onClick={handleSynthesizeMindMapFromSources}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {synthesizingFromSources ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Synthesizing…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Generate Mind Map
                      </>
                    )}
                  </button>
                </div>
                {sourceSynthError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{sourceSynthError}</p>
                )}
              </div>
            </div>

            {/* Right: Add New Optional Source */}
            <form
              onSubmit={handleAddCustomSource}
              className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  {(
                    [
                      { id: 'notes', label: 'Notes / JD' },
                      { id: 'course', label: 'Connected Course' },
                      { id: 'url', label: 'Web / Docs URL' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNewSourceKind(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        newSourceKind === tab.id
                          ? 'accent-soft-bg accent-text'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <input
                  ref={sourceFileRef}
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={handleUploadSourceFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => sourceFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload .md / .txt
                </button>
              </div>

              {newSourceKind === 'course' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Attach an existing Course from Courses Hub
                  </label>
                  <select
                    value={selectedCourseSourceId}
                    onChange={(e) => setSelectedCourseSourceId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {allCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.category} · {c.level})
                      </option>
                    ))}
                  </select>
                </div>
              ) : newSourceKind === 'url' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newSourceTitle}
                    onChange={(e) => setNewSourceTitle(e.target.value)}
                    placeholder="Source title (e.g., Python FastAPI Docs)"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="url"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    placeholder="https://docs.python.org/3/..."
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <textarea
                    rows={2}
                    value={newSourceContent}
                    onChange={(e) => setNewSourceContent(e.target.value)}
                    placeholder="Optional key excerpt or summary from this URL..."
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newSourceTitle}
                    onChange={(e) => setNewSourceTitle(e.target.value)}
                    placeholder="Source title (e.g., Palantir FDE Job Description, System Design Notes)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <textarea
                    rows={3}
                    value={newSourceContent}
                    onChange={(e) => setNewSourceContent(e.target.value)}
                    placeholder="Paste job description, lecture notes, syllabus, or technical spec to ground the mind map..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Attach Source
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* ==================== TOOLBAR: NOTEBOOKLM TREE CONTROLS + FILTER + SEARCH ==================== */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Layout Mode Toggle */}
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setLayoutMode('notebook')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                layoutMode === 'notebook'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Notebook Tree
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('free')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                layoutMode === 'free'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Free Drag
            </button>
          </div>

          {layoutMode === 'notebook' && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleExpandAllBranches}
                className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={handleCollapseToLevel1}
                className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Collapse Branches
              </button>
            </div>
          )}

          {/* Priority Filter */}
          <div className="inline-flex items-center gap-1 text-[11px]">
            {(
              [
                { id: 'all', label: `All (${nodes.length})` },
                { id: 'must-know', label: `★ Must-Know (${importanceCounts.mustKnow.length})` },
                { id: 'recommended', label: `Recommended (${importanceCounts.recommended.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setImportanceFilter(f.id)}
                className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  importanceFilter === f.id
                    ? 'accent-soft-bg accent-text'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find node (e.g. Python)…"
              className="w-40 sm:w-48 pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={autoBriefOnClick}
              onChange={(e) => setAutoBriefOnClick(e.target.checked)}
              className="rounded border-slate-300 accent-indigo-600"
            />
            Auto-brief on click
          </label>
        </div>
      </div>

      {/* ==================== MAIN SPLIT WORKSPACE: CANVAS (LEFT) + NOTEBOOKLM BRIEFING & COURSE BRIDGE (RIGHT) ==================== */}
      <div
        role="tablist"
        aria-label="Mind map workspace panels"
        className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mindMapMobilePane === 'canvas'}
          onClick={() => setMindMapMobilePane('canvas')}
          className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
            mindMapMobilePane === 'canvas'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Mind Map Canvas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mindMapMobilePane === 'brief'}
          onClick={() => setMindMapMobilePane('brief')}
          className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors truncate ${
            mindMapMobilePane === 'brief'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Deep Brief &amp; Edit
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Interactive Canvas */}
        <div
          ref={containerRef}
          data-no-page-swipe="true"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`lg:col-span-7 min-w-0 relative h-[calc(100dvh-64px)] min-h-[300px] max-h-[760px] touch-none bg-slate-50/90 dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden select-none cursor-grab active:cursor-grabbing ${
            mindMapMobilePane === 'canvas' ? 'block' : 'hidden lg:block'
          }`}
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(148,163,184,0.22) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        >
          {/* Floating Zoom & Fit Controls (bottom-right docked) */}
          <div
            data-zoom-toolbar="true"
            className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-white/95 dark:bg-[#111827]/95 border border-slate-200 dark:border-slate-800 rounded-lg p-1 backdrop-blur-xs shadow-sm"
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.35, z * 0.86))}
              title="Zoom out"
              aria-label="Zoom out"
              className="touch-exempt p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono-num text-slate-500 px-1.5">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, z * 1.15))}
              title="Zoom in"
              aria-label="Zoom in"
              className="touch-exempt p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={centerView}
              title="Fit to screen"
              aria-label="Fit to screen"
              className="touch-exempt p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Subtle Bottom-Left Hint + Mobile Brief Trigger */}
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 max-w-[calc(100%-175px)]">
            <div className="hidden sm:block px-2.5 py-1 rounded-lg bg-white/90 dark:bg-[#111827]/90 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 pointer-events-none truncate">
              Pinch or scroll to zoom · click node for study brief
              {layoutMode === 'notebook' && notebookLayout.hiddenCount > 0
                ? ` · ${notebookLayout.hiddenCount} collapsed`
                : ''}
            </div>
            {selectedNode && (
              <button
                type="button"
                data-zoom-toolbar="true"
                onClick={() => setMindMapMobilePane('brief')}
                className="lg:hidden touch-exempt inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg accent-bg text-white text-[11px] font-semibold shadow-sm truncate max-w-full"
              >
                <span className="truncate">Brief: {selectedNode.label}</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </button>
            )}
          </div>

          {/* Empty State */}
          {nodes.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10">
              <GitFork className="w-8 h-8 text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Your Mind Map is empty
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Open Optional Sources to synthesize a NotebookLM-style mind map from your resume, notes, or any role (like FDE Engineer), or launch the Role &amp; Skills Blueprint.
              </p>
              <button
                type="button"
                onClick={() => setSourcesOpen(true)}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate from Sources / Topic
              </button>
            </div>
          )}

          {/* Transformed Graph Layer */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Smooth Cubic Bezier Curves */}
            <svg
              className="overflow-visible absolute top-0 left-0 pointer-events-none"
              width="1"
              height="1"
            >
              {layoutMode === 'notebook'
                ? notebookLayout.edges.map(({ parent, child, branchIndex }) => {
                    const startX = parent.x + NODE_WIDTH / 2;
                    const startY = parent.y;
                    const endX = child.x - NODE_WIDTH / 2;
                    const endY = child.y;
                    const midX = (startX + endX) / 2;
                    const style = BRANCH_STYLES[Math.max(0, branchIndex) % BRANCH_STYLES.length];
                    const isActiveEdge =
                      selectedId === child.node.id || selectedId === parent.node.id;
                    return (
                      <path
                        key={`${parent.node.id}-${child.node.id}`}
                        d={`M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`}
                        fill="none"
                        stroke={style.stroke}
                        strokeOpacity={isActiveEdge ? 0.95 : 0.45}
                        strokeWidth={isActiveEdge ? 2.6 : 1.8}
                      />
                    );
                  })
                : freeEdges.map(({ parent, child }) => {
                    const midX = (parent.x + child.x) / 2;
                    return (
                      <path
                        key={`${parent.id}-${child.id}`}
                        d={`M ${parent.x} ${parent.y} C ${midX} ${parent.y}, ${midX} ${child.y}, ${child.x} ${child.y}`}
                        fill="none"
                        stroke="currentColor"
                        className="text-slate-300 dark:text-slate-700"
                        strokeWidth={2}
                      />
                    );
                  })}
            </svg>

            {/* Nodes */}
            {(layoutMode === 'notebook'
              ? notebookLayout.visibleNodes
              : nodes.map((n) => ({
                  node: n,
                  x: n.x,
                  y: n.y,
                  depth: n.depth,
                  childCount: nodes.filter((k) => k.parentId === n.id).length,
                  visibleChildCount: nodes.filter((k) => k.parentId === n.id).length,
                  isCollapsed: false,
                  branchIndex: Math.max(0, n.depth - 1),
                }))
            ).map((entry) => {
              const { node, x, y, childCount, isCollapsed, branchIndex } = entry;
              const isRoot = node.parentId === null;
              const isSelected = selectedId === node.id;
              const imp: TopicImportance = node.importance || 'recommended';
              const matchesFilter =
                importanceFilter === 'all' || isRoot || imp === importanceFilter;
              const matchesSearch =
                !normalizedSearch ||
                node.label.toLowerCase().includes(normalizedSearch) ||
                node.notes.toLowerCase().includes(normalizedSearch);
              const dimmed = !matchesFilter || !matchesSearch;
              const branchStyle = BRANCH_STYLES[Math.max(0, branchIndex) % BRANCH_STYLES.length];
              const isLoadingThis = loadingDetailNodeId === node.id;

              return (
                <div
                  key={node.id}
                  data-node-card="true"
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  style={{
                    width: NODE_WIDTH,
                    minHeight: NODE_HEIGHT,
                    left: x - NODE_WIDTH / 2,
                    top: y - NODE_HEIGHT / 2,
                  }}
                  className={`pointer-events-auto absolute rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer ${
                    dimmed ? 'opacity-25' : 'opacity-100'
                  } ${
                    isRoot
                      ? 'accent-bg text-white border-transparent shadow-md'
                      : isSelected
                        ? 'bg-white dark:bg-[#141D33] border-indigo-500 ring-2 ring-indigo-500/30 shadow-md text-slate-900 dark:text-slate-100'
                        : `${branchStyle.chipBg} hover:shadow-sm text-slate-900 dark:text-slate-100`
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-0.5">
                    {!isRoot ? (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold tracking-tight ${IMPORTANCE_META[imp].textClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${branchStyle.dot}`} />
                        {imp === 'must-know' ? '★ Must-Know' : IMPORTANCE_META[imp].short}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                        Root Knowledge Map
                      </span>
                    )}

                    <span
                      className={`text-[10px] font-mono-num flex items-center gap-1 ${
                        isRoot ? 'text-white/80' : 'text-slate-400'
                      }`}
                    >
                      {isLoadingThis ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : node.detail ? (
                        'Brief Ready'
                      ) : null}
                    </span>
                  </div>

                  <div className="text-xs font-semibold leading-snug line-clamp-2 pr-3">
                    {node.label}
                  </div>

                  {node.notes && (
                    <div
                      className={`text-[11px] mt-0.5 line-clamp-1 ${
                        isRoot ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {node.notes}
                    </div>
                  )}

                  {/* NotebookLM-style +/- Collapse/Expand Button on Right Edge */}
                  {layoutMode === 'notebook' && childCount > 0 && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => toggleCollapseNode(e, node.id)}
                      title={
                        isCollapsed
                          ? `Expand ${childCount} sub-topics`
                          : `Collapse ${childCount} sub-topics`
                      }
                      aria-label={isCollapsed ? 'Expand branch' : 'Collapse branch'}
                      className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 shadow-xs flex items-center justify-center hover:border-indigo-500 hover:text-indigo-600 transition-colors"
                    >
                      {isCollapsed ? (
                        <span className="text-[10px] font-mono-num font-bold">{childCount}</span>
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ==================== RIGHT PANEL: INSTANT NODE DEEP-DIVE + COURSE CONTINUATION ==================== */}
        <aside
          className={`lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex-col justify-between gap-4 lg:max-h-[calc(100dvh-64px)] lg:overflow-y-auto ${
            mindMapMobilePane === 'brief' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {selectedNode ? (
            <div className="space-y-4">
              {/* Node Header + Inspector Tab Switcher */}
              <div className="space-y-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedAncestorPath.map((a, i) => (
                    <React.Fragment key={a.id}>
                      {i > 0 && <ChevronRight className="w-3 h-3 shrink-0" />}
                      <button
                        type="button"
                        onClick={() => focusNodeOnCanvas(a)}
                        className={
                          a.id === selectedNode.id
                            ? 'font-semibold text-slate-900 dark:text-slate-100'
                            : 'hover:underline'
                        }
                      >
                        {a.label}
                      </button>
                    </React.Fragment>
                  ))}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {selectedNode.label}
                  </h2>

                  <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspectorTab('brief')}
                      className={`px-2 py-1 rounded-md font-medium ${
                        inspectorTab === 'brief'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Deep Brief
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectorTab('edit')}
                      className={`px-2 py-1 rounded-md font-medium ${
                        inspectorTab === 'edit'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Edit Node
                    </button>
                  </div>
                </div>
              </div>

              {inspectorTab === 'brief' ? (
                <div className="space-y-4">
                  {/* Detailed Briefing Body */}
                  {loadingDetailNodeId === selectedNode.id ? (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                      <Loader2 className="w-4 h-4 animate-spin accent-text shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Generating detailed briefing for &ldquo;{selectedNode.label}&rdquo;…
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Grounding in {activeSourcePayloads.length} source(s) and mapping connected courses.
                        </div>
                      </div>
                    </div>
                  ) : selectedNode.detail ? (
                    <div className="space-y-3">
                      <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {selectedNode.detail.overview}
                      </div>

                      {selectedNode.detail.courseBridgeExcerpt && (
                        <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-1">
                          <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5" />
                            Core Course Material Excerpt
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {selectedNode.detail.courseBridgeExcerpt}
                          </p>
                        </div>
                      )}

                      {/* Key Concepts Preview */}
                      {selectedNode.detail.keyConcepts.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Key Mechanics ({selectedNode.detail.keyConcepts.length})
                          </div>
                          <div className="space-y-1.5">
                            {selectedNode.detail.keyConcepts.slice(0, 3).map((kc, i) => (
                              <div
                                key={i}
                                className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800"
                              >
                                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {kc.title}
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                                  {kc.explanation}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Source Citations */}
                      {selectedNode.detail.sourceCitations &&
                        selectedNode.detail.sourceCitations.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                            <Link2 className="w-3 h-3 shrink-0" />
                            <span className="font-medium">Sources:</span>
                            <span>{selectedNode.detail.sourceCitations.join(' · ')}</span>
                          </div>
                        )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setDetailPageNodeId(selectedNode.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Open Full Study Page (Code &amp; Q&amp;A)
                        </button>
                        <button
                          type="button"
                          onClick={() => void generateNodeDetail(selectedNode)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Sparkles className="w-3 h-3" />
                          Refresh Brief
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedNode.notes && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {selectedNode.notes}
                        </p>
                      )}
                      {selectedNode.whyImportant && (
                        <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg p-2.5">
                          <strong>Why it matters:</strong> {selectedNode.whyImportant}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void generateNodeDetail(selectedNode)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Generate Detailed Briefing &amp; Study Material
                      </button>
                    </div>
                  )}

                  {inlineDetailError && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{inlineDetailError}</span>
                    </div>
                  )}

                  {/* ==================== CONNECTED COURSE CONTINUATION RESOURCES ==================== */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 accent-text" />
                        Continue Learning in Connected Courses
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-400">
                        {connectedCourseMatches.length} matched
                      </span>
                    </div>

                    {connectedCourseMatches.length > 0 ? (
                      <div className="space-y-2">
                        {connectedCourseMatches.map((match) => (
                          <div
                            key={`${match.course.id}-${match.lesson.id}`}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {match.course.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  Lesson: <strong className="text-slate-700 dark:text-slate-200">{match.lesson.title}</strong> ({match.lesson.duration})
                                </div>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                              {match.previewExcerpt}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <span className="text-[10px] font-mono-num text-slate-400">
                                {match.matchReason}
                              </span>
                              {onOpenCourseLesson && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenCourseLesson(match.course.id, match.lesson.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold accent-text accent-soft-bg border accent-border rounded-lg hover:opacity-90 whitespace-nowrap"
                                >
                                  Continue Full Lesson
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          No existing course directly covers <strong>{selectedNode.label}</strong> yet. Generate a dedicated interactive course with lessons, code labs &amp; capstone projects.
                        </p>
                        {onCreateCourseForTopic && (
                          <button
                            type="button"
                            onClick={() =>
                              onCreateCourseForTopic(
                                selectedNode.label,
                                selectedNode.notes ||
                                  `Deep mastery of ${selectedNode.label} for ${profile.targetRole || 'my target role'}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold accent-text accent-soft-bg border accent-border rounded-lg"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Create Dedicated Course for {selectedNode.label} →
                          </button>
                        )}
                      </div>
                    )}

                    {/* Security Lab / Well-Kept Secrets Cross-Link when relevant */}
                    {matchingSecurityTopic && onOpenSecurityLab && (
                      <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span className="truncate">{matchingSecurityTopic.chapterTitle}</span>
                          </div>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300/90 mt-0.5">
                            {matchingSecurityTopic.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenSecurityLab(matchingSecurityTopic.chapterId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
                        >
                          Open Lab
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick Actions Row: Expand Sub-Branches + Promote Task + Build Project */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleExpandWithAI}
                        disabled={isExpanding}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {isExpanding ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5 accent-text" />
                        )}
                        Expand Sub-Nodes
                      </button>

                      <button
                        type="button"
                        onClick={handlePromoteToTask}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {promotedId === selectedNode.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            Added to Matrix
                          </>
                        ) : (
                          <>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Send to Matrix
                          </>
                        )}
                      </button>
                    </div>

                    {onBuildProjectForTopic && (
                      <button
                        type="button"
                        onClick={() =>
                          onBuildProjectForTopic(
                            selectedNode.label,
                            selectedNode.detail?.overview || selectedNode.notes
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Build Hands-On Project for &ldquo;{selectedNode.label}&rdquo; →
                      </button>
                    )}

                    {expandError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">{expandError}</p>
                    )}
                    {coachInsight && (
                      <div className="p-2.5 rounded-lg accent-soft-bg border accent-border text-xs text-slate-800 dark:text-slate-200">
                        <span className="font-semibold accent-text">
                          {COACH_TONE_META[profile.preferences.coachTone].shortLabel}:{' '}
                        </span>
                        {coachInsight}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* ==================== EDIT NODE TAB ==================== */
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Node title
                    </label>
                    <input
                      type="text"
                      value={selectedNode.label}
                      onChange={(e) => updateSelectedNode({ label: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>

                  {selectedNode.parentId !== null && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Topic priority tier
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['must-know', 'recommended', 'optional'] as TopicImportance[]).map(
                          (tier) => {
                            const active = (selectedNode.importance || 'recommended') === tier;
                            return (
                              <button
                                key={tier}
                                type="button"
                                onClick={() => updateSelectedNode({ importance: tier })}
                                className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                                  active
                                    ? tier === 'must-know'
                                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-800 dark:text-amber-200'
                                      : 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {tier === 'must-know' ? '★ Must-Know' : IMPORTANCE_META[tier].short}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Why it matters
                    </label>
                    <input
                      type="text"
                      value={selectedNode.whyImportant || ''}
                      onChange={(e) => updateSelectedNode({ whyImportant: e.target.value })}
                      placeholder="Interview or production impact..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Study &amp; execution notes
                    </label>
                    <textarea
                      rows={3}
                      value={selectedNode.notes}
                      onChange={(e) => updateSelectedNode({ notes: e.target.value })}
                      placeholder="Capture key concepts, architecture notes, or goals..."
                      className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>

                  {/* Manual Add Child */}
                  <form
                    onSubmit={handleAddChild}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Add child branch
                      </label>
                      <select
                        value={newChildImportance}
                        onChange={(e) => setNewChildImportance(e.target.value as TopicImportance)}
                        className="text-[11px] bg-transparent text-slate-600 dark:text-slate-300 outline-none"
                      >
                        <option value="must-know">★ Must-Know</option>
                        <option value="recommended">Recommended</option>
                        <option value="optional">Optional</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newChildLabel}
                        onChange={(e) => setNewChildLabel(e.target.value)}
                        placeholder="e.g., Python AsyncIO, RAG Evals..."
                        className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                      />
                      <button
                        type="submit"
                        disabled={!newChildLabel.trim()}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </form>

                  {selectedNode.parentId !== null && (
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteNode(selectedNode.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete branch &amp; children
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400 space-y-2">
              <SlidersHorizontal className="w-6 h-6 mx-auto text-slate-400" />
              <p>Click any node on the mind map to open its detailed study briefing and connected courses.</p>
            </div>
          )}
        </aside>
      </div>

      {/* Dedicated Separate Section: Critical / Must-Know Mind Map Topics */}
      {importanceCounts.mustKnow.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-amber-300/80 dark:border-amber-700/50 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-current" />
                Must-Know Critical Topics
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any essential topic to jump directly to its node and load its study briefing &amp; course continuation.
              </p>
            </div>
            <span className="text-xs font-mono-num text-amber-700 dark:text-amber-300 font-semibold">
              {importanceCounts.mustKnow.length} essentials
            </span>
          </div>

          <div className="auto-grid gap-3">
            {importanceCounts.mustKnow.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  focusNodeOnCanvas(node);
                  handleSelectNodeAndBrief(node);
                  setMindMapMobilePane('canvas');
                }}
                className={`min-w-0 p-3 rounded-xl border text-left transition-colors ${
                  selectedId === node.id
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-500'
                    : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                  <span className="truncate">{node.label}</span>
                  <Star className="w-3 h-3 text-amber-500 fill-current shrink-0" />
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                  {node.whyImportant || node.notes || 'Core must-know foundation.'}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ==================== DETAILED MIND MAP REPORT DOCUMENT MODAL ==================== */}
      {reportOpen && (
        <ModalPortal onEscape={() => setReportOpen(false)}>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Detailed Mind Map Study Report Document"
            onClick={(e) => {
              if (e.target === e.currentTarget) setReportOpen(false);
            }}
          >
            <div className="w-full max-w-4xl max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
              {/* Modal Header */}
              <div className="shrink-0 sticky top-0 z-10 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                    {reportTitle}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    Complete structured study document covering all {nodes.length} nodes, sources &amp; connected course continuations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  aria-label="Close report document"
                  className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {reportAiError && (
                <div className="mx-5 mt-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 shrink-0">
                  {reportAiError}
                </div>
              )}

              {/* Report Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
                {reportMarkdown.split('\n').map((line, i) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={i} className="h-2" />;
                  if (trimmed === '---') {
                    return <hr key={i} className="my-3 border-slate-200 dark:border-slate-800" />;
                  }
                  if (trimmed.startsWith('# ')) {
                    return (
                      <h1
                        key={i}
                        className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-200 dark:border-slate-800"
                      >
                        {trimmed.slice(2)}
                      </h1>
                    );
                  }
                  if (trimmed.startsWith('## ')) {
                    return (
                      <h2
                        key={i}
                        className="font-display text-base font-bold text-slate-900 dark:text-slate-100 pt-3"
                      >
                        {trimmed.slice(3)}
                      </h2>
                    );
                  }
                  if (trimmed.startsWith('### ')) {
                    return (
                      <h3
                        key={i}
                        className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 pt-2"
                      >
                        {trimmed.slice(4)}
                      </h3>
                    );
                  }
                  if (trimmed.startsWith('> ')) {
                    return (
                      <div
                        key={i}
                        className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400"
                      >
                        {trimmed.slice(2).replace(/\*\*/g, '')}
                      </div>
                    );
                  }
                  if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
                    const indent = line.search(/\S/);
                    return (
                      <div
                        key={i}
                        style={{ paddingLeft: Math.min(36, Math.max(0, indent * 6)) }}
                        className="flex items-start gap-2 text-xs sm:text-sm"
                      >
                        <span className="accent-text font-bold mt-0.5">•</span>
                        <span>{trimmed.replace(/^([-*]|\d+\.)\s+/, '').replace(/\*\*/g, '')}</span>
                      </div>
                    );
                  }
                  return (
                    <p key={i} className="text-xs sm:text-sm">
                      {trimmed.replace(/\*\*/g, '')}
                    </p>
                  );
                })}
              </div>

              {/* Sticky Footer Actions */}
              <div className="shrink-0 sticky bottom-0 z-10 px-5 py-3 bg-slate-50 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={reportAiLoading}
                  onClick={handleEnhanceReportWithAI}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
                >
                  {reportAiLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Synthesizing AI Executive Briefing…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Synthesize Full AI Briefing Document
                    </>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    {copiedReport ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.md`,
                        reportMarkdown,
                        'text/markdown;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .md
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const html = buildPrintableReportHtml(reportTitle, reportMarkdown);
                      downloadTextFile(
                        `${reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.html`,
                        html,
                        'text/html;charset=utf-8'
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border accent-border accent-soft-bg accent-text"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Export Printable Doc (.html)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Custom Role & Skills Roadmap Generator Modal */}
      <CustomRoadmapGeneratorModal
        isOpen={pickerOpen}
        defaultApplyMode="replace-both"
        profile={profile}
        onClose={() => setPickerOpen(false)}
        onGenerated={handleApplyCustomRoadmap}
      />
    </div>
  );
}
