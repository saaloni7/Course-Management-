from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.core.enums import EnrollmentStatus


class EnrollmentCreate(BaseModel):
    course_id: UUID
    student_id: Optional[UUID] = None  # admin/instructor can enroll on behalf


class EnrollmentUpdate(BaseModel):
    status: EnrollmentStatus


class EnrollmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_id: UUID
    course_id: UUID
    status: EnrollmentStatus
    created_at: datetime
    updated_at: datetime
