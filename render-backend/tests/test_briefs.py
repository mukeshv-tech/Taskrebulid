from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app
from app.auth import DummyUser, get_current_user

client = TestClient(app)

USER_A = DummyUser(id="11111111-1111-1111-1111-111111111111", email="userA@test.com")
USER_B = DummyUser(id="22222222-2222-2222-2222-222222222222", email="userB@test.com")


class FakeTable:
    def __init__(self, name, db):
        self.name = name
        self.db = db
        self._filters = []
        self._insert_payload = None
        self._update_payload = None
        self._limit = None

    def select(self, *args, **kwargs):
        return self

    def insert(self, payload):
        self._insert_payload = payload
        return self

    def update(self, payload):
        self._update_payload = payload
        return self

    def eq(self, field, value):
        self._filters.append((field, value))
        return self

    def order(self, *args, **kwargs):
        return self

    def limit(self, val):
        self._limit = val
        return self

    def _matches(self, row):
        return all(str(row.get(k)) == str(v) for k, v in self._filters)

    def execute(self):
        rows = self.db.setdefault(self.name, [])

        class Resp:
            def __init__(self, data):
                self.data = data

        if self._insert_payload is not None:
            new_row = dict(self._insert_payload)
            new_row.setdefault("id", f"{self.name}-{len(rows) + 1}")
            rows.append(new_row)
            return Resp([new_row])

        if self._update_payload is not None:
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._update_payload)
                    updated.append(r)
            return Resp(updated)

        matched = [r for r in rows if self._matches(r)]
        if self._limit is not None:
            matched = matched[: self._limit]
        return Resp(matched)


class FakeSupabase:
    def __init__(self, db):
        self.db = db

    def table(self, name):
        return FakeTable(name, self.db)


def _seed_db():
    return {
        "tasks": [
            {
                "id": "task-1",
                "user_id": USER_A.id,
                "name": "Auth Architecture Research",
                "created_at": "2026-11-01T10:00:00Z",
            }
        ],
        "task_resources": [
            {
                "id": "res-1",
                "task_id": "task-1",
                "title": "OAuth2 Spec",
                "url": "https://oauth.net/2/",
                "created_at": "2026-11-01T10:05:00Z",
            }
        ],
        "task_ai_analyses": [
            {
                "id": "ai-1",
                "task_id": "task-1",
                "created_at": "2026-11-01T10:10:00Z",
                "result": {
                    "task_summary": "Reviewed OAuth2 PKCE flows.",
                    "topics": [{"name": "OAuth2", "confidence": 0.95}],
                    "resource_analysis": [
                        {
                            "resource_id": "res-1",
                            "relevance": "High",
                            "reason": "Primary specification",
                        }
                    ],
                    "suggested_next_steps": ["Implement PKCE verifier"],
                },
            }
        ],
        "task_activity": [
            {
                "id": "act-1",
                "task_id": "task-1",
                "event_type": "tab_visit",
                "title": "Private Mail",
                "url": "https://mail.example.com",
                "timestamp": "2026-11-01T10:15:00Z",
            }
        ],
        "shared_briefs": [],
    }


def test_publish_read_and_revoke_brief():
    db = _seed_db()
    fake_sb = FakeSupabase(db)

    app.dependency_overrides[get_current_user] = lambda: USER_A
    try:
        with patch("app.services.brief_service.get_supabase", return_value=fake_sb), patch(
            "app.services.brief_service.get_task_graph",
            return_value={
                "nodes": [{"id": "n1", "label": "OAuth2", "node_type": "concept"}],
                "edges": [],
            },
        ):
            # 1. Publish brief (activity off by default)
            res = client.post(
                "/api/tasks/task-1/share",
                json={"include_graph": True, "include_activity": False},
            )
            assert res.status_code == 200
            data = res.json()
            token = data["share_token"]
            assert token
            assert f"/brief/{token}" in data["share_url"]

            # 2. Public read without auth
            app.dependency_overrides.clear()
            pub_res = client.get(f"/api/public/briefs/{token}")
            assert pub_res.status_code == 200
            pub = pub_res.json()
            assert pub["title"] == "Auth Architecture Research"
            assert "user_id" not in pub
            assert pub["payload"]["summary"] == "Reviewed OAuth2 PKCE flows."
            assert pub["payload"]["activities"] == []
            assert len(pub["payload"]["graph"]["nodes"]) == 1
            assert pub["view_count"] == 1

            # 3. Other user cannot revoke
            app.dependency_overrides[get_current_user] = lambda: USER_B
            forbid_res = client.delete("/api/tasks/task-1/share")
            assert forbid_res.status_code == 403

            # 4. Owner revokes -> public link returns 404
            app.dependency_overrides[get_current_user] = lambda: USER_A
            rev_res = client.delete("/api/tasks/task-1/share")
            assert rev_res.status_code == 200

            app.dependency_overrides.clear()
            gone_res = client.get(f"/api/public/briefs/{token}")
            assert gone_res.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_expired_brief_returns_404():
    db = _seed_db()
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    db["shared_briefs"].append(
        {
            "id": "sb-expired",
            "user_id": USER_A.id,
            "task_id": "task-1",
            "share_token": "expired-token-123",
            "title": "Expired Brief",
            "payload": {"task_name": "Expired Brief"},
            "is_active": True,
            "view_count": 0,
            "expires_at": past,
        }
    )
    fake_sb = FakeSupabase(db)

    with patch("app.services.brief_service.get_supabase", return_value=fake_sb):
        res = client.get("/api/public/briefs/expired-token-123")
        assert res.status_code == 404


