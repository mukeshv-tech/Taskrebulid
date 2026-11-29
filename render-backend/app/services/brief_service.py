import hashlib
import hmac
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from app.services.graph_service import get_task_graph
from app.supabase import get_supabase

_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def _hash_passcode(passcode: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", passcode.encode("utf-8"), salt, 100_000)
    return f"{salt.hex()}${digest.hex()}"


def _verify_passcode(passcode: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.pbkdf2_hmac("sha256", passcode.encode("utf-8"), salt, 100_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _safe_http_url(url: Optional[str]) -> str:
    """Allow only http:// and https:// URLs to prevent javascript:/data: XSS."""
    if not url or not isinstance(url, str):
        return ""
    cleaned = url.strip()
    try:
        parsed = urlparse(cleaned)
        if parsed.scheme.lower() in ("http", "https") and parsed.netloc:
            return cleaned
    except Exception:
        pass
    return ""


def _parse_iso_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        normalized = value.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _verify_task_owner(supabase: Any, task_id: str, user_id: str) -> Dict[str, Any]:
    task_res = supabase.table("tasks").select("*").eq("id", task_id).execute()
    if not task_res.data or str(task_res.data[0].get("user_id")) != str(user_id):
        raise ValueError("Not authorized or task not found")
    return task_res.data[0]


def build_sanitized_brief_payload(
    user_id: str,
    task_id: str,
    include_graph: bool = True,
    include_activity: bool = False,
) -> Dict[str, Any]:
    """Assemble a sanitized, PII-free snapshot of a task's research brief."""
    supabase = get_supabase()
    task = _verify_task_owner(supabase, task_id, user_id)

    # 1. Resources (only public-safe fields: title, url)
    res_resp = (
        supabase.table("task_resources")
        .select("id, title, url, created_at")
        .eq("task_id", task_id)
        .execute()
    )
    raw_resources = res_resp.data or []
    resource_title_map = {
        str(r.get("id")): (r.get("title") or r.get("url") or "Untitled Resource")
        for r in raw_resources
    }
    resources: List[Dict[str, Any]] = []
    for r in raw_resources:
        safe_url = _safe_http_url(r.get("url"))
        if safe_url:
            resources.append(
                {
                    "title": r.get("title") or "Untitled Resource",
                    "url": safe_url,
                }
            )

    # 2. Latest AI Analysis
    ai_resp = (
        supabase.table("task_ai_analyses")
        .select("result, created_at")
        .eq("task_id", task_id)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    ai_result: Dict[str, Any] = {}
    if ai_resp.data and isinstance(ai_resp.data[0].get("result"), dict):
        ai_result = ai_resp.data[0]["result"]

    topics = []
    for t in ai_result.get("topics") or []:
        if isinstance(t, dict):
            topics.append(
                {
                    "name": str(t.get("name") or ""),
                    "confidence": t.get("confidence"),
                }
            )
        else:
            topics.append({"name": str(t), "confidence": None})

    resource_analysis = []
    for ra in ai_result.get("resource_analysis") or []:
        if not isinstance(ra, dict):
            continue
        rid = str(ra.get("resource_id") or "")
        resource_analysis.append(
            {
                "resource_name": resource_title_map.get(rid, rid or "Resource"),
                "relevance": ra.get("relevance") or "Medium",
                "reason": ra.get("reason") or "",
            }
        )

    # 3. Optional Knowledge Graph (sanitized nodes & non-rejected edges)
    graph_payload: Optional[Dict[str, Any]] = None
    if include_graph:
        raw_graph = get_task_graph(task_id, user_id)
        raw_nodes = raw_graph.get("nodes") or []
        raw_edges = [
            e for e in (raw_graph.get("edges") or []) if not e.get("is_rejected")
        ]
        graph_payload = {
            "nodes": [
                {
                    "id": str(n.get("id")),
                    "label": n.get("label") or "",
                    "node_type": n.get("node_type") or "concept",
                    "description": n.get("description") or "",
                }
                for n in raw_nodes
            ],
            "edges": [
                {
                    "source": str(e.get("source_node_id")),
                    "target": str(e.get("target_node_id")),
                    "relationship_type": e.get("relationship_type") or "related_to",
                }
                for e in raw_edges
            ],
        }

    # 4. Optional Activity Timeline (disabled by default for privacy)
    activities: List[Dict[str, Any]] = []
    if include_activity:
        act_resp = (
            supabase.table("task_activity")
            .select("event_type, title, url, timestamp")
            .eq("task_id", task_id)
            .order("timestamp", desc=True)
            .limit(30)
            .execute()
        )
        for act in act_resp.data or []:
            activities.append(
                {
                    "event_type": act.get("event_type") or "event",
                    "title": act.get("title") or "",
                    "url": _safe_http_url(act.get("url")),
                    "timestamp": act.get("timestamp") or "",
                }
            )

    return {
        "task_name": task.get("name") or "Untitled Research Brief",
        "task_created_at": task.get("created_at"),
        "summary": ai_result.get("task_summary") or "",
        "topics": [t for t in topics if t["name"]],
        "resources": resources,
        "resource_analysis": resource_analysis,
        "suggested_next_steps": [
            str(s) for s in (ai_result.get("suggested_next_steps") or []) if s
        ],
        "graph": graph_payload,
        "activities": activities,
    }


def create_or_refresh_share(
    user_id: str,
    task_id: str,
    include_graph: bool = True,
    include_activity: bool = False,
    expires_in_days: Optional[int] = None,
    passcode: Optional[str] = None,
    clear_passcode: bool = False,
    max_views: Optional[int] = None,
) -> Dict[str, Any]:
    """Create a new active share link for a task or refresh its existing snapshot."""
    supabase = get_supabase()
    payload = build_sanitized_brief_payload(
        user_id=user_id,
        task_id=task_id,
        include_graph=include_graph,
        include_activity=include_activity,
    )

    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    expires_at_iso = (
        (now_dt + timedelta(days=expires_in_days)).isoformat()
        if expires_in_days is not None and expires_in_days > 0
        else None
    )

    existing_resp = (
        supabase.table("shared_briefs")
        .select("*")
        .eq("task_id", task_id)
        .eq("user_id", str(user_id))
        .eq("is_active", True)
        .limit(1)
        .execute()
    )

    existing = existing_resp.data[0] if existing_resp.data else None
    # Never resurrect an expired or view-exhausted token; deactivate it and mint a fresh one
    if existing:
        exp = _parse_iso_dt(existing.get("expires_at"))
        ex_max = existing.get("max_views")
        ex_views = int(existing.get("view_count") or 0)
        if (exp and exp < now_dt) or (ex_max is not None and ex_views >= int(ex_max)):
            supabase.table("shared_briefs").update(
                {"is_active": False, "updated_at": now_iso}
            ).eq("id", existing["id"]).execute()
            existing = None

    cleaned_passcode = passcode.strip() if isinstance(passcode, str) else ""
    if cleaned_passcode:
        next_passcode_hash: Optional[str] = _hash_passcode(cleaned_passcode)
    elif clear_passcode:
        next_passcode_hash = None
    else:
        next_passcode_hash = existing.get("passcode_hash") if existing else None

    if existing:
        update_data = {
            "title": payload["task_name"],
            "payload": payload,
            "include_graph": include_graph,
            "include_activity": include_activity,
            "passcode_hash": next_passcode_hash,
            "max_views": max_views,
            "updated_at": now_iso,
            "expires_at": expires_at_iso,
        }
        upd_resp = (
            supabase.table("shared_briefs")
            .update(update_data)
            .eq("id", existing["id"])
            .execute()
        )
        row = upd_resp.data[0] if upd_resp.data else {**existing, **update_data}
    else:
        share_token = secrets.token_urlsafe(24)
        insert_data = {
            "user_id": str(user_id),
            "task_id": task_id,
            "share_token": share_token,
            "title": payload["task_name"],
            "payload": payload,
            "include_graph": include_graph,
            "include_activity": include_activity,
            "passcode_hash": next_passcode_hash,
            "max_views": max_views,
            "is_active": True,
            "view_count": 0,
            "created_at": now_iso,
            "updated_at": now_iso,
            "expires_at": expires_at_iso,
        }
        ins_resp = supabase.table("shared_briefs").insert(insert_data).execute()
        if not ins_resp.data:
            raise RuntimeError("Failed to create shared brief")
        row = ins_resp.data[0]

    return {
        "share_token": row["share_token"],
        "title": row["title"],
        "include_graph": row.get("include_graph", include_graph),
        "include_activity": row.get("include_activity", include_activity),
        "has_passcode": bool(row.get("passcode_hash")),
        "max_views": row.get("max_views"),
        "is_active": row.get("is_active", True),
        "view_count": row.get("view_count", 0),
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
        "expires_at": row.get("expires_at"),
    }


def get_share_status(user_id: str, task_id: str) -> Optional[Dict[str, Any]]:
    """Return active share metadata for a task owned by user_id, or None."""
    supabase = get_supabase()
    _verify_task_owner(supabase, task_id, user_id)

    resp = (
        supabase.table("shared_briefs")
        .select(
            "share_token, title, include_graph, include_activity, passcode_hash, max_views, is_active, view_count, created_at, updated_at, expires_at"
        )
        .eq("task_id", task_id)
        .eq("user_id", str(user_id))
        .eq("is_active", True)
        .limit(1)
        .execute()
    )
    if not resp.data:
        return None
    row = resp.data[0]
    exp = _parse_iso_dt(row.get("expires_at"))
    if exp and exp < datetime.now(timezone.utc):
        return None
    max_views = row.get("max_views")
    view_count = int(row.get("view_count") or 0)
    if max_views is not None and view_count >= int(max_views):
        return None
    return {
        "share_token": row["share_token"],
        "title": row["title"],
        "include_graph": row.get("include_graph", True),
        "include_activity": row.get("include_activity", False),
        "has_passcode": bool(row.get("passcode_hash")),
        "max_views": max_views,
        "is_active": row.get("is_active", True),
        "view_count": view_count,
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
        "expires_at": row.get("expires_at"),
    }


def revoke_share(user_id: str, task_id: str) -> bool:
    """Deactivate any active share links for the given task."""
    supabase = get_supabase()
    _verify_task_owner(supabase, task_id, user_id)

    supabase.table("shared_briefs").update(
        {"is_active": False, "updated_at": datetime.now(timezone.utc).isoformat()}
    ).eq("task_id", task_id).eq("user_id", str(user_id)).eq("is_active", True).execute()
    return True


def get_public_brief(
    share_token: str,
    increment_view: bool = True,
    passcode: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Fetch an active, non-expired shared brief by token without exposing PII."""
    if not share_token or not _TOKEN_RE.match(share_token):
        return None

    supabase = get_supabase()
    resp = (
        supabase.table("shared_briefs")
        .select("id, title, payload, include_graph, include_activity, passcode_hash, max_views, is_active, view_count, created_at, updated_at, expires_at")
        .eq("share_token", share_token)
        .eq("is_active", True)
        .limit(1)
        .execute()
    )
    if not resp.data:
        return None

    row = resp.data[0]
    exp = _parse_iso_dt(row.get("expires_at"))
    if exp and exp < datetime.now(timezone.utc):
        return None

    max_views = row.get("max_views")
    current_count = int(row.get("view_count") or 0)
    if max_views is not None and current_count >= int(max_views):
        return None

    stored_hash = row.get("passcode_hash")
    if stored_hash:
        if not passcode:
            return {
                "requires_passcode": True,
                "title": "Protected Research Brief",
                "view_count": current_count,
                "max_views": max_views,
            }
        if not _verify_passcode(passcode, stored_hash):
            raise PermissionError("Invalid passcode")

    new_count = current_count
    if increment_view:
        new_count += 1
        update_fields: Dict[str, Any] = {"view_count": new_count}
        if max_views is not None and new_count >= int(max_views):
            update_fields["is_active"] = False
        try:
            supabase.table("shared_briefs").update(update_fields).eq(
                "id", row["id"]
            ).execute()
        except Exception:
            # View count increment is best-effort and should not block reading
            pass

    return {
        "requires_passcode": False,
        "title": row["title"],
        "payload": row["payload"],
        "include_graph": row.get("include_graph", True),
        "include_activity": row.get("include_activity", False),
        "view_count": new_count,
        "max_views": max_views,
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
        "expires_at": row.get("expires_at"),
    }
