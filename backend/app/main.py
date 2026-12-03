
from fastapi import FastAPI

app = FastAPI(
    title="AI-HRMS API",
    description="Human Resource Management System API",
    version="1.0.0"
)


@app.get("/")
def root():
    return {
        "message": "AI-HRMS Backend is running successfully"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }
