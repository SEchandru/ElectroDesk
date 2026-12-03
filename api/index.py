from __future__ import annotations

import sys
import traceback
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

try:
    from app.main import app, init_db_and_seed  # noqa: E402

    init_db_and_seed()
except Exception as startup_exc:  # pragma: no cover
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse

    err_type = type(startup_exc).__name__
    err_msg = str(startup_exc)
    err_tb = traceback.format_exc()

    app = FastAPI(title="ElectroDesk API (Startup Diagnostic)")

    @app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
    async def startup_error_handler(rest: str):
        return JSONResponse(
            status_code=500,
            content={
                "detail": f"Backend startup error ({err_type}): {err_msg}",
                "trace_tail": err_tb.splitlines()[-6:],
            },
        )
