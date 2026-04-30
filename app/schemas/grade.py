from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class GradeCreate(BaseModel):
    enrollment_id: UUID
    assignment_id: UUID
    points: float = Field(ge=0)
    feedback: Optional[str] = None


class GradeUpdate(BaseModel):
    points: Optional[float] = Field(default=None, ge=0)
    feedback: Optional[str] = None


class GradeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enrollment_id: UUID
    assignment_id: UUID
    points: float
    feedback: Optional[str]
    graded_by_id: Optional[UUID]
    created_at: datetime
    updated_at: datetime


class GpaSummary(BaseModel):
    student_id: UUID
    course_id: Optional[UUID] = None
    total_weighted_score: float
    total_weight: float
    gpa_percentage: float  # weighted_grades / weights * 100
    letter_grade: str
    grades: List[GradeResponse] = []
