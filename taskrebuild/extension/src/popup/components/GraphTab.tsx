import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  getTaskGraph,
  getGlobalGraph,
  analyzeTaskGraph,
  getClusters,
  generateClusters,
  createGraphNode,
  updateGraphNode,
  createGraphEdge,
  deleteGraphNode,
  deleteGraphEdge,
  rejectGraphEdge
} from '../../lib/api';
import { ReactFlow, Controls, Background, MiniMap, MarkerType, applyNodeChanges, applyEdgeChanges, NodeChange, EdgeChange } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { GalaxyGraph, GalaxyNode } from './GalaxyGraph';

interface GraphTabProps {
  taskId?: string;
}

const CLUSTER_COLORS = [
  '#f59e0b', // amber
  '#10b981', // emerald
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#06b6d4', // cyan
];

const GraphTab: React.FC<GraphTabProps> = ({ taskId }) => {
  const [isGlobalView, setIsGlobalView] = useState<boolean>(!taskId);
  const [rawNodes, setRawNodes] = useState<any[]>([]);
  const [rawEdges, setRawEdges] = useState<any[]>([]);
  const [clusters, setClusters] = useState<any[]>([]);
  
  const [nodes, setNodes] = useState<any[]>([]);
  const [edges, setEdges] = useState<any[]>([]);
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isClustering, setIsClustering] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  const [colorByCluster, setColorByCluster] = useState(false);
  const [viewMode, setViewMode] = useState<'galaxy' | 'flow'>('galaxy');

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Manual Node Creation state
  const [showAddNode, setShowAddNode] = useState(false);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeType, setNewNodeType] = useState<'concept' | 'resource' | 'activity'>('concept');
  const [newNodeDesc, setNewNodeDesc] = useState('');
  const [isCreatingNode, setIsCreatingNode] = useState(false);

  const loadGraph = async () => {
    try {
      setError('');
      if (isGlobalView || !taskId) {
        const data = await getGlobalGraph();
        setRawNodes(data.nodes || []);
        setRawEdges(data.edges || []);
        setClusters([]);
      } else {
        const data = await getTaskGraph(taskId);
        setRawNodes(data.nodes || []);
        setRawEdges(data.edges || []);
        
        const clusterData = await getClusters(taskId);
        const list = Array.isArray(clusterData) ? clusterData : (clusterData?.clusters || []);
        setClusters(list);
      }
    } catch (e: any) {
      console.error(e);
      setError('Failed to load graph data.');
    }
  };

  useEffect(() => {
    loadGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, isGlobalView]);

  const handleAnalyzeGraph = async () => {
    if (!taskId) return;
    setIsAnalyzing(true);
    setError('');
    setSuccessMsg('');
    try {
      await analyzeTaskGraph(taskId);
      await loadGraph();
      setSuccessMsg('Graph generated with AI connections!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (e: any) {
      console.error(e);
      setError('Graph analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClusterGraph = async () => {
    if (!taskId) return;
    setIsClustering(true);
    setError('');
    try {
      const res = await generateClusters(taskId);
      const list = Array.isArray(res) ? res : (res?.clusters || []);
      setClusters(list);
      setColorByCluster(true);
    } catch (e: any) {
      console.error(e);
      setError(e.message || 'Clustering failed.');
    } finally {
      setIsClustering(false);
    }
  };

  const handleDeleteNode = async (nodeId: string) => {
    if (!confirm('Are you sure you want to delete this node from the graph?')) return;
    try {
      const targetNode = rawNodes.find(n => n.id === nodeId);
      const effectiveTaskId = taskId || targetNode?.task_id;
      if (!effectiveTaskId) return;
      await deleteGraphNode(effectiveTaskId, nodeId);
      setSelectedNodeId(null);
      await loadGraph();
    } catch (e: any) {
      console.error(e);
      setError('Failed to delete node.');
    }
  };

  const handleDeleteEdge = async (edgeId: string) => {
    try {
      const targetEdge = rawEdges.find(e => e.id === edgeId);
      const effectiveTaskId = taskId || targetEdge?.task_id;
      if (!effectiveTaskId) return;
      await deleteGraphEdge(effectiveTaskId, edgeId);
      await loadGraph();
    } catch (e: any) {
      console.error(e);
      setError('Failed to delete relationship.');
    }
  };

  const handleRejectEdge = async (edgeId: string) => {
    try {
      const targetEdge = rawEdges.find(e => e.id === edgeId);
      const effectiveTaskId = taskId || targetEdge?.task_id;
      if (!effectiveTaskId) return;
      await rejectGraphEdge(effectiveTaskId, edgeId);
      await loadGraph();
    } catch (e: any) {
      console.error(e);
      setError('Failed to reject relationship.');
    }
  };

  const handleCreateNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId || !newNodeLabel.trim()) return;
    setIsCreatingNode(true);
    setError('');
    try {
      const res = await createGraphNode(taskId, {
        label: newNodeLabel.trim(),
        node_type: newNodeType,
        description: newNodeDesc.trim() || null,
      });
      setNewNodeLabel('');
      setNewNodeDesc('');
      setShowAddNode(false);
      await loadGraph();
      if (res?.node?.id) setSelectedNodeId(res.node.id);
      setSuccessMsg('Node added to graph.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to create node.');
    } finally {
      setIsCreatingNode(false);
    }
  };

  const handleUpdateNode = async (
    nodeId: string,
    payload: { label?: string; node_type?: string; description?: string | null }
  ) => {
    const targetNode = rawNodes.find((n) => n.id === nodeId);
    const effectiveTaskId = taskId || targetNode?.task_id;
    if (!effectiveTaskId) return;
    setError('');
    try {
      await updateGraphNode(effectiveTaskId, nodeId, payload);
      await loadGraph();
      setSuccessMsg('Node updated.');
      setTimeout(() => setSuccessMsg(''), 2500);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to update node.');
      throw err;
    }
  };

  const handleCreateEdge = async (
    sourceId: string,
    targetId: string,
    relationshipType: string
  ) => {
    const targetNode = rawNodes.find((n) => n.id === sourceId);
    const effectiveTaskId = taskId || targetNode?.task_id;
    if (!effectiveTaskId) return;
    setError('');
    try {
      await createGraphEdge(effectiveTaskId, {
        source_node_id: sourceId,
        target_node_id: targetId,
        relationship_type: relationshipType,
      });
      await loadGraph();
      setSuccessMsg('Connection added.');
      setTimeout(() => setSuccessMsg(''), 2500);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to create connection.');
      throw err;
    }
  };

  // Process data into React Flow format
  useEffect(() => {
    if (rawNodes.length === 0) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const validRawEdges = rawEdges.filter(e => !e.is_rejected);
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const centerX = 240;
    const centerY = 180;
    const count = rawNodes.length;

    // Use hierarchical / tiered circular positioning to prevent nodes from overlapping
    const flowNodes = rawNodes.map((n, i) => {
      let x = centerX;
      let y = centerY;
      
      if (count === 1) {
        x = centerX;
        y = centerY;
      } else if (n.node_type === 'task') {
        x = centerX;
        y = 50;
      } else {
        const nonTaskIndex = n.node_type === 'task' ? 0 : i;
        const tier = nonTaskIndex % 2 === 0 ? 0 : 1;
        const currentRadius = tier === 0 ? 150 : 220;
        const angle = (2 * Math.PI * nonTaskIndex) / Math.max(1, count - (rawNodes.some(x => x.node_type === 'task') ? 1 : 0));
        x = centerX + Math.cos(angle) * currentRadius - 70;
        y = centerY + Math.sin(angle) * (currentRadius * 0.78) - 30;
      }

      const bg = '#1e293b';
      let border = '#3b82f6';

      if (colorByCluster && clusters.length > 0) {
        const cIndex = clusters.findIndex(c => {
          const ids = c.node_ids || c.members?.map((m: any) => m.node_id) || [];
          return ids.includes(n.id);
        });
        if (cIndex !== -1) {
          border = CLUSTER_COLORS[cIndex % CLUSTER_COLORS.length];
        }
      } else {
        if (n.node_type === 'task') border = '#8b5cf6';
        if (n.node_type === 'resource') border = '#3b82f6';
        if (n.node_type === 'activity') border = '#10b981';
        if (n.node_type === 'concept') border = '#ec4899';
      }

      const matchesFilter = filterType === 'all' || (n.node_type || 'concept') === filterType;
      const matchesSearch = !normalizedSearch || (n.label || '').toLowerCase().includes(normalizedSearch);
      const isVisible = matchesFilter && matchesSearch;
      const isSelected = selectedNodeId === n.id;

      return {
        id: n.id,
        data: {
          label: (
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.4px', color: border, fontWeight: 700, marginBottom: '2px' }}>
                {n.node_type || 'concept'}
              </div>
              <div style={{ color: '#f8fafc', fontWeight: n.node_type === 'task' ? 700 : 500 }}>
                {n.label}
              </div>
            </div>
          ),
        },
        position: { x, y },
        style: {
          background: bg,
          color: '#fff',
          border: `2px solid ${isSelected ? '#ffffff' : border}`,
          borderRadius: n.node_type === 'task' ? '20px' : '8px',
          padding: '7px 10px',
          fontSize: '11px',
          lineHeight: '1.3',
          wordBreak: 'break-word' as const,
          width: 148,
          opacity: isVisible ? 1 : 0.2,
          boxShadow: isSelected ? `0 0 16px ${border}` : `0 0 10px ${border}40`,
        },
      };
    });

    const flowEdges = validRawEdges.map(e => {
      const isBridge = e.relationship_type === 'cross_task_bridge';
      const isConnectedToSelected = selectedNodeId && (e.source_node_id === selectedNodeId || e.target_node_id === selectedNodeId);
      const strokeColor = isBridge ? '#ec4899' : isConnectedToSelected ? '#38bdf8' : '#475569';
      return {
        id: e.id,
        source: e.source_node_id,
        target: e.target_node_id,
        label: (e.relationship_type || '').replace(/_/g, ' '),
        animated: Boolean(isBridge || isConnectedToSelected),
        labelStyle: { fill: isConnectedToSelected ? '#7dd3fc' : '#94a3b8', fontSize: 9 },
        labelBgStyle: { fill: '#0f172a', fillOpacity: 0.85 },
        style: { stroke: strokeColor, strokeWidth: isConnectedToSelected ? 2.2 : 1.5 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
        },
      };
    });
    
    const safeEdges = flowEdges.filter(e => 
      flowNodes.find(n => n.id === e.source) && flowNodes.find(n => n.id === e.target)
    );

    setNodes((prevNodes) => {
      const prevPos = new Map(prevNodes.map((pn) => [pn.id, pn.position]));
      return flowNodes.map((fn) => ({
        ...fn,
        position: prevPos.get(fn.id) ?? fn.position,
      }));
    });
    setEdges(safeEdges);
  }, [rawNodes, rawEdges, clusters, colorByCluster, searchQuery, filterType, selectedNodeId]);

  const onNodesChange = useCallback((changes: NodeChange[]) => setNodes((nds) => applyNodeChanges(changes, nds)), []);
  const onEdgesChange = useCallback((changes: EdgeChange[]) => setEdges((eds) => applyEdgeChanges(changes, eds)), []);

  const nodeStats = useMemo(() => {
    const types: Record<string, number> = {};
    for (const n of rawNodes) {
      const t = n.node_type || 'concept';
      types[t] = (types[t] || 0) + 1;
    }
    return types;
  }, [rawNodes]);

  return (
    <div style={{ marginTop: '20px', background: '#121212', borderRadius: '8px', border: '1px solid #333', overflow: 'hidden' }}>
      {/* Header bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #333', background: '#1e1e1e', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h4 style={{ margin: 0, color: '#e5e7eb', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>🪐</span> {isGlobalView ? 'Global Knowledge Map' : 'Knowledge Map'}
          </h4>
          <span style={{ fontSize: '10px', color: '#94a3b8', background: '#262626', padding: '2px 6px', borderRadius: '4px' }}>
            {rawNodes.length} nodes · {rawEdges.filter(e => !e.is_rejected).length} links
          </span>
          {isGlobalView && (
            <span style={{ fontSize: '10px', color: '#ec4899', background: 'rgba(236, 72, 153, 0.15)', border: '1px solid rgba(236, 72, 153, 0.3)', padding: '2px 6px', borderRadius: '4px' }}>
              {rawEdges.filter(e => e.relationship_type === 'cross_task_bridge').length} cross-task bridges
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {/* Scope Toggle if taskId is present */}
          {taskId && (
            <div style={{ display: 'flex', background: '#262626', borderRadius: '4px', padding: '2px' }}>
              <button
                onClick={() => setIsGlobalView(false)}
                style={{
                  background: !isGlobalView ? '#8b5cf6' : 'none',
                  color: !isGlobalView ? '#ffffff' : '#94a3b8',
                  border: 'none',
                  borderRadius: '3px',
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Task
              </button>
              <button
                onClick={() => setIsGlobalView(true)}
                style={{
                  background: isGlobalView ? '#ec4899' : 'none',
                  color: isGlobalView ? '#ffffff' : '#94a3b8',
                  border: 'none',
                  borderRadius: '3px',
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Global
              </button>
            </div>
          )}

          {/* Galaxy vs 2D Flow Toggle */}
          <div style={{ display: 'flex', background: '#262626', borderRadius: '4px', padding: '2px' }}>
            <button
              onClick={() => setViewMode('galaxy')}
              style={{
                background: viewMode === 'galaxy' ? '#38bdf8' : 'none',
                color: viewMode === 'galaxy' ? '#0f172a' : '#94a3b8',
                border: 'none',
                borderRadius: '3px',
                padding: '2px 7px',
                fontSize: '10px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Galaxy
            </button>
            <button
              onClick={() => setViewMode('flow')}
              style={{
                background: viewMode === 'flow' ? '#38bdf8' : 'none',
                color: viewMode === 'flow' ? '#0f172a' : '#94a3b8',
                border: 'none',
                borderRadius: '3px',
                padding: '2px 7px',
                fontSize: '10px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              2D Flow
            </button>
          </div>

          {!isGlobalView && taskId && (
            <>
              <button
                onClick={() => setShowAddNode((v) => !v)}
                style={{
                  background: showAddNode ? '#38bdf8' : '#1e293b',
                  color: showAddNode ? '#0f172a' : '#e2e8f0',
                  padding: '4px 8px',
                  fontSize: '11px',
                  border: '1px solid #334155',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
                title="Add a custom node to this graph"
              >
                + Node
              </button>
              <button 
                onClick={handleClusterGraph} 
                disabled={isClustering || rawNodes.length === 0}
                style={{ background: '#0f766e', color: 'white', padding: '4px 8px', fontSize: '11px', border: 'none', borderRadius: '4px', cursor: 'pointer', opacity: isClustering ? 0.7 : 1 }}
                title="Cluster nodes by semantic topic"
              >
                {isClustering ? 'Clustering...' : 'Auto-Cluster'}
              </button>
              <button 
                onClick={handleAnalyzeGraph} 
                disabled={isAnalyzing}
                style={{ background: '#8b5cf6', color: 'white', padding: '4px 8px', fontSize: '11px', border: 'none', borderRadius: '4px', cursor: 'pointer', opacity: isAnalyzing ? 0.7 : 1 }}
                title="Use AI to discover concept nodes and relationships"
              >
                {isAnalyzing ? 'Analyzing...' : 'Generate Connections'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Add Node Bar */}
      {showAddNode && !isGlobalView && taskId && (
        <form
          onSubmit={handleCreateNode}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px',
            alignItems: 'center',
            padding: '8px 14px',
            background: '#0f172a',
            borderBottom: '1px solid #334155',
          }}
        >
          <input
            type="text"
            placeholder="Node label (e.g. Vector Index)..."
            value={newNodeLabel}
            onChange={(e) => setNewNodeLabel(e.target.value)}
            required
            style={{
              flex: '1 1 150px',
              padding: '4px 8px',
              fontSize: '11px',
              background: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '4px',
              color: '#f8fafc',
            }}
          />
          <select
            value={newNodeType}
            onChange={(e) => setNewNodeType(e.target.value as 'concept' | 'resource' | 'activity')}
            style={{
              padding: '4px 6px',
              fontSize: '11px',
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
          <input
            type="text"
            placeholder="Notes (optional)"
            value={newNodeDesc}
            onChange={(e) => setNewNodeDesc(e.target.value)}
            style={{
              flex: '1 1 140px',
              padding: '4px 8px',
              fontSize: '11px',
              background: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '4px',
              color: '#f8fafc',
            }}
          />
          <button
            type="submit"
            disabled={isCreatingNode || !newNodeLabel.trim()}
            style={{
              background: '#38bdf8',
              color: '#0f172a',
              border: 'none',
              borderRadius: '4px',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {isCreatingNode ? 'Adding...' : 'Add'}
          </button>
        </form>
      )}

      {/* Filter and Search Bar */}
      {rawNodes.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 14px', background: '#171717', borderBottom: '1px solid #262626', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1 }}>
            <input
              type="text"
              placeholder="Search concepts or nodes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                maxWidth: '190px',
                padding: '3px 8px',
                fontSize: '11px',
                background: '#262626',
                border: '1px solid #404040',
                borderRadius: '4px',
                color: '#f8fafc'
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '11px', cursor: 'pointer' }}
              >
                ✕
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <span style={{ fontSize: '10px', color: '#64748b' }}>Filter:</span>
            {['all', 'concept', 'resource', 'activity'].map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                style={{
                  background: filterType === t ? '#334155' : 'transparent',
                  color: filterType === t ? '#38bdf8' : '#94a3b8',
                  border: '1px solid',
                  borderColor: filterType === t ? '#38bdf8' : '#334155',
                  borderRadius: '3px',
                  padding: '1px 5px',
                  fontSize: '9px',
                  cursor: 'pointer',
                  textTransform: 'capitalize'
                }}
              >
                {t} {t !== 'all' && nodeStats[t] ? `(${nodeStats[t]})` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      
      {error && <p style={{ color: '#ef4444', fontSize: '12px', padding: '6px 15px', margin: 0 }}>{error}</p>}
      {successMsg && <p style={{ color: '#10b981', fontSize: '12px', padding: '6px 15px', margin: 0 }}>{successMsg}</p>}
      
      <div style={{ width: '100%', height: '380px', position: 'relative' }}>
        {rawNodes.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', color: '#6b7280', fontSize: '12px', gap: '8px' }}>
            <span>No graph nodes yet.</span>
            <button
              onClick={handleAnalyzeGraph}
              disabled={isAnalyzing}
              style={{ background: '#8b5cf6', color: 'white', padding: '6px 12px', fontSize: '11px', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            >
              {isAnalyzing ? 'Extracting concepts...' : 'Generate Connections with AI'}
            </button>
          </div>
        ) : viewMode === 'galaxy' ? (
          <GalaxyGraph
            nodes={rawNodes.map((n) => ({
              id: n.id,
              label: n.label,
              node_type: n.node_type || 'concept',
              description: n.description,
              confidence: n.confidence,
              is_ai_generated: n.is_ai_generated,
              task_name: n.task_name,
              task_id: n.task_id,
              x: 0,
              y: 0,
              vx: 0,
              vy: 0,
              radius: 10
            }))}
            edges={rawEdges.filter((e) => !e.is_rejected).map((e) => ({
              id: e.id,
              source: e.source_node_id,
              target: e.target_node_id,
              label: e.relationship_type,
              relationship_type: e.relationship_type,
              is_rejected: e.is_rejected
            }))}
            clusters={clusters}
            colorByCluster={colorByCluster}
            searchQuery={searchQuery}
            filterType={filterType}
            selectedNodeId={selectedNodeId}
            onSelectNode={(node: GalaxyNode | null) => setSelectedNodeId(node ? node.id : null)}
            onDeleteNode={handleDeleteNode}
            onUpdateNode={!isGlobalView ? handleUpdateNode : undefined}
            onCreateEdge={!isGlobalView ? handleCreateEdge : undefined}
            onRejectEdge={handleRejectEdge}
            onDeleteEdge={handleDeleteEdge}
          />
        ) : (
          <ReactFlow 
            nodes={nodes} 
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_evt, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => setSelectedNodeId(null)}
            fitView
            attributionPosition="bottom-right"
          >
            <Background color="#334155" gap={18} />
            <Controls style={{ fill: '#fff', background: '#1e293b' }} />
            <MiniMap
              nodeStrokeColor="#475569"
              nodeColor="#1e293b"
              maskColor="rgba(2, 6, 23, 0.72)"
              style={{ background: '#0f172a', border: '1px solid #334155', height: 70, width: 105 }}
            />
          </ReactFlow>
        )}
      </div>
      
      {clusters.length > 0 && (
        <div style={{ padding: '10px 15px', background: '#1e1e1e', borderTop: '1px solid #333' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h5 style={{ margin: 0, color: '#e2e8f0', fontSize: '12px' }}>AI Sub-Task Clusters</h5>
            <label style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input type="checkbox" checked={colorByCluster} onChange={(e) => setColorByCluster(e.target.checked)} />
              Color nodes by cluster
            </label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '140px', overflowY: 'auto' }}>
            {clusters.map((c, i) => {
              const nodeCount = (c.node_ids || c.members || []).length;
              const name = c.cluster_name || c.label || `Cluster ${i + 1}`;
              return (
                <div key={i} style={{ borderLeft: `3px solid ${CLUSTER_COLORS[i % CLUSTER_COLORS.length]}`, paddingLeft: '8px' }}>
                  <strong style={{ color: '#f8fafc', fontSize: '11px' }}>{name}</strong>
                  <p style={{ margin: '2px 0 0 0', color: '#94a3b8', fontSize: '10px' }}>{c.summary}</p>
                  <div style={{ marginTop: '2px', color: '#64748b', fontSize: '9px' }}>
                    {nodeCount} nodes assigned
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default GraphTab;
