import os
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Keep Pydantic Settings from loading the developer's backend/.env during tests.
_test_cwd = tempfile.TemporaryDirectory(prefix="ai-hrms-tests-")
os.chdir(_test_cwd.name)
os.environ["SUPABASE_URL"] = "https://test-project.supabase.co"
os.environ["SUPABASE_PUBLISHABLE_KEY"] = "test-publishable-key"
os.environ["SUPABASE_JWT_AUDIENCE"] = "authenticated"
os.environ["FRONTEND_ORIGINS"] = "http://localhost:5173"
