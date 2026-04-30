from typing import Dict, List
from uuid import UUID

from pydantic import BaseModel


class CourseAnalytics(BaseModel):
    course_id: UUID
    course_code: str
    course_title: str
    total_enrolled: int
    capacity: int
    fill_rate: float  # percentage
    total_assignments: int
    average_score: float


class PlatformAnalytics(BaseModel):
    total_users: int
    total_students: int
    total_instructors: int
    total_admins: int
    total_courses: int
    total_published_courses: int
    total_enrollments: int
    total_active_enrollments: int
    enrollments_by_status: Dict[str, int]


class InstructorAnalytics(BaseModel):
    instructor_id: UUID
    courses_taught: int
    total_students: int
    average_class_size: float
    courses: List[CourseAnalytics] = []


class StudentAnalytics(BaseModel):
    student_id: UUID
    enrolled_courses: int
    completed_courses: int
    average_gpa: float
    total_credits: int
