import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';

export interface GalaxyNode {
  id: string;
  label: string;
  node_type: 'task' | 'resource' | 'activity' | 'concept';
  clusterIndex?: number;
  description?: string;
  confidence?: number;
  is_ai_generated?: boolean;
  task_name?: string;
  task_id?: string;
  // Simulation physics properties
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface GalaxyEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  relationship_type?: string;
  is_rejected?: boolean;
}

interface GalaxyGraphProps {
  nodes: GalaxyNode[];
  edges: GalaxyEdge[];
  clusters: any[];
  colorByCluster: boolean;
  searchQuery?: string;
  filterType?: string;
  selectedNodeId?: string | null;
  onSelectNode?: (node: GalaxyNode | null) => void;
  onDeleteNode?: (nodeId: string) => void;
  onUpdateNode?: (
    nodeId: string,
    payload: { label?: string; node_type?: string; description?: string | null }
  ) => Promise<void> | void;
  onCreateEdge?: (
    sourceId: string,
    targetId: string,
    relationshipType: string
  ) => Promise<void> | void;
  onRejectEdge?: (edgeId: string) => void;
  onDeleteEdge?: (edgeId: string) => void;
}

const CLUSTER_COLORS = [
  '#f59e0b', // amber
  '#10b981', // emerald
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#06b6d4', // cyan
];

const TYPE_COLORS: Record<string, { fill: string; stroke: string; label: string }> = {
  task: { fill: '#7c3aed', stroke: '#a78bfa', label: 'Task' },
  resource: { fill: '#2563eb', stroke: '#60a5fa', label: 'Resource' },
  activity: { fill: '#059669', stroke: '#34d399', label: 'Activity' },
  concept: { fill: '#db2777', stroke: '#f472b6', label: 'Concept' },
};

const RELATIONSHIP_PRESETS = [
  'related_to',
  'depends_on',
  'part_of',
  'leads_to',
  'references',
  'implements',
];

const quadPoint = (
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p1x: number,
  p1y: number,
  t: number
): [number, number] => {
  const mt = 1 - t;
  return [
    mt * mt * p0x + 2 * mt * t * cx + t * t * p1x,
    mt * mt * p0y + 2 * mt * t * cy + t * t * p1y,
  ];
};

