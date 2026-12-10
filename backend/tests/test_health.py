from fastapi.testclient import TestClient

from app.main import app


def test_health_endpoint_returns_expected_contract():
    with TestClient(app) as client:
        response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "healthy",
        "application": "AI-HRMS",
    }
