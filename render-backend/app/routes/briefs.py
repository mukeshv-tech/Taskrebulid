from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from app.auth import get_current_user
from app.services.brief_service import (
    create_or_refresh_share,
    get_public_brief,
    get_share_status,
    revoke_share,
)

router = APIRouter()


class ShareBriefRequest(BaseModel):
    include_graph: bool = True
    include_activity: bool = False
    expires_in_days: Optional[int] = None


def _build_share_url(request: Request, share_token: str) -> str:
    base = str(request.base_url).rstrip("/")
    return f"{base}/brief/{share_token}"


@router.post("/api/tasks/{task_id}/share")
def publish_task_brief(
    task_id: str,
    body: ShareBriefRequest,
    request: Request,
    user=Depends(get_current_user),
):
    try:
        record = create_or_refresh_share(
            user_id=user.id,
            task_id=task_id,
            include_graph=body.include_graph,
            include_activity=body.include_activity,
            expires_in_days=body.expires_in_days,
        )
        return {
            **record,
            "share_url": _build_share_url(request, record["share_token"]),
        }
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to publish brief: {str(e)}")


@router.get("/api/tasks/{task_id}/share")
def get_task_share_status(
    task_id: str,
    request: Request,
    user=Depends(get_current_user),
):
    try:
        record = get_share_status(user_id=user.id, task_id=task_id)
        if not record:
            return {"is_active": False}
        return {
            **record,
            "share_url": _build_share_url(request, record["share_token"]),
        }
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Failed to check share status: {str(e)}"
        )


@router.delete("/api/tasks/{task_id}/share")
def revoke_task_share(task_id: str, user=Depends(get_current_user)):
    try:
        revoke_share(user_id=user.id, task_id=task_id)
        return {"status": "revoked"}
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to revoke share: {str(e)}")


@router.get("/api/public/briefs/{share_token}")
def read_public_brief(share_token: str):
    brief = get_public_brief(share_token)
    if not brief:
        raise HTTPException(
            status_code=404, detail="Shared research brief not found or expired"
        )
    return brief
