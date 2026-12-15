import { ComputedMindMapLayout, ComputedMindMapNode, downloadTextFile } from './workspaceHelpers';
import { MindMapNode } from '../types';

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapTextLines(text: string, maxChars: number, maxLines = 2): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Untitled'];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  const joined = lines.join(' ');
  if (joined.length < (text || '').trim().length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.slice(0, Math.max(4, maxChars - 1))}…`;
  }
  return lines;
}

function nodeColors(node: ComputedMindMapNode, isDark: boolean): {
  fill: string;
  stroke: string;
  text: string;
  subText: string;
} {
  if (node.depth === 0) {
    return isDark
      ? { fill: '#272B4B', stroke: '#5C66B8', text: '#EEF0FF', subText: '#B7BFE8' }
      : { fill: '#E8EAFF', stroke: '#9BA6F7', text: '#1E1B4B', subText: '#4338CA' };
  }
  if (node.depth === 1) {
    return isDark
      ? { fill: '#162C2B', stroke: '#2F6561', text: '#E2F5F1', subText: '#8EC5BC' }
      : { fill: '#E6F4F1', stroke: '#8CCDC0', text: '#0F3D38', subText: '#2A6F68' };
  }
  if (node.depth === 2) {
    return isDark
      ? { fill: '#19283D', stroke: '#355682', text: '#E5F0FE', subText: '#93B4DC' }
      : { fill: '#EAF2FD', stroke: '#9CC1F2', text: '#163155', subText: '#3A6294' };
  }
  return isDark
    ? { fill: '#1E2430', stroke: '#374151', text: '#F1F5F9', subText: '#94A3B8' }
    : { fill: '#FFFFFF', stroke: '#CBD5E1', text: '#0F172A', subText: '#64748B' };
}

export function buildEdgeSvgPath(parent: ComputedMindMapNode, child: ComputedMindMapNode): string {
  const dir = child.renderX >= parent.renderX ? 1 : -1;
  const startX = parent.renderX + dir * (parent.width / 2);
  const startY = parent.renderY;
  const endX = child.renderX - dir * (child.width / 2);
  const endY = child.renderY;
  const dx = Math.max(36, Math.abs(endX - startX) * 0.5);
  return `M ${startX} ${startY} C ${startX + dir * dx} ${startY}, ${endX - dir * dx} ${endY}, ${endX} ${endY}`;
}

/**
 * Generates a standalone crisp SVG representation of the current visible Mind Map.
 */
export function buildMindMapSvg(
  layout: ComputedMindMapLayout,
  title: string,
  isDark = false
): string {
  if (layout.visibleNodes.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"></svg>`;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of layout.visibleNodes) {
    minX = Math.min(minX, n.renderX - n.width / 2);
    maxX = Math.max(maxX, n.renderX + n.width / 2 + 28);
    minY = Math.min(minY, n.renderY - n.height / 2);
    maxY = Math.max(maxY, n.renderY + n.height / 2);
  }

  const pad = 64;
  const width = Math.max(600, Math.round(maxX - minX + pad * 2));
  const height = Math.max(360, Math.round(maxY - minY + pad * 2));
  const offsetX = Math.round(pad - minX);
  const offsetY = Math.round(pad - minY);

  const bg = isDark ? '#0D1320' : '#F8FAFC';
  const edgeStroke = isDark ? '#475569' : '#94A3B8';

  const edgePaths = layout.edges
    .map(({ parent, child }) => {
      const d = buildEdgeSvgPath(parent, child);
      const isOptional = child.importance === 'optional';
      const isMustKnow = child.importance === 'must-know';
      const stroke = isMustKnow ? (isDark ? '#F59E0B' : '#D97706') : edgeStroke;
      return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${isMustKnow ? 2 : 1.6}" stroke-opacity="0.72" ${
        isOptional ? 'stroke-dasharray="4 4"' : ''
      } />`;
    })
    .join('\n    ');

  const nodeShapes = layout.visibleNodes
    .map((n) => {
      const c = nodeColors(n, isDark);
      const x = Math.round(n.renderX - n.width / 2);
      const y = Math.round(n.renderY - n.height / 2);
      const lines = wrapTextLines(n.label, Math.floor((n.width - 28) / 7.2), 2);
      const startTextY =
        lines.length === 1 ? n.renderY + 4.5 : n.renderY - 4;
      const textEls = lines
        .map(
          (line, idx) =>
            `<text x="${x + 14}" y="${startTextY + idx * 16}" fill="${c.text}" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="${
              n.depth === 0 ? 13.5 : 12.5
            }" font-weight="${n.depth === 0 ? 700 : 600}">${escapeXml(line)}</text>`
        )
        .join('');
      const starMark =
        n.importance === 'must-know' && n.depth > 0
          ? `<circle cx="${x + n.width - 12}" cy="${y + 12}" r="3.5" fill="#F59E0B" />`
          : '';
      return `<g>
      <rect x="${x}" y="${y}" width="${n.width}" height="${n.height}" rx="12" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.4" />
      ${textEls}
      ${starMark}
    </g>`;
    })
    .join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title>${escapeXml(title)}</title>
  <rect width="100%" height="100%" fill="${bg}" />
  <g transform="translate(${offsetX}, ${offsetY})">
    ${edgePaths}
    ${nodeShapes}
  </g>
</svg>`;
}

/**
 * Exports the Mind Map SVG cleanly to a high-resolution PNG file using an offscreen Canvas.
 */
export function exportMindMapAsPng(
  layout: ComputedMindMapLayout,
  filenameSlug: string,
  title: string,
  isDark = false
): Promise<void> {
  return new Promise((resolve, reject) => {
    const svgString = buildMindMapSvg(layout, title, isDark);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('PNG export failed'));
            return;
          }
          const pngUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${filenameSlug}-mindmap.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(pngUrl);
          resolve();
        }, 'image/png');
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to render mind map image'));
    };
    img.src = url;
  });
}

export function exportMindMapAsSvg(
  layout: ComputedMindMapLayout,
  filenameSlug: string,
  title: string,
  isDark = false
): void {
  const svgString = buildMindMapSvg(layout, title, isDark);
  downloadTextFile(`${filenameSlug}-mindmap.svg`, svgString, 'image/svg+xml;charset=utf-8');
}

export function exportMindMapAsMarkdown(nodes: MindMapNode[], filenameSlug: string): void {
  if (nodes.length === 0) return;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string, MindMapNode[]>();
  for (const n of nodes) childrenMap.set(n.id, []);
  let root: MindMapNode | undefined;
  for (const n of nodes) {
    if (!n.parentId || !byId.has(n.parentId)) {
      if (!root) root = n;
    } else {
      childrenMap.get(n.parentId)!.push(n);
    }
  }
  if (!root) root = nodes[0];

  const lines: string[] = [`# ${root.label}`, ''];
  if (root.notes) lines.push(root.notes, '');

  const walk = (nodeId: string, level: number, visited = new Set<string>()) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const kids = childrenMap.get(nodeId) ?? [];
    for (const k of kids) {
      const indent = '  '.repeat(Math.max(0, level - 1));
      const tag = k.importance === 'must-know' ? ' [Must-Know]' : '';
      const notes = k.notes ? ` — ${k.notes}` : '';
      lines.push(`${indent}- **${k.label}**${tag}${notes}`);
      walk(k.id, level + 1, visited);
    }
  };
  walk(root.id, 1);

  downloadTextFile(`${filenameSlug}-mindmap.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
}
