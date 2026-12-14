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
} from 'lucide-react';
import {
  COACH_TONE_META,
  MindMapNode,
  MindMapNodeDetail,
  TaskItem,
  TopicImportance,
  WorkspaceProfile,
} from '../types';
import {
  autoLayoutMindMap,
  buildMindMapNodesFromTree,
  buildRoadmapPhasesFromPayload,
  normalizeImportance,
  uid,
} from '../utils/workspaceHelpers';
import {
  CustomRoleRoadmapResponse,
  expandMindMapNodeWithAI,
  generateMindMapNodeDetailWithAI,
} from '../services/aiClient';
import {
  CustomRoadmapGeneratorModal,
  RoadmapApplyMode,
} from './CustomRoadmapGeneratorModal';
import { MindMapNodeDetailPage } from './MindMapNodeDetailPage';

interface MindMapViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onBuildProjectForTopic?: (topicTitle: string, topicNotes: string) => void;
}

const NODE_WIDTH = 220;
const NODE_HEIGHT = 76;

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
}: MindMapViewProps) {
  const nodes = profile.mindMapNodes;
  const containerRef = useRef<HTMLDivElement>(null);

  const [selectedId, setSelectedId] = useState<string | null>(nodes[0]?.id ?? null);
  const [detailPageNodeId, setDetailPageNodeId] = useState<string | null>(null);
  const [loadingInlineDetail, setLoadingInlineDetail] = useState(false);
  const [inlineDetailError, setInlineDetailError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.9);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [initializedCenter, setInitializedCenter] = useState(false);
  const [importanceFilter, setImportanceFilter] = useState<'all' | TopicImportance>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [blueprintNotice, setBlueprintNotice] = useState<string | null>(null);

  // Drag states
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

  // Inspector states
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

  const centerView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (nodes.length === 0) {
      setPan({ x: rect.width / 2, y: rect.height / 2 });
      setZoom(0.9);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x - NODE_WIDTH / 2);
      maxX = Math.max(maxX, n.x + NODE_WIDTH / 2);
      minY = Math.min(minY, n.y - NODE_HEIGHT / 2);
      maxY = Math.max(maxY, n.y + NODE_HEIGHT / 2);
    }
    const contentW = Math.max(300, maxX - minX + 120);
    const contentH = Math.max(240, maxY - minY + 120);
    const scale = Math.max(
      0.42,
      Math.min(1.02, Math.min(rect.width / contentW, rect.height / contentH))
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    setZoom(scale);
    setPan({
      x: rect.width / 2 - midX * scale,
      y: rect.height / 2 - midY * scale,
    });
  }, [nodes]);

  const focusNodeOnCanvas = useCallback(
    (node: MindMapNode) => {
      setSelectedId(node.id);
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const targetZoom = Math.max(zoom, 0.9);
      setZoom(targetZoom);
      setPan({
        x: rect.width / 2 - node.x * targetZoom,
        y: rect.height / 2 - node.y * targetZoom,
      });
    },
    [zoom]
  );

  useEffect(() => {
    if (!initializedCenter && containerRef.current) {
      centerView();
      setInitializedCenter(true);
    }
  }, [initializedCenter, centerView]);

  useEffect(() => {
    setInitializedCenter(false);
  }, [profile.id]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, MindMapNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) ?? null : null;

  const edges = useMemo(() => {
    return nodes
      .filter((n) => n.parentId && nodeMap.has(n.parentId))
      .map((child) => {
        const parent = nodeMap.get(child.parentId!)!;
        return { parent, child };
      });
  }, [nodes, nodeMap]);

  const importanceCounts = useMemo(() => {
    const nonRoot = nodes.filter((n) => n.parentId !== null);
    return {
      mustKnow: nonRoot.filter((n) => n.importance === 'must-know'),
      recommended: nonRoot.filter((n) => !n.importance || n.importance === 'recommended'),
      optional: nonRoot.filter((n) => n.importance === 'optional'),
    };
  }, [nodes]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPanning({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, node: MindMapNode) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedId(node.id);
    setExpandError(null);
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
    if (draggingNode) {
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

  const handlePointerUp = () => {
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

  const handleAutoLayout = () => {
    const laidOut = autoLayoutMindMap(nodes);
    onUpdateProfile((prev) => ({
      ...prev,
      mindMapNodes: laidOut,
      updatedAt: new Date().toISOString(),
    }));
    setTimeout(() => centerView(), 30);
  };

  const handleExpandWithAI = async () => {
    if (!selectedNode || isExpanding) return;
    setExpandError(null);
    setCoachInsight(null);
    setIsExpanding(true);

    try {
      const path: string[] = [];
      let cursor: MindMapNode | undefined = selectedNode;
      while (cursor) {
        path.unshift(cursor.label);
        cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : undefined;
      }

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

  const handleGenerateInlineDetail = async () => {
    if (!selectedNode || loadingInlineDetail) return;
    setInlineDetailError(null);
    setLoadingInlineDetail(true);
    try {
      const path: string[] = [];
      let cursor: MindMapNode | undefined = selectedNode;
      while (cursor) {
        path.unshift(cursor.label);
        cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : undefined;
      }

      const res = await generateMindMapNodeDetailWithAI({
        nodeLabel: selectedNode.label,
        nodeNotes: selectedNode.notes,
        whyImportant: selectedNode.whyImportant,
        importance: selectedNode.importance,
        ancestorPath: path,
        sourceUrl: selectedNode.sourceUrl,
        profile,
      });

      const detail: MindMapNodeDetail = {
        overview: res.overview,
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
          n.id === selectedNode.id ? { ...n, detail } : n
        ),
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setInlineDetailError(
        err instanceof Error ? err.message : 'Unable to generate embedded topic guide.'
      );
    } finally {
      setLoadingInlineDetail(false);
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
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Interactive Mind Map
            </h1>
            {profile.customRoadmapMeta?.targetRole && (
              <span className="text-xs font-mono-num accent-text">
                · {profile.customRoadmapMeta.targetRole}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
            {nodes.length} nodes · {importanceCounts.mustKnow.length} Must-Know · Drag canvas to pan · Click any node to edit or mark importance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Custom Role &amp; Skills Map
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.35, z - 0.12))}
              title="Zoom out"
              aria-label="Zoom out"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-1.5 text-xs font-mono-num text-slate-600 dark:text-slate-400 min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, z + 0.12))}
              title="Zoom in"
              aria-label="Zoom in"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={centerView}
              title="Fit to screen"
              aria-label="Fit to screen"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleAutoLayout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <GitFork className="w-3.5 h-3.5" />
              Auto-Layout
            </button>
          </div>
        </div>
      </div>

      {blueprintNotice && (
        <div className="p-3.5 rounded-xl accent-soft-bg border accent-border flex items-start justify-between gap-3 text-xs text-slate-800 dark:text-slate-200">
          <p className="leading-relaxed">
            <strong className="accent-text">Custom Role &amp; Skills Map Ready: </strong>
            {blueprintNotice}
          </p>
          <button
            type="button"
            onClick={() => setBlueprintNotice(null)}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Importance Filter & Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {(
            [
              { id: 'all', label: `All Topics (${nodes.length - 1})` },
              {
                id: 'must-know',
                label: `★ Must-Know (${importanceCounts.mustKnow.length})`,
              },
              {
                id: 'recommended',
                label: `Recommended (${importanceCounts.recommended.length})`,
              },
              {
                id: 'optional',
                label: `Optional (${importanceCounts.optional.length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setImportanceFilter(f.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                importanceFilter === f.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
            <Star className="w-3 h-3 fill-current" /> Must-Know Core
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            ● Recommended
          </span>
          <span className="inline-flex items-center gap-1">◌ Optional Deep Dive</span>
        </div>
      </div>

      {/* Main Split: Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Interactive Canvas */}
        <div
          ref={containerRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className="xl:col-span-8 relative h-[480px] sm:h-[560px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1320] mindmap-grid overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
        >
          {nodes.length === 0 && (
            <div className="absolute inset-0 z-10 flex items-center justify-center p-6 pointer-events-auto">
              <div className="max-w-sm w-full bg-white/95 dark:bg-[#111827]/95 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3 shadow-sm">
                <div className="w-10 h-10 rounded-xl accent-soft-bg accent-text flex items-center justify-center mx-auto">
                  <GitFork className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Your Mind Map is Empty
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Start from a single goal node or generate a full custom role &amp; skills map tailored to your objective.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const rootId = uid('node');
                      const rootNode: MindMapNode = {
                        id: rootId,
                        parentId: null,
                        label: profile.targetRole?.trim() || profile.name || 'Primary Goal',
                        notes: 'Click to edit or add child branches.',
                        x: 380,
                        y: 220,
                        depth: 0,
                        importance: 'must-know',
                      };
                      onUpdateProfile((prev) => ({
                        ...prev,
                        mindMapNodes: [rootNode],
                        updatedAt: new Date().toISOString(),
                      }));
                      setSelectedId(rootId);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Root Node
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate Role Map
                  </button>
                </div>
              </div>
            </div>
          )}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Curved Edges SVG */}
            <svg
              className="overflow-visible absolute top-0 left-0 pointer-events-none"
              width="1"
              height="1"
            >
              {edges.map(({ parent, child }) => {
                const startX = parent.x;
                const startY = parent.y;
                const endX = child.x;
                const endY = child.y;
                const dx = (endX - startX) * 0.5;
                const d = `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;
                const isHighlighted = selectedId === child.id || selectedId === parent.id;
                const isMustKnowEdge = child.importance === 'must-know';
                return (
                  <path
                    key={`${parent.id}-${child.id}`}
                    d={d}
                    fill="none"
                    stroke={
                      isHighlighted
                        ? 'var(--accent-primary)'
                        : isMustKnowEdge
                          ? '#d97706'
                          : 'currentColor'
                    }
                    strokeWidth={isHighlighted ? 2.4 : isMustKnowEdge ? 1.85 : 1.4}
                    strokeDasharray={child.importance === 'optional' ? '4 4' : undefined}
                    className={
                      isHighlighted
                        ? 'opacity-95 transition-colors'
                        : isMustKnowEdge
                          ? 'opacity-65'
                          : 'text-slate-300 dark:text-slate-700'
                    }
                  />
                );
              })}
            </svg>

            {/* Nodes */}
            {nodes.map((node) => {
              const isSelected = node.id === selectedId;
              const isRoot = node.parentId === null;
              const imp: TopicImportance = node.importance || 'recommended';
              const isDimmed =
                !isRoot && importanceFilter !== 'all' && imp !== importanceFilter;

              return (
                <div
                  key={node.id}
                  data-node-card="true"
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setDetailPageNodeId(node.id);
                  }}
                  style={{
                    width: NODE_WIDTH,
                    minHeight: NODE_HEIGHT,
                    transform: `translate(${node.x - NODE_WIDTH / 2}px, ${node.y - NODE_HEIGHT / 2}px)`,
                  }}
                  className={`absolute top-0 left-0 pointer-events-auto cursor-pointer rounded-xl px-3.5 py-2.5 border transition-all ${
                    isDimmed ? 'opacity-25' : 'opacity-100'
                  } ${
                    isRoot
                      ? 'accent-bg text-white border-transparent shadow-md'
                      : isSelected
                        ? 'bg-white dark:bg-[#151F32] accent-solid-border shadow-md text-slate-900 dark:text-slate-100 ring-2 ring-offset-0'
                        : imp === 'must-know'
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400/90 dark:border-amber-500/60 text-slate-900 dark:text-slate-100 shadow-xs'
                          : imp === 'optional'
                            ? 'bg-white/90 dark:bg-[#111827] border-dashed border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                            : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-700/90 hover:border-slate-300 dark:hover:border-slate-600 text-slate-900 dark:text-slate-100 shadow-xs'
                  }`}
                >
                  {!isRoot && (
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold tracking-tight ${IMPORTANCE_META[imp].textClass}`}
                      >
                        {imp === 'must-know' && <Star className="w-2.5 h-2.5 fill-current" />}
                        {IMPORTANCE_META[imp].short}
                      </span>
                      <span className="text-[9px] font-mono-num text-slate-400">
                        {node.detail ? 'Deep Guide Ready' : node.aiGenerated ? 'Role Plan' : ''}
                      </span>
                    </div>
                  )}
                  <div className="text-xs font-semibold leading-snug line-clamp-2">
                    {node.label}
                  </div>
                  {node.notes && (
                    <div
                      className={`text-[11px] mt-1 line-clamp-1 ${
                        isRoot ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {node.notes}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Node Inspector Panel */}
        <aside className="xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-5">
          {selectedNode ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                    {selectedNode.parentId === null
                      ? 'Root Goal Node'
                      : `Branch Level ${selectedNode.depth}`}
                    {selectedNode.aiGenerated ? ' · Blueprint' : ''}
                  </p>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    Node Inspector
                  </h2>
                </div>
                <div className="flex items-center gap-1">
                  {selectedNode.parentId !== null && (
                    <button
                      type="button"
                      onClick={() => handleDeleteNode(selectedNode.id)}
                      title="Delete node and children"
                      aria-label="Delete selected node"
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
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

                {/* Importance Marker Control */}
                {selectedNode.parentId !== null && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Topic priority tier
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['must-know', 'recommended', 'optional'] as TopicImportance[]).map((tier) => {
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
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Why it matters (interview / production impact)
                  </label>
                  <input
                    type="text"
                    value={selectedNode.whyImportant || ''}
                    onChange={(e) => updateSelectedNode({ whyImportant: e.target.value })}
                    placeholder="Why should you prioritize or defer this topic?"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Execution &amp; study notes
                  </label>
                  <textarea
                    rows={3}
                    value={selectedNode.notes}
                    onChange={(e) => updateSelectedNode({ notes: e.target.value })}
                    placeholder="Capture criteria, links, or tactics for this branch..."
                    className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
              </div>

              {/* Embedded Detailed Study Info (Appear Inline or Open Separate Interactive Page) */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 accent-text" />
                    Embedded Deep-Dive Info
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailPageNodeId(selectedNode.id)}
                    className="text-xs font-semibold accent-text hover:underline whitespace-nowrap"
                  >
                    Open Full Study Page →
                  </button>
                </div>

                {selectedNode.detail ? (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <p className="text-slate-700 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {selectedNode.detail.overview}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                      <span>{selectedNode.detail.keyConcepts.length} concepts</span>
                      <span>·</span>
                      <span>{selectedNode.detail.interviewQuestions.length} interview Q&amp;A</span>
                      <span>·</span>
                      <span>
                        {selectedNode.detail.practiceChecklist.filter((c) => c.done).length}/
                        {selectedNode.detail.practiceChecklist.length} checked
                      </span>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={loadingInlineDetail}
                    onClick={handleGenerateInlineDetail}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border accent-border accent-soft-bg accent-text transition-colors disabled:opacity-60"
                  >
                    {loadingInlineDetail ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Generating Embedded Study Guide…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Generate Embedded Details Here
                      </>
                    )}
                  </button>
                )}

                {inlineDetailError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{inlineDetailError}</p>
                )}
              </div>

              {/* AI Expand Action */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <button
                  type="button"
                  onClick={handleExpandWithAI}
                  disabled={isExpanding}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white accent-bg rounded-lg transition-colors disabled:opacity-60"
                >
                  {isExpanding ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Expanding with Gemini...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      Expand Sub-Ideas with AI
                    </>
                  )}
                </button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                  Tone: {COACH_TONE_META[profile.preferences.coachTone].label}
                </p>

                {expandError && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{expandError}</span>
                  </div>
                )}

                {coachInsight && (
                  <div className="p-3 rounded-lg accent-soft-bg border accent-border text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    <span className="font-semibold accent-text block mb-1">Coach Insight</span>
                    {coachInsight}
                  </div>
                )}
              </div>

              {/* Manual Add Child */}
              <form
                onSubmit={handleAddChild}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Add child branch manually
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
                    placeholder="New sub-topic or action..."
                    className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                  <button
                    type="submit"
                    disabled={!newChildLabel.trim()}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Select any node on the canvas to edit its details or expand it with AI.
            </div>
          )}

          {selectedNode && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handlePromoteToTask}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {promotedId === selectedNode.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Added to Priority Matrix
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    Convert Node to Priority Task
                  </>
                )}
              </button>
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
                Must-Know Critical Topics (Marked Separately)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Non-negotiable core concepts from your mind map — click any item to focus it on the canvas.
              </p>
            </div>
            <span className="text-xs font-mono-num text-amber-700 dark:text-amber-300 font-semibold">
              {importanceCounts.mustKnow.length} essentials
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {importanceCounts.mustKnow.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => focusNodeOnCanvas(node)}
                className={`p-3 rounded-xl border text-left transition-colors ${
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
