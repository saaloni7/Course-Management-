from datetime import date, datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.enums import CourseStatus


class CourseBase(BaseModel):
    code: str = Field(min_length=2, max_length=20)
    title: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    credits: int = Field(default=3, ge=0, le=20)
    capacity: int = Field(default=30, ge=0, le=10000)
    status: CourseStatus = CourseStatus.DRAFT
    start_date: Optional[date] = None
    end_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class CourseCreate(CourseBase):
    instructor_id: Optional[UUID] = None  # admin can override; instructors default to self


class CourseUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    credits: Optional[int] = Field(default=None, ge=0, le=20)
    capacity: Optional[int] = Field(default=None, ge=0, le=10000)
    status: Optional[CourseStatus] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    instructor_id: Optional[UUID] = None


class CourseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    title: str
    description: Optional[str]
    credits: int
    capacity: int
    status: CourseStatus
    start_date: Optional[date]
    end_date: Optional[date]
    instructor_id: UUID
    created_at: datetime
    updated_at: datetime


class CourseDetailResponse(CourseResponse):
    enrolled_count: int = 0
    available_seats: int = 0
