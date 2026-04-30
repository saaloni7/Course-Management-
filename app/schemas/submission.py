from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class SubmissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enrollment_id: UUID
    assignment_id: UUID
    student_id: UUID
    file_name: str
    mime_type: str
    size_bytes: int
    ai_summary: Optional[str] = None
    ai_strengths: Optional[str] = None
    ai_weaknesses: Optional[str] = None
    ai_suggested_score: Optional[float] = None
    ai_analyzed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class SubmissionAnalysis(BaseModel):
    summary: str
    strengths: str
    weaknesses: str
    suggested_score: float
