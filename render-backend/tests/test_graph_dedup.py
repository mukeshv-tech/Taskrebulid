from app.services.graph_service import (
    normalize_label,
    are_labels_semantically_equivalent,
    find_canonical_node_key
)


def test_normalize_label():
    assert normalize_label("  `FastAPI`  ") == "FastAPI"
    assert normalize_label("**PostgreSQL**") == "PostgreSQL"
    assert normalize_label("vector_search") == "vector search"
    assert normalize_label("vector-search") == "vector search"
    assert normalize_label("   hybrid   search  ") == "hybrid search"


def test_are_labels_semantically_equivalent():
    # Exact case-insensitive
    assert are_labels_semantically_equivalent("FastAPI", "fastapi")
    # Pluralization
    assert are_labels_semantically_equivalent("resource", "resources")
    assert are_labels_semantically_equivalent("activity", "activities")
    # Hyphen vs space
    assert are_labels_semantically_equivalent("vector-search", "vector search")
    # Not equivalent
    assert not are_labels_semantically_equivalent("Python", "Rust")
    assert not are_labels_semantically_equivalent("PostgreSQL", "SQLite")


def test_find_canonical_node_key():
    existing_keys = ["fastapi", "postgresql", "hybrid search", "resources"]
    assert find_canonical_node_key("FastAPI", existing_keys) == "fastapi"
    assert find_canonical_node_key("resource", existing_keys) == "resources"
    assert find_canonical_node_key("hybrid-search", existing_keys) == "hybrid search"
    assert find_canonical_node_key("Unknown Concept", existing_keys) is None


class _FakeQuery:
    def __init__(self, data):
        self._data = data

    def select(self, *args, **kwargs):
        return self

    def insert(self, payload):
        self._data = [{"id": "new-id", **payload}]
        return self

    def update(self, payload):
        self._data = [{"id": "updated-id", **payload}]
        return self

    def eq(self, *args, **kwargs):
        return self

    def in_(self, *args, **kwargs):
        return self

    def execute(self):
        return type("Resp", (), {"data": self._data})()


class _FakeSupabase:
    def __init__(self, table_responses):
        self.table_responses = table_responses

    def table(self, name):
        return _FakeQuery(self.table_responses.get(name, []))


def test_create_node_returns_existing_canonical(monkeypatch):
    from app.services import graph_service

    fake_sb = _FakeSupabase({
        "tasks": [{"id": "t1"}],
        "task_nodes": [{"id": "n1", "label": "Vector Search", "node_type": "concept"}],
    })
    monkeypatch.setattr(graph_service, "get_supabase", lambda: fake_sb)

    node = graph_service.create_node("t1", "u1", "vector-search", "concept")
    assert node["id"] == "n1"


def test_create_node_validates_type_and_label(monkeypatch):
    import pytest
    from app.services import graph_service

    with pytest.raises(ValueError):
        graph_service.create_node("t1", "u1", "   ", "concept")

    with pytest.raises(ValueError):
        graph_service.create_node("t1", "u1", "Valid", "invalid_type")


def test_create_edge_rejects_self_loop():
    import pytest
    from app.services import graph_service

    with pytest.raises(ValueError):
        graph_service.create_edge("t1", "u1", "n1", "n1", "related_to")


def test_update_node_updates_fields(monkeypatch):
    from app.services import graph_service

    fake_sb = _FakeSupabase({
        "tasks": [{"id": "t1"}],
        "task_nodes": [{"id": "n1", "label": "Old"}],
    })
    monkeypatch.setattr(graph_service, "get_supabase", lambda: fake_sb)

    updated = graph_service.update_node("t1", "n1", "u1", label="New_Label", node_type="resource", description="Docs")
    assert updated["label"] == "New Label"
    assert updated["node_type"] == "resource"
    assert updated["description"] == "Docs"
