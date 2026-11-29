import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.services.brief_service import (
    create_or_refresh_share,
    get_public_brief,
    get_share_status,
    revoke_share,
)

router = APIRouter()

# Bounded per-IP sliding-window rate limits for public endpoints
_PUBLIC_RATE_LIMIT = 60
_UNLOCK_RATE_LIMIT = 10
_RATE_WINDOW_SECS = 60.0
_MAX_TRACKED_KEYS = 2000
_ip_hits: Dict[str, Deque[float]] = defaultdict(deque)
_unlock_hits: Dict[str, Deque[float]] = defaultdict(deque)


def _extract_client_ip(request: Request) -> str:
    """Use the proxy-appended rightmost X-Forwarded-For IP (not spoofable leftmost)."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"


def _check_rate_limit(
    buckets: Dict[str, Deque[float]], key: str, limit: int
) -> None:
    now = time.monotonic()
    if key not in buckets and len(buckets) >= _MAX_TRACKED_KEYS:
        # Evict oldest/stale buckets to prevent unbounded memory growth
        stale_keys = [
            k
            for k, q in list(buckets.items())
            if not q or now - q[-1] > _RATE_WINDOW_SECS
        ]
        for k in stale_keys:
            buckets.pop(k, None)
        if len(buckets) >= _MAX_TRACKED_KEYS:
            buckets.pop(next(iter(buckets)), None)

    hits = buckets[key]
    while hits and now - hits[0] > _RATE_WINDOW_SECS:
        hits.popleft()
    if len(hits) >= limit:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please try again shortly.",
        )
    hits.append(now)


def enforce_public_rate_limit(request: Request) -> None:
    _check_rate_limit(_ip_hits, _extract_client_ip(request), _PUBLIC_RATE_LIMIT)


class ShareBriefRequest(BaseModel):
    include_graph: bool = True
    include_activity: bool = False
    expires_in_days: Optional[int] = Field(default=None, ge=1, le=365)
    passcode: Optional[str] = Field(default=None, max_length=64)
    clear_passcode: bool = False
    max_views: Optional[int] = Field(default=None, ge=1, le=10000)


class UnlockBriefRequest(BaseModel):
    passcode: str = Field(..., min_length=1, max_length=64)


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
            passcode=body.passcode,
            clear_passcode=body.clear_passcode,
            max_views=body.max_views,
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
def read_public_brief(share_token: str, request: Request, response: Response):
    enforce_public_rate_limit(request)
    response.headers["Cache-Control"] = "no-store"
    brief = get_public_brief(share_token, increment_view=True)
    if not brief:
        raise HTTPException(
            status_code=404, detail="Shared research brief not found or expired"
        )
    return brief


@router.post("/api/public/briefs/{share_token}/unlock")
def unlock_public_brief(
    share_token: str,
    body: UnlockBriefRequest,
    request: Request,
    response: Response,
):
    ip = _extract_client_ip(request)
    _check_rate_limit(_unlock_hits, f"{ip}:{share_token}", _UNLOCK_RATE_LIMIT)
    response.headers["Cache-Control"] = "no-store"
    try:
        brief = get_public_brief(
            share_token, increment_view=True, passcode=body.passcode
        )
    except PermissionError:
        raise HTTPException(status_code=403, detail="Invalid passcode")

    if not brief:
        raise HTTPException(
            status_code=404, detail="Shared research brief not found or expired"
        )
    return brief
