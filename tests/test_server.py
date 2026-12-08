import pytest

pytest.importorskip("httpx")
from starlette.testclient import TestClient  # noqa: E402


def test_api_dasar(tmp_path, monkeypatch):
    monkeypatch.setenv("EVALTUMOR_DATA", str(tmp_path))
    import importlib

    from evaltumor import server
    importlib.reload(server)
    c = TestClient(server.app)
    assert c.get("/api/info").json()["versi"]
    assert c.get("/").status_code == 200
    assert c.get("/api/cases").json() == []
    assert c.get("/api/cases/tidak-ada").status_code == 404
