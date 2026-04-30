import io
import json
import logging
import re
from typing import Optional

import httpx
from pypdf import PdfReader

from app.config.settings import settings
from app.exceptions import AppException
from app.schemas.submission import SubmissionAnalysis

logger = logging.getLogger(__name__)

PROMPT_TEMPLATE = """You are an experienced teaching assistant grading a student submission.

Assignment: {assignment_title}
Description: {assignment_description}
Maximum points: {max_points}

The student's submission text is below (extracted from PDF). Evaluate it and respond with ONLY a JSON object using this exact schema (no markdown, no commentary, no code fences):

{{
  "summary": "2-3 sentence overview of the submission",
  "strengths": "bullet-style strengths separated by '; '",
  "weaknesses": "bullet-style weaknesses or areas to improve separated by '; '",
  "suggested_score": <number between 0 and {max_points}>
}}

Submission text:
---
{submission_text}
---
"""


def extract_pdf_text(pdf_bytes: bytes, max_chars: int = 18000) -> str:
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
    except Exception as exc:
        raise AppException(
            code="pdf_unreadable",
            message=f"Could not read PDF: {exc}",
            status_code=422,
        )
    parts: list[str] = []
    total = 0
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        if not text:
            continue
        parts.append(text)
        total += len(text)
        if total >= max_chars:
            break
    joined = "\n\n".join(parts).strip()
    if len(joined) > max_chars:
        joined = joined[:max_chars] + "\n\n[...truncated]"
    return joined


def _coerce_json(raw: str) -> Optional[dict]:
    raw = raw.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", raw, re.DOTALL)
    if fence:
        raw = fence.group(1).strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                return None
    return None


class AIAnalyzerService:
    """Wraps Google Gemini's generateContent endpoint to grade PDFs."""

    BASE = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(self) -> None:
        self.api_key = settings.GOOGLE_AI_API_KEY
        self.model = settings.GOOGLE_AI_MODEL

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    async def analyze(
        self,
        *,
        pdf_bytes: bytes,
        assignment_title: str,
        assignment_description: str,
        max_points: float,
    ) -> SubmissionAnalysis:
        if not self.configured:
            raise AppException(
                code="ai_not_configured",
                message="GOOGLE_AI_API_KEY is not configured on the server",
                status_code=503,
            )

        text = extract_pdf_text(pdf_bytes)
        if not text:
            raise AppException(
                code="pdf_no_text",
                message="No extractable text found in the PDF",
                status_code=422,
            )

        prompt = PROMPT_TEMPLATE.format(
            assignment_title=assignment_title,
            assignment_description=assignment_description or "(none provided)",
            max_points=max_points,
            submission_text=text,
        )

        url = f"{self.BASE}/{self.model}:generateContent?key={self.api_key}"
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(url, json=body)
        except httpx.HTTPError as exc:
            logger.exception("Gemini request failed")
            raise AppException(
                code="ai_request_failed",
                message=f"AI request failed: {exc}",
                status_code=502,
            )

        if resp.status_code != 200:
            logger.error("Gemini returned %s: %s", resp.status_code, resp.text[:500])
            raise AppException(
                code="ai_request_failed",
                message=f"AI provider returned {resp.status_code}",
                status_code=502,
                details={"provider_status": resp.status_code},
            )

        data = resp.json()
        try:
            text_out = data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError) as exc:
            logger.error("Unexpected Gemini response shape: %s", data)
            raise AppException(
                code="ai_response_invalid",
                message=f"AI response was not in the expected shape: {exc}",
                status_code=502,
            )

        parsed = _coerce_json(text_out)
        if not parsed:
            raise AppException(
                code="ai_response_invalid",
                message="AI did not return valid JSON",
                status_code=502,
                details={"raw": text_out[:500]},
            )

        try:
            score = float(parsed.get("suggested_score", 0))
        except (TypeError, ValueError):
            score = 0.0
        score = max(0.0, min(score, float(max_points)))

        return SubmissionAnalysis(
            summary=str(parsed.get("summary", "")).strip()[:4000],
            strengths=str(parsed.get("strengths", "")).strip()[:4000],
            weaknesses=str(parsed.get("weaknesses", "")).strip()[:4000],
            suggested_score=score,
        )