export const GalaxyGraph: React.FC<GalaxyGraphProps> = ({
  nodes: initialNodes,
  edges,
  clusters,
  colorByCluster,
  searchQuery = '',
  filterType = 'all',
  selectedNodeId,
  onSelectNode,
  onDeleteNode,
  onUpdateNode,
  onCreateEdge,
  onRejectEdge,
  onDeleteEdge,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 500, height: 380 });

  // Pan & Zoom Camera Transform
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [hoveredNode, setHoveredNode] = useState<GalaxyNode | null>(null);
  const [internalSelectedNode, setInternalSelectedNode] = useState<GalaxyNode | null>(null);

  // Inspector Edit & Connect state
  const [isEditing, setIsEditing] = useState(false);
  const [editLabel, setEditLabel] = useState('');
  const [editType, setEditType] = useState<string>('concept');
  const [editDesc, setEditDesc] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [isConnecting, setIsConnecting] = useState(false);
  const [connectTargetId, setConnectTargetId] = useState('');
  const [connectRelType, setConnectRelType] = useState('related_to');
  const [isSavingEdge, setIsSavingEdge] = useState(false);

  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const draggedNodeRef = useRef<GalaxyNode | null>(null);
  const alphaRef = useRef(1.0);

  // Responsive HiDPI container observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sync external selectedNodeId if supplied
  useEffect(() => {
    if (selectedNodeId) {
      const match = initialNodes.find((n) => n.id === selectedNodeId);
      if (match) setInternalSelectedNode(match);
    } else if (selectedNodeId === null) {
      setInternalSelectedNode(null);
    }
  }, [selectedNodeId, initialNodes]);

  const activeSelected = internalSelectedNode;

  // Reset inline edit/connect panels when selection changes
  useEffect(() => {
    setIsEditing(false);
    setIsConnecting(false);
    setConnectTargetId('');
    setConnectRelType('related_to');
    if (activeSelected) {
      setEditLabel(activeSelected.label);
      setEditType(activeSelected.node_type || 'concept');
      setEditDesc(activeSelected.description || '');
    }
  }, [activeSelected?.id]);

  // Escape key clears selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeSelected) {
        setInternalSelectedNode(null);
        if (onSelectNode) onSelectNode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSelected, onSelectNode]);

  // Degree count per node for proportional sizing
  const degreeMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of edges) {
      map[e.source] = (map[e.source] || 0) + 1;
      map[e.target] = (map[e.target] || 0) + 1;
    }
    return map;
  }, [edges]);

  // Initialize simulation nodes with positions in golden-angle galaxy spiral, preserving existing coords when possible
  const nodesRef = useRef<GalaxyNode[]>([]);
  const simNodes = useMemo(() => {
    const prevById = new Map(nodesRef.current.map((n) => [n.id, n]));
    return initialNodes.map((n, i) => {
      let cIndex = -1;
      if (clusters.length > 0) {
        cIndex = clusters.findIndex((c) => {
          const ids = c.node_ids || c.members?.map((m: any) => m.node_id) || [];
          return ids.includes(n.id);
        });
      }

      const prev = prevById.get(n.id);
      const angle = i * 2.39996; // Golden angle
      const dist = 68 + Math.sqrt(i + 1) * 38;
      const x = prev ? prev.x : n.node_type === 'task' ? 0 : Math.cos(angle) * dist;
      const y = prev ? prev.y : n.node_type === 'task' ? 0 : Math.sin(angle) * dist;

      const deg = degreeMap[n.id] || 0;
      const baseRadius = n.node_type === 'task' ? 14 : 8.5;
      const radius = Math.min(22, baseRadius + Math.min(7, deg * 1.3));

      return {
        ...n,
        clusterIndex: cIndex !== -1 ? cIndex : undefined,
        x,
        y,
        vx: prev ? prev.vx : 0,
        vy: prev ? prev.vy : 0,
        radius,
      };
    });
  }, [initialNodes, clusters, degreeMap]);

  useEffect(() => {
    nodesRef.current = simNodes;
    alphaRef.current = 1.0;
  }, [simNodes]);

  const reEnergize = useCallback(() => {
    if (alphaRef.current < 0.25) {
      alphaRef.current = 0.5;
    }
  }, []);

  const fitToView = useCallback(() => {
    const nodes = nodesRef.current;
    if (nodes.length === 0) {
      setTransform({ x: 0, y: 0, scale: 1 });
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x - n.radius - 24);
      maxX = Math.max(maxX, n.x + n.radius + 24);
      minY = Math.min(minY, n.y - n.radius - 24);
      maxY = Math.max(maxY, n.y + n.radius + 28);
    }
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(120, maxY - minY);
    const scale = Math.max(
      0.38,
      Math.min(1.8, Math.min((canvasSize.width * 0.84) / spanX, (canvasSize.height * 0.82) / spanY))
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setTransform({ x: -cx * scale, y: -cy * scale, scale });
  }, [canvasSize.width, canvasSize.height]);

  // Force-Directed Physics Engine + HiDPI Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvasSize.width * dpr;
    canvas.height = canvasSize.height * dpr;

    let animId: number;

    const tick = (time: number) => {
      const nodes = nodesRef.current;
      const width = canvasSize.width;
      const height = canvasSize.height;
      const currentAlpha = alphaRef.current;

      if (currentAlpha > 0.003 || draggedNodeRef.current) {
        // 1. Repulsion between node pairs
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy || 1;
            const dist = Math.sqrt(distSq);

            if (dist < 340) {
              const minAllowedDist = a.radius + b.radius + 54;
              const repelStrength = dist < minAllowedDist ? 1550 : 540;
              const force = (repelStrength / distSq) * currentAlpha;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;

              if (a !== draggedNodeRef.current) {
                a.vx -= fx;
                a.vy -= fy;
              }
              if (b !== draggedNodeRef.current) {
                b.vx += fx;
                b.vy += fy;
              }
            }
          }
        }

        // 2. Spring attraction along edges
        const nodeById = new Map(nodes.map((n) => [n.id, n]));
        for (const e of edges) {
          const source = nodeById.get(e.source);
          const target = nodeById.get(e.target);
          if (source && target) {
            const dx = target.x - source.x;
            const dy = target.y - source.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const desired = e.relationship_type === 'cross_task_bridge' ? 165 : 122;
            const spring = (dist - desired) * 0.022 * currentAlpha;

            const fx = (dx / dist) * spring;
            const fy = (dy / dist) * spring;

            if (source !== draggedNodeRef.current) {
              source.vx += fx;
              source.vy += fy;
            }
            if (target !== draggedNodeRef.current) {
              target.vx -= fx;
              target.vy -= fy;
            }
          }
        }

        // 3. Central gravity & dampening
        for (const node of nodes) {
          if (node === draggedNodeRef.current) continue;
          node.vx -= node.x * 0.0068 * currentAlpha;
          node.vy -= node.y * 0.0068 * currentAlpha;
          node.vx *= 0.86;
          node.vy *= 0.86;
          node.x += node.vx;
          node.y += node.vy;
        }

        if (!draggedNodeRef.current) {
          alphaRef.current *= 0.985;
        }
      }

      // 4. Render Frame
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Deep space cosmic gradient
      const bgGrad = ctx.createRadialGradient(width / 2, height / 2, 20, width / 2, height / 2, Math.max(width, height));
      bgGrad.addColorStop(0, '#0c111d');
      bgGrad.addColorStop(1, '#020409');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2 + transform.x, height / 2 + transform.y);
      ctx.scale(transform.scale, transform.scale);

      // Constellation Guide Rings
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.22)';
      ctx.lineWidth = 1 / transform.scale;
      for (const r of [80, 168, 270]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Soft Cluster Nebula Halos when colorByCluster is enabled
      if (colorByCluster && clusters.length > 0) {
        const grouped: Record<number, GalaxyNode[]> = {};
        for (const n of nodes) {
          if (n.clusterIndex !== undefined) {
            grouped[n.clusterIndex] = grouped[n.clusterIndex] || [];
            grouped[n.clusterIndex].push(n);
          }
        }
        for (const [idxStr, members] of Object.entries(grouped)) {
          if (members.length === 0) continue;
          const idx = Number(idxStr);
          const hex = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
          const cx = members.reduce((s, m) => s + m.x, 0) / members.length;
          const cy = members.reduce((s, m) => s + m.y, 0) / members.length;
          let maxR = 45;
          for (const m of members) {
            maxR = Math.max(maxR, Math.hypot(m.x - cx, m.y - cy) + m.radius + 32);
          }
          const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR);
          halo.addColorStop(0, `${hex}22`);
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const normalizedSearch = searchQuery.trim().toLowerCase();
      const isNodeVisible = (node: GalaxyNode) => {
        if (filterType !== 'all' && node.node_type !== filterType) return false;
        if (normalizedSearch && !node.label.toLowerCase().includes(normalizedSearch)) return false;
        return true;
      };

      // Focus neighborhood for hover or selection
      const focusNode = hoveredNode || activeSelected;
      const focusNeighborIds = new Set<string>();
      if (focusNode) {
        focusNeighborIds.add(focusNode.id);
        for (const e of edges) {
          if (e.source === focusNode.id) focusNeighborIds.add(e.target);
          if (e.target === focusNode.id) focusNeighborIds.add(e.source);
        }
      }

      const nodeById = new Map(nodes.map((n) => [n.id, n]));

      // Track parallel edges so we can offset their curve
      const pairCounts: Record<string, number> = {};
      const pairSeen: Record<string, number> = {};
      for (const e of edges) {
        const key = e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`;
        pairCounts[key] = (pairCounts[key] || 0) + 1;
      }

      // Render Curved Directed Edges
      for (const e of edges) {
        const source = nodeById.get(e.source);
        const target = nodeById.get(e.target);
        if (!source || !target) continue;

        const sourceVisible = isNodeVisible(source);
        const targetVisible = isNodeVisible(target);

        const isHighlighted =
          focusNode !== null && (source.id === focusNode.id || target.id === focusNode.id);
        const isDimmedByFocus = focusNode !== null && !isHighlighted;

        const isBridge = e.relationship_type === 'cross_task_bridge';
        const baseAlpha =
          !sourceVisible || !targetVisible
            ? 0.06
            : isHighlighted
            ? 0.95
            : isDimmedByFocus
            ? 0.14
            : isBridge
            ? 0.65
            : 0.42;

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;

        const pairKey = e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`;
        const idx = pairSeen[pairKey] || 0;
        pairSeen[pairKey] = idx + 1;
        const totalForPair = pairCounts[pairKey] || 1;
        const dirSign = e.source < e.target ? 1 : -1;
        const curveOffset =
          totalForPair > 1
            ? ((idx - (totalForPair - 1) / 2) * 28 + 14) * dirSign
            : 16;

        const cx = (source.x + target.x) / 2 + nx * curveOffset;
        const cy = (source.y + target.y) / 2 + ny * curveOffset;

        ctx.beginPath();
        if (isBridge) {
          ctx.setLineDash([4, 4]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.moveTo(source.x, source.y);
        ctx.quadraticCurveTo(cx, cy, target.x, target.y);

        if (isBridge) {
          ctx.strokeStyle = isHighlighted ? 'rgba(236, 72, 153, 1)' : `rgba(236, 72, 153, ${baseAlpha})`;
          ctx.lineWidth = (isHighlighted ? 2.6 : 1.6) / transform.scale;
        } else {
          ctx.strokeStyle = isHighlighted
            ? 'rgba(56, 189, 248, 0.95)'
            : `rgba(100, 116, 139, ${baseAlpha})`;
          ctx.lineWidth = (isHighlighted ? 2.2 : 1.1) / transform.scale;
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Directional Arrowhead near target perimeter
        if (sourceVisible && targetVisible && !isDimmedByFocus && dist > target.radius + 10) {
          const tTip = Math.max(0.55, 1 - (target.radius + 3) / dist);
          const [tipX, tipY] = quadPoint(source.x, source.y, cx, cy, target.x, target.y, tTip);
          const [prevX, prevY] = quadPoint(source.x, source.y, cx, cy, target.x, target.y, Math.max(0.1, tTip - 0.06));
          const angle = Math.atan2(tipY - prevY, tipX - prevX);
          const arrowLen = (isHighlighted ? 7 : 5.5) / Math.sqrt(transform.scale);

          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - arrowLen * Math.cos(angle - 0.42), tipY - arrowLen * Math.sin(angle - 0.42));
          ctx.lineTo(tipX - arrowLen * Math.cos(angle + 0.42), tipY - arrowLen * Math.sin(angle + 0.42));
          ctx.closePath();
          ctx.fillStyle = isBridge
            ? `rgba(236, 72, 153, ${Math.min(1, baseAlpha + 0.2)})`
            : isHighlighted
            ? 'rgba(56, 189, 248, 0.98)'
            : `rgba(148, 163, 184, ${baseAlpha})`;
          ctx.fill();
        }

        // Animated pulse particle along highlighted edges
        if (isHighlighted && sourceVisible && targetVisible) {
          const pulseT = (time * 0.00055) % 1;
          const [px, py] = quadPoint(source.x, source.y, cx, cy, target.x, target.y, pulseT);
          ctx.beginPath();
          ctx.arc(px, py, 2.8 / Math.sqrt(transform.scale), 0, Math.PI * 2);
          ctx.fillStyle = isBridge ? '#f472b6' : '#e0f2fe';
          ctx.fill();
        }

        // Edge label on highlight or bridge
        if ((isHighlighted || isBridge) && (e.label || isBridge) && sourceVisible && targetVisible) {
          const [midX, midY] = quadPoint(source.x, source.y, cx, cy, target.x, target.y, 0.5);
          ctx.fillStyle = isBridge ? '#f472b6' : '#7dd3fc';
          ctx.font = `600 ${Math.max(8.5, 9.5 / transform.scale)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(isBridge ? 'cross-task' : (e.label || '').replace(/_/g, ' '), midX, midY - 4);
        }
      }

      // Render Nodes
      for (const node of nodes) {
        const isHovered = hoveredNode?.id === node.id;
        const isSelected = activeSelected?.id === node.id;
        const isMatch = isNodeVisible(node);
        const inFocus = !focusNode || focusNeighborIds.has(node.id);

        let baseColor = TYPE_COLORS[node.node_type] || TYPE_COLORS.concept;
        if (colorByCluster && node.clusterIndex !== undefined) {
          const hex = CLUSTER_COLORS[node.clusterIndex % CLUSTER_COLORS.length];
          baseColor = { fill: hex, stroke: hex, label: `Cluster ${node.clusterIndex + 1}` };
        }

        ctx.globalAlpha = !isMatch ? 0.14 : inFocus ? 1 : 0.3;

        // Outer glow
        const glowRadius = node.radius + (isHovered || isSelected ? 11 : 5);
        const glow = ctx.createRadialGradient(node.x, node.y, node.radius * 0.25, node.x, node.y, glowRadius);
        glow.addColorStop(0, baseColor.stroke);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(node.x, node.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Selection ring
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 4, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.lineWidth = 1.4 / transform.scale;
          ctx.stroke();
        }

        // Node Body
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = baseColor.fill;
        ctx.fill();
        ctx.lineWidth = (isHovered || isSelected ? 2.4 : 1.4) / transform.scale;
        ctx.strokeStyle = isHovered || isSelected ? '#ffffff' : baseColor.stroke;
        ctx.stroke();

        // Inner specular highlight
        ctx.beginPath();
        ctx.arc(node.x - node.radius * 0.28, node.y - node.radius * 0.28, node.radius * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fill();

        // Label text pill
        ctx.fillStyle = isHovered || isSelected ? '#ffffff' : isMatch ? '#cbd5e1' : '#64748b';
        ctx.font = `${node.node_type === 'task' ? 'bold ' : ''}${Math.max(9, 10.5 / transform.scale)}px sans-serif`;
        ctx.textAlign = 'center';

        const maxLen = isHovered || isSelected ? 32 : 18;
        const displayLabel = node.label.length > maxLen ? node.label.substring(0, maxLen - 2) + '...' : node.label;

        const textMetrics = ctx.measureText(displayLabel);
        const textWidth = textMetrics.width;
        const textHeight = 13;
        const labelY = node.y + node.radius + 12;

        ctx.fillStyle = isHovered || isSelected ? 'rgba(15, 23, 42, 0.92)' : 'rgba(8, 12, 22, 0.78)';
        ctx.fillRect(node.x - textWidth / 2 - 4, labelY - 10, textWidth + 8, textHeight + 2);

        ctx.fillStyle = isHovered || isSelected ? '#ffffff' : isMatch ? '#e2e8f0' : '#64748b';
        ctx.fillText(displayLabel, node.x, labelY);
        ctx.globalAlpha = 1.0;
      }

      ctx.restore();
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [edges, transform, hoveredNode, activeSelected, colorByCluster, searchQuery, filterType, clusters, canvasSize]);

  // Zoom-to-cursor with wheel
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - rect.width / 2;
      const mouseY = e.clientY - rect.top - rect.height / 2;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;

      setTransform((prev) => {
        const nextScale = Math.max(0.35, Math.min(3.5, prev.scale * zoomFactor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: mouseX - (mouseX - prev.x) * ratio,
          y: mouseY - (mouseY - prev.y) * ratio,
        };
      });
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const getSimCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    return {
      x: (mouseX - rect.width / 2 - transform.x) / transform.scale,
      y: (mouseY - rect.height / 2 - transform.y) / transform.scale,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getSimCoords(e);
    const clickedNode = nodesRef.current.find((n) => {
      const dx = n.x - coords.x;
      const dy = n.y - coords.y;
      return Math.hypot(dx, dy) <= n.radius + 5;
    });

    if (clickedNode) {
      draggedNodeRef.current = clickedNode;
      setInternalSelectedNode(clickedNode);
      if (onSelectNode) onSelectNode(clickedNode);
      reEnergize();
    } else {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.clientX - transform.x, y: e.clientY - transform.y };
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getSimCoords(e);
    const clickedNode = nodesRef.current.find((n) => {
      const dx = n.x - coords.x;
      const dy = n.y - coords.y;
      return Math.hypot(dx, dy) <= n.radius + 6;
    });
    if (clickedNode) {
      const nextScale = Math.max(transform.scale, 1.35);
      setTransform({
        scale: nextScale,
        x: -clickedNode.x * nextScale,
        y: -clickedNode.y * nextScale,
      });
      setInternalSelectedNode(clickedNode);
      if (onSelectNode) onSelectNode(clickedNode);
    } else {
      fitToView();
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getSimCoords(e);

    if (draggedNodeRef.current) {
      draggedNodeRef.current.x = coords.x;
      draggedNodeRef.current.y = coords.y;
      draggedNodeRef.current.vx = 0;
      draggedNodeRef.current.vy = 0;
      reEnergize();
      return;
    }

    if (isDraggingRef.current) {
      setTransform((prev) => ({
        ...prev,
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      }));
      return;
    }

    const found = nodesRef.current.find((n) => {
      const dx = n.x - coords.x;
      const dy = n.y - coords.y;
      return Math.hypot(dx, dy) <= n.radius + 5;
    });
    setHoveredNode(found || null);
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    draggedNodeRef.current = null;
  };

  const connectedEdges = useMemo(() => {
    if (!activeSelected) return [];
    return edges.filter((e) => e.source === activeSelected.id || e.target === activeSelected.id);
  }, [activeSelected, edges]);

  const connectableTargets = useMemo(() => {
    if (!activeSelected) return [];
    return initialNodes.filter((n) => n.id !== activeSelected.id);
  }, [activeSelected, initialNodes]);

  const handleSaveEdit = async () => {
    if (!activeSelected || !onUpdateNode || !editLabel.trim()) return;
    setIsSavingEdit(true);
    try {
      await onUpdateNode(activeSelected.id, {
        label: editLabel.trim(),
        node_type: editType,
        description: editDesc.trim() || null,
      });
      setIsEditing(false);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSaveConnection = async () => {
    if (!activeSelected || !onCreateEdge || !connectTargetId) return;
    setIsSavingEdge(true);
    try {
      await onCreateEdge(activeSelected.id, connectTargetId, connectRelType);
      setIsConnecting(false);
      setConnectTargetId('');
    } finally {
      setIsSavingEdge(false);
    }
  };

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', width: '100%', height: '100%', minHeight: '380px', overflow: 'hidden', borderRadius: '8px' }}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: draggedNodeRef.current ? 'grabbing' : hoveredNode ? 'pointer' : 'grab',
        }}
      />

      {/* Compact Type Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: '10px',
          left: '10px',
          display: 'flex',
          gap: '8px',
          background: 'rgba(15, 23, 42, 0.8)',
          padding: '4px 8px',
          borderRadius: '6px',
          border: '1px solid rgba(51, 65, 85, 0.7)',
          fontSize: '9px',
          color: '#cbd5e1',
          pointerEvents: 'none',
          zIndex: 4,
        }}
      >
        {Object.entries(TYPE_COLORS).map(([key, cfg]) => (
          <span key={key} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: cfg.fill,
                border: `1px solid ${cfg.stroke}`,
              }}
            />
            {cfg.label}
          </span>
        ))}
      </div>

      {/* Floating HUD Controls */}
      <div
        style={{
          position: 'absolute',
          bottom: '10px',
          right: '10px',
          display: 'flex',
          gap: '4px',
          background: 'rgba(15, 23, 42, 0.88)',
          padding: '3px 6px',
          borderRadius: '6px',
          border: '1px solid #334155',
          zIndex: 5,
        }}
      >
        <button
          onClick={() => setTransform((prev) => ({ ...prev, scale: Math.min(3.5, prev.scale * 1.2) }))}
          style={{ background: 'none', border: 'none', color: '#f8fafc', cursor: 'pointer', fontSize: '13px', padding: '2px 5px' }}
          title="Zoom In"
        >
          +
        </button>
        <button
          onClick={() => setTransform((prev) => ({ ...prev, scale: Math.max(0.35, prev.scale * 0.8) }))}
          style={{ background: 'none', border: 'none', color: '#f8fafc', cursor: 'pointer', fontSize: '13px', padding: '2px 5px' }}
          title="Zoom Out"
        >
          -
        </button>
        <button
          onClick={fitToView}
          style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', fontSize: '10px', padding: '2px 5px', fontWeight: 600 }}
          title="Fit all nodes in view"
        >
          Fit
        </button>
        <button
          onClick={() => {
            setTransform({ x: 0, y: 0, scale: 1 });
            reEnergize();
          }}
          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '10px', padding: '2px 5px' }}
          title="Reset Camera & Re-layout"
        >
          Reset
        </button>
      </div>

      {/* Node Inspector Side Panel */}
      {activeSelected && (
        <div
          style={{
            position: 'absolute',
            top: '10px',
            left: '10px',
            width: '245px',
            maxHeight: '345px',
            background: 'rgba(15, 23, 42, 0.95)',
            border: '1px solid #334155',
            borderRadius: '8px',
            padding: '10px',
            color: '#f8fafc',
            fontSize: '11px',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
            backdropFilter: 'blur(10px)',
            overflowY: 'auto',
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span
                style={{
                  textTransform: 'uppercase',
                  fontSize: '9px',
                  fontWeight: 700,
                  color: (TYPE_COLORS[activeSelected.node_type] || TYPE_COLORS.concept).stroke,
                  letterSpacing: '0.5px',
                }}
              >
                {activeSelected.node_type}
              </span>
              <span
                style={{
                  fontSize: '8px',
                  padding: '1px 4px',
                  borderRadius: '3px',
                  background: activeSelected.is_ai_generated ? 'rgba(139, 92, 246, 0.2)' : 'rgba(16, 185, 129, 0.2)',
                  color: activeSelected.is_ai_generated ? '#c4b5fd' : '#6ee7b7',
                }}
              >
                {activeSelected.is_ai_generated ? 'AI' : 'Manual'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              {onUpdateNode && activeSelected.node_type !== 'task' && (
                <button
                  onClick={() => {
                    setIsEditing((v) => !v);
                    setIsConnecting(false);
                  }}
                  style={{
                    background: isEditing ? '#334155' : 'none',
                    border: '1px solid #334155',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    fontSize: '9px',
                    borderRadius: '4px',
                    padding: '1px 5px',
                  }}
                  title="Edit node"
                >
                  Edit
                </button>
              )}
              <button
                onClick={() => {
                  setInternalSelectedNode(null);
                  if (onSelectNode) onSelectNode(null);
                }}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '14px', lineHeight: 1 }}
                title="Close panel (Esc)"
              >
                &times;
              </button>
            </div>
          </div>

          {isEditing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
              <input
                type="text"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                placeholder="Node label"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '4px 6px',
                  fontSize: '11px',
                  background: '#1e293b',
                  border: '1px solid #475569',
                  borderRadius: '4px',
                  color: '#f8fafc',
                }}
              />
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value)}
                style={{
                  width: '100%',
                  padding: '4px 6px',
                  fontSize: '10px',
                  background: '#1e293b',
                  border: '1px solid #475569',
                  borderRadius: '4px',
                  color: '#f8fafc',
                }}
              >
                <option value="concept">Concept</option>
                <option value="resource">Resource</option>
                <option value="activity">Activity</option>
              </select>
              <textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Optional description..."
                rows={2}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '4px 6px',
                  fontSize: '10px',
                  background: '#1e293b',
                  border: '1px solid #475569',
                  borderRadius: '4px',
                  color: '#f8fafc',
                  resize: 'vertical',
                }}
              />
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  onClick={handleSaveEdit}
                  disabled={isSavingEdit || !editLabel.trim()}
                  style={{
                    flex: 1,
                    padding: '4px',
                    background: '#38bdf8',
                    color: '#0f172a',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isSavingEdit ? 'Saving...' : 'Save'}
                </button>
                <button
                  onClick={() => setIsEditing(false)}
                  style={{
                    padding: '4px 8px',
                    background: '#334155',
                    color: '#e2e8f0',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '10px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <strong style={{ display: 'block', fontSize: '13px', wordBreak: 'break-word', color: '#ffffff', marginBottom: '4px' }}>
                {activeSelected.label}
              </strong>

              {activeSelected.task_name && (
                <div style={{ marginBottom: '6px', fontSize: '10px', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: '#64748b' }}>Task:</span>
                  <span style={{ fontWeight: 600, background: 'rgba(56, 189, 248, 0.1)', padding: '1px 5px', borderRadius: '3px' }}>
                    {activeSelected.task_name}
                  </span>
                </div>
              )}

              {activeSelected.description && (
                <p style={{ margin: '0 0 8px 0', fontSize: '10px', color: '#94a3b8', lineHeight: 1.4 }}>
                  {activeSelected.description}
                </p>
              )}

              {activeSelected.clusterIndex !== undefined && (
                <div
                  style={{
                    marginBottom: '8px',
                    fontSize: '10px',
                    display: 'inline-block',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: 'rgba(30, 41, 59, 0.8)',
                    color: CLUSTER_COLORS[activeSelected.clusterIndex % CLUSTER_COLORS.length],
                    fontWeight: 600,
                  }}
                >
                  ● Cluster {activeSelected.clusterIndex + 1}
                </div>
              )}
            </>
          )}

          {/* Connected Relationships */}
          <div style={{ marginTop: '6px', borderTop: '1px solid #334155', paddingTop: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>
                CONNECTIONS ({connectedEdges.length})
              </span>
              {onCreateEdge && connectableTargets.length > 0 && (
                <button
                  onClick={() => {
                    setIsConnecting((v) => !v);
                    setIsEditing(false);
                    if (!connectTargetId && connectableTargets[0]) {
                      setConnectTargetId(connectableTargets[0].id);
                    }
                  }}
                  style={{
                    background: 'rgba(56, 189, 248, 0.15)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    color: '#38bdf8',
                    fontSize: '9px',
                    borderRadius: '4px',
                    padding: '1px 6px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  + Link
                </button>
              )}
            </div>

            {isConnecting && (
              <div style={{ marginTop: '6px', padding: '6px', background: '#1e293b', borderRadius: '4px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <select
                  value={connectRelType}
                  onChange={(e) => setConnectRelType(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '3px 5px',
                    fontSize: '10px',
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '3px',
                    color: '#38bdf8',
                  }}
                >
                  {RELATIONSHIP_PRESETS.map((rel) => (
                    <option key={rel} value={rel}>
                      → {rel.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <select
                  value={connectTargetId}
                  onChange={(e) => setConnectTargetId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '3px 5px',
                    fontSize: '10px',
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '3px',
                    color: '#f8fafc',
                  }}
                >
                  {connectableTargets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} ({t.node_type})
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleSaveConnection}
                  disabled={isSavingEdge || !connectTargetId}
                  style={{
                    padding: '3px',
                    background: '#38bdf8',
                    color: '#0f172a',
                    border: 'none',
                    borderRadius: '3px',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isSavingEdge ? 'Connecting...' : 'Connect'}
                </button>
              </div>
            )}

            {connectedEdges.length === 0 ? (
              <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '10px' }}>No direct connections</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                {connectedEdges.map((e) => {
                  const isSource = e.source === activeSelected.id;
                  const otherId = isSource ? e.target : e.source;
                  const otherNode = nodesRef.current.find((n) => n.id === otherId);
                  const otherLabel = otherNode ? otherNode.label : otherId;

                  return (
                    <div
                      key={e.id}
                      style={{
                        padding: '4px 6px',
                        background: '#1e293b',
                        borderRadius: '4px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <button
                        onClick={() => {
                          if (otherNode) {
                            setInternalSelectedNode(otherNode);
                            if (onSelectNode) onSelectNode(otherNode);
                          }
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          textAlign: 'left',
                          cursor: otherNode ? 'pointer' : 'default',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: '148px',
                        }}
                        title={`Focus ${otherLabel}`}
                      >
                        <span style={{ color: '#38bdf8', fontSize: '9px', display: 'block' }}>
                          {isSource ? '→ ' : '← '} {(e.label || 'connected to').replace(/_/g, ' ')}
                        </span>
                        <span style={{ color: '#e2e8f0', fontSize: '10px' }}>{otherLabel}</span>
                      </button>
                      <div style={{ display: 'flex', gap: '2px' }}>
                        {onRejectEdge && (
                          <button
                            onClick={() => onRejectEdge(e.id)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#f59e0b',
                              fontSize: '10px',
                              cursor: 'pointer',
                              padding: '1px 3px',
                            }}
                            title="Reject connection"
                          >
                            ⊘
                          </button>
                        )}
                        {onDeleteEdge && (
                          <button
                            onClick={() => onDeleteEdge(e.id)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#ef4444',
                              fontSize: '11px',
                              cursor: 'pointer',
                              padding: '1px 3px',
                            }}
                            title="Delete connection"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Node Actions */}
          {onDeleteNode && activeSelected.node_type !== 'task' && (
            <div style={{ marginTop: '10px', borderTop: '1px solid #334155', paddingTop: '6px' }}>
              <button
                onClick={() => onDeleteNode(activeSelected.id)}
                style={{
                  width: '100%',
                  padding: '4px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: '4px',
                  color: '#f87171',
                  fontSize: '10px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Delete Node
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
