from app.main import app


def test_performance_endpoints_are_not_exposed_without_database_support():
    paths = app.openapi()["paths"]
    assert not any(
        path == "/api/v1/performance" or path.startswith("/api/v1/performance/")
        for path in paths
    )

