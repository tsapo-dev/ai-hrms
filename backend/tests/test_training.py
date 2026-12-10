from app.main import app


def test_training_endpoints_are_not_exposed_without_database_support():
    paths = app.openapi()["paths"]
    assert not any(
        path == "/api/v1/training" or path.startswith("/api/v1/training/")
        for path in paths
    )