def test_url_sanitization_and_validation_and_cache_headers():
    db = _seed_db()
    db["task_resources"].append(
        {
            "id": "res-xss",
            "task_id": "task-1",
            "title": "Evil Link",
            "url": "javascript:alert(1)",
            "created_at": "2026-11-01T10:06:00Z",
        }
    )
    fake_sb = FakeSupabase(db)

    app.dependency_overrides[get_current_user] = lambda: USER_A
    try:
        with patch("app.services.brief_service.get_supabase", return_value=fake_sb), patch(
            "app.services.brief_service.get_task_graph",
            return_value={"nodes": [], "edges": []},
        ):
            # Reject invalid expires_in_days
            bad_exp = client.post(
                "/api/tasks/task-1/share",
                json={"include_graph": False, "expires_in_days": 0},
            )
            assert bad_exp.status_code == 422

            res = client.post(
                "/api/tasks/task-1/share",
                json={"include_graph": False, "include_activity": False, "expires_in_days": 30},
            )
            assert res.status_code == 200
            token = res.json()["share_token"]

            app.dependency_overrides.clear()
            pub_res = client.get(f"/api/public/briefs/{token}")
            assert pub_res.status_code == 200
            assert pub_res.headers.get("cache-control") == "no-store"
            urls = [r["url"] for r in pub_res.json()["payload"]["resources"]]
            assert "https://oauth.net/2/" in urls
            assert all(u.startswith("https://") or u.startswith("http://") for u in urls)

            # Invalid token format should return 404 immediately
            bad_tok = client.get("/api/public/briefs/bad$token!")
            assert bad_tok.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_passcode_protection_and_expired_token_rotation():
    db = _seed_db()
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    db["shared_briefs"].append(
        {
            "id": "sb-old-expired",
            "user_id": USER_A.id,
            "task_id": "task-1",
            "share_token": "old-expired-token",
            "title": "Old",
            "payload": {"task_name": "Old"},
            "is_active": True,
            "view_count": 5,
            "expires_at": past,
        }
    )
    fake_sb = FakeSupabase(db)

    app.dependency_overrides[get_current_user] = lambda: USER_A
    try:
        with patch("app.services.brief_service.get_supabase", return_value=fake_sb), patch(
            "app.services.brief_service.get_task_graph",
            return_value={"nodes": [], "edges": []},
        ):
            # Re-publishing after expiry must mint a NEW token and deactivate the old one
            res = client.post(
                "/api/tasks/task-1/share",
                json={"include_graph": False, "passcode": "secret123"},
            )
            assert res.status_code == 200
            new_token = res.json()["share_token"]
            assert new_token != "old-expired-token"
            assert res.json()["has_passcode"] is True
            assert len(new_token) >= 24

            app.dependency_overrides.clear()

            # Old token remains dead
            assert client.get("/api/public/briefs/old-expired-token").status_code == 404

            # GET on protected brief does not leak payload or title
            locked = client.get(f"/api/public/briefs/{new_token}")
            assert locked.status_code == 200
            locked_json = locked.json()
            assert locked_json["requires_passcode"] is True
            assert "payload" not in locked_json

            # Wrong passcode -> 403
            wrong = client.post(
                f"/api/public/briefs/{new_token}/unlock",
                json={"passcode": "wrong"},
            )
            assert wrong.status_code == 403

            # Correct passcode -> 200 with payload
            ok = client.post(
                f"/api/public/briefs/{new_token}/unlock",
                json={"passcode": "secret123"},
            )
            assert ok.status_code == 200
            assert ok.json()["requires_passcode"] is False
            assert ok.json()["payload"]["summary"] == "Reviewed OAuth2 PKCE flows."
    finally:
        app.dependency_overrides.clear()


def test_custom_404_page_for_web_and_json_for_api():
    page_res = client.get("/some/nonexistent/route")
    assert page_res.status_code == 404
    assert "text/html" in page_res.headers.get("content-type", "")

    api_res = client.get("/api/nonexistent/endpoint")
    assert api_res.status_code == 404
    assert "application/json" in api_res.headers.get("content-type", "")


def test_max_views_burn_after_reading():
    db = _seed_db()
    fake_sb = FakeSupabase(db)

    app.dependency_overrides[get_current_user] = lambda: USER_A
    try:
        with patch("app.services.brief_service.get_supabase", return_value=fake_sb), patch(
            "app.services.brief_service.get_task_graph",
            return_value={"nodes": [], "edges": []},
        ):
            bad_mv = client.post(
                "/api/tasks/task-1/share",
                json={"include_graph": False, "max_views": 0},
            )
            assert bad_mv.status_code == 422

            res = client.post(
                "/api/tasks/task-1/share",
                json={"include_graph": False, "max_views": 1},
            )
            assert res.status_code == 200
            token = res.json()["share_token"]
            assert res.json()["max_views"] == 1

            app.dependency_overrides.clear()

            # 1st view succeeds and burns the link
            first = client.get(f"/api/public/briefs/{token}")
            assert first.status_code == 200
            assert first.json()["view_count"] == 1
            assert first.json()["max_views"] == 1

            # 2nd view returns 404
            second = client.get(f"/api/public/briefs/{token}")
            assert second.status_code == 404
    finally:
        app.dependency_overrides.clear()
