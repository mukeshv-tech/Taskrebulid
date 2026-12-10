from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.auth import get_current_user
from app.services.graph_service import (
    get_task_graph,
    get_global_graph,
    delete_node,
    delete_edge,
    reject_edge,
    create_node,
    update_node,
    create_edge,
)

router = APIRouter()


class CreateNodeRequest(BaseModel):
    label: str
    node_type: str = "concept"
    description: Optional[str] = None


class UpdateNodeRequest(BaseModel):
    label: Optional[str] = None
    node_type: Optional[str] = None
    description: Optional[str] = None


class CreateEdgeRequest(BaseModel):
    source_node_id: str
    target_node_id: str
    relationship_type: str = "related_to"

@router.get("/api/graph/global")
def get_user_global_graph(user = Depends(get_current_user)):
    try:
        return get_global_graph(user.id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch global graph: {str(e)}")

@router.get("/api/tasks/{task_id}/graph")
def get_graph(task_id: str, user = Depends(get_current_user)):
    try:
        return get_task_graph(task_id, user.id)
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch graph: {str(e)}")


@router.post("/api/tasks/{task_id}/graph/nodes")
def add_node(task_id: str, body: CreateNodeRequest, user = Depends(get_current_user)):
    try:
        node = create_node(
            task_id=task_id,
            user_id=user.id,
            label=body.label,
            node_type=body.node_type,
            description=body.description,
        )
        return {"status": "success", "node": node}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create node: {str(e)}")


@router.patch("/api/tasks/{task_id}/graph/nodes/{node_id}")
def edit_node(task_id: str, node_id: str, body: UpdateNodeRequest, user = Depends(get_current_user)):
    try:
        node = update_node(
            task_id=task_id,
            node_id=node_id,
            user_id=user.id,
            label=body.label,
            node_type=body.node_type,
            description=body.description,
        )
        return {"status": "success", "node": node}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update node: {str(e)}")


@router.post("/api/tasks/{task_id}/graph/edges")
def add_edge(task_id: str, body: CreateEdgeRequest, user = Depends(get_current_user)):
    try:
        edge = create_edge(
            task_id=task_id,
            user_id=user.id,
            source_node_id=body.source_node_id,
            target_node_id=body.target_node_id,
            relationship_type=body.relationship_type,
        )
        return {"status": "success", "edge": edge}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create edge: {str(e)}")

@router.delete("/api/tasks/{task_id}/graph/nodes/{node_id}")
def remove_node(task_id: str, node_id: str, user = Depends(get_current_user)):
    try:
        delete_node(task_id, node_id, user.id)
        return {"status": "success"}
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete node: {str(e)}")

@router.delete("/api/tasks/{task_id}/graph/edges/{edge_id}")
def remove_edge(task_id: str, edge_id: str, user = Depends(get_current_user)):
    try:
        delete_edge(task_id, edge_id, user.id)
        return {"status": "success"}
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete edge: {str(e)}")

@router.post("/api/tasks/{task_id}/graph/edges/{edge_id}/reject")
def reject_graph_edge(task_id: str, edge_id: str, user = Depends(get_current_user)):
    try:
        reject_edge(task_id, edge_id, user.id)
        return {"status": "success"}
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to reject edge: {str(e)}")

@router.post("/api/tasks/{task_id}/graph/analyze")
async def analyze_task_graph(task_id: str, user = Depends(get_current_user)):
    from app.supabase import get_supabase
    from app.services.ai.schemas import AIAnalysisInput, TaskResourceInput, TaskActivityInput
    from app.services.ai.service import ai_service
    from app.services.graph_service import save_ai_graph
    from app.config import settings
    
    supabase = get_supabase()
    
    # Verify ownership
    task_res = supabase.table("tasks").select("*").eq("id", task_id).execute()
    if not task_res.data or task_res.data[0]["user_id"] != user.id:
        raise HTTPException(status_code=403, detail="Not authorized or task not found")
        
    task_name = task_res.data[0]["name"]
    
    # Load bounded subset for AI
    res_res = supabase.table("task_resources").select("*").eq("task_id", task_id).limit(settings.AI_RESOURCE_LIMIT).execute()
    resources = [TaskResourceInput(id=r["id"], url=r["url"], title=r.get("title")) for r in res_res.data]

    act_res = supabase.table("task_activity").select("*").eq("task_id", task_id).order("timestamp", desc=True).limit(settings.AI_ACTIVITY_LIMIT).execute()
    activity = [TaskActivityInput(id=a["id"], event_type=a["event_type"], url=a.get("url"), title=a.get("title"), timestamp=a["timestamp"]) for a in act_res.data]
    
    print(f"DEBUG: Found {len(resources)} resources and {len(activity)} activities for task {task_id}")
    
    input_data = AIAnalysisInput(
        task_id=task_id,
        task_name=task_name,
        resources=resources,
        activity=activity
    )
    
    result = await ai_service.analyze_graph(input_data)
    
    # Save to graph
    save_ai_graph(task_id, user.id, [n.model_dump() for n in result.nodes], [e.model_dump() for e in result.edges])
    
    provider_name = type(ai_service.providers.get(settings.GRAPH_AI_PROVIDER, ai_service.placeholder)).__name__
    
    return {
        "status": "success",
        "provider_used": provider_name,
        "nodes_extracted": len(result.nodes),
        "edges_extracted": len(result.edges)
    }

@router.post("/api/tasks/{task_id}/learning-path")
async def generate_task_learning_path(task_id: str, user = Depends(get_current_user)):
    from app.supabase import get_supabase
    from app.services.ai.service import ai_service
    from app.services.graph_service import get_task_graph
    
    supabase = get_supabase()
    
    # 1. Verify ownership & get task name
    task_res = supabase.table("tasks").select("*").eq("id", task_id).execute()
    if not task_res.data or task_res.data[0]["user_id"] != user.id:
        raise HTTPException(status_code=403, detail="Not authorized or task not found")
        
    task_name = task_res.data[0]["name"]
    
    # 2. Get Graph Data
    graph_data = get_task_graph(task_id, user.id)
    if not graph_data or not graph_data.get('nodes'):
        raise HTTPException(status_code=400, detail="Not enough graph data to generate a learning path. Please run graph analysis first.")

    # 3. Call AI
    markdown_path = await ai_service.generate_learning_path(task_name, graph_data['nodes'], graph_data['edges'])
    
    # 4. Save to task_ai_analyses
    data = {
        "task_id": task_id,
        "user_id": user.id,
        "analysis_type": "learning_path",
        "result": {"markdown": markdown_path}
    }
    supabase.table("task_ai_analyses").insert(data).execute()
    
    return {"status": "success", "markdown": markdown_path}

@router.get("/api/tasks/{task_id}/learning-path")
def get_task_learning_path(task_id: str, user = Depends(get_current_user)):
    from app.supabase import get_supabase
    supabase = get_supabase()
    
    # Get the latest learning path
    res = supabase.table("task_ai_analyses").select("*").eq("task_id", task_id).eq("user_id", user.id).eq("analysis_type", "learning_path").order("created_at", desc=True).limit(1).execute()
    
    if not res.data:
        return {"markdown": None}
        
    return {"markdown": res.data[0]["result"].get("markdown")}
