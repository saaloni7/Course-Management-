from typing import Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.config.database import Base
from app.models.base import TimestampMixin


class Grade(Base, TimestampMixin):
    __tablename__ = "grades"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid4
    )
    enrollment_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("enrollments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assignment_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("assignments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    points: Mapped[float] = mapped_column(Float, nullable=False)
    feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    graded_by_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    enrollment: Mapped["Enrollment"] = relationship(
        "Enrollment", back_populates="grades"
    )
    assignment: Mapped["Assignment"] = relationship(
        "Assignment", back_populates="grades"
    )

    __table_args__ = (
        UniqueConstraint(
            "enrollment_id",
            "assignment_id",
            name="uq_grades_enrollment_assignment",
        ),
        CheckConstraint("points >= 0", name="ck_grades_points_non_negative"),
        Index("ix_grades_assignment", "assignment_id"),
    )

    def __repr__(self) -> str:
        return f"<Grade id={self.id} points={self.points}>"
