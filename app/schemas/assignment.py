from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AssignmentBase(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    max_points: float = Field(default=100.0, gt=0)
    weight: float = Field(default=1.0, ge=0)
    due_date: Optional[datetime] = None


class AssignmentCreate(AssignmentBase):
    course_id: UUID


class AssignmentUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    max_points: Optional[float] = Field(default=None, gt=0)
    weight: Optional[float] = Field(default=None, ge=0)
    due_date: Optional[datetime] = None


class AssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    course_id: UUID
    title: str
    description: Optional[str]
    max_points: float
    weight: float
    due_date: Optional[datetime]
    created_at: datetime
    updated_at: datetime
