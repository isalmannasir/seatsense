"""SeatSense AI service."""
import hmac
import os

from fastapi import FastAPI, Header, HTTPException

from .parse import ParseRequest, ParseResult, parse_query

app = FastAPI(title="SeatSense AI service")


@app.get("/health")
def health() -> dict[str, str]:
    return {"service": "ai", "status": "ok"}


def _check_token(token: str | None) -> None:
    expected = os.environ.get("AI_SERVICE_TOKEN")
    if not expected:
        raise HTTPException(503, "AI service token not configured")
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(401, "Unauthorised")


@app.post("/parse", response_model=ParseResult)
def parse(req: ParseRequest, x_ss_ai_token: str | None = Header(default=None)) -> ParseResult:
    _check_token(x_ss_ai_token)
    return parse_query(req)
