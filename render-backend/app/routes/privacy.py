from datetime import datetime, timezone
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.auth import get_current_user
from app.supabase import get_supabase

router = APIRouter()


class ConsentUpdateRequest(BaseModel):
    version: int = 1
    accepted: bool = True
    tab_activity: bool = True
    ai_processing: bool = True


@router.get("/api/privacy/policy")
def get_privacy_policy():
    """Public privacy notice metadata for DPDP Act (2023), EU/UK GDPR, and US CCPA/CPRA."""
    return {
        "version": 1,
        "frameworks": ["India DPDP Act 2023", "EU/UK GDPR", "US CCPA/CPRA"],
        "sells_personal_data": False,
        "data_collected": [
            "Account email and user ID for authentication",
            "User-saved tasks, resource URLs, titles, and notes",
            "Optional active-task browser tab activity (when consented)",
            "Optional AI analysis and knowledge graph outputs (when consented)",
        ],
        "rights": [
            "Access and export personal data (/api/privacy/export)",
            "Withdraw consent at any time (/api/privacy/consent)",
            "Erase all personal data (/api/privacy/data)",
        ],
    }


@router.get("/api/privacy/consent")
def get_user_consent(user=Depends(get_current_user)):
    supabase = get_supabase()
    try:
        res = (
            supabase.table("privacy_consents")
            .select("version, accepted, tab_activity, ai_processing, updated_at")
            .eq("user_id", user.id)
            .execute()
        )
        if res.data:
            return res.data[0]
    except Exception:
        pass
    return {
        "version": 1,
        "accepted": False,
        "tab_activity": True,
        "ai_processing": True,
        "updated_at": None,
    }


@router.post("/api/privacy/consent")
def update_user_consent(body: ConsentUpdateRequest, user=Depends(get_current_user)):
    supabase = get_supabase()
    payload = {
        "user_id": user.id,
        "version": body.version,
        "accepted": body.accepted,
        "tab_activity": body.tab_activity,
        "ai_processing": body.ai_processing,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        supabase.table("privacy_consents").upsert(payload, on_conflict="user_id").execute()
    except Exception:
        # Table may not exist yet in older deployments; return acknowledged payload
        pass
    return {"status": "success", "consent": payload}


@router.get("/api/privacy/export")
def export_user_data(user=Depends(get_current_user)):
    """GDPR / DPDP data portability export scoped to the authenticated user."""
    supabase = get_supabase()
    export_tables = [
        "tasks",
        "task_resources",
        "task_activities",
        "knowledge_items",
        "shared_briefs",
    ]
    data: Dict[str, List[Any]] = {}
    for table in export_tables:
        try:
            res = supabase.table(table).select("*").eq("user_id", user.id).execute()
            data[table] = res.data or []
        except Exception:
            data[table] = []
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user_id": user.id,
        "data": data,
    }


@router.delete("/api/privacy/data")
def erase_user_data(user=Depends(get_current_user)):
    """DPDP / GDPR / CCPA right-to-erasure endpoint scoped to the authenticated user."""
    supabase = get_supabase()
    tables_in_order = [
        "task_edges",
        "task_nodes",
        "task_clusters",
        "task_ai_analyses",
        "task_activities",
        "task_resources",
        "knowledge_items",
        "shared_briefs",
        "privacy_consents",
        "tasks",
    ]
    deleted_tables: List[str] = []
    for table in tables_in_order:
        try:
            supabase.table(table).delete().eq("user_id", user.id).execute()
            deleted_tables.append(table)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to erase {table}: {str(e)}")

    auth_deleted = False
    try:
        supabase.auth.admin.delete_user(user.id)
        auth_deleted = True
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete auth account: {str(e)}")

    return {
        "status": "success",
        "erased_tables": deleted_tables,
        "auth_deleted": auth_deleted,
    }
