import logging
import smtplib
from email.message import EmailMessage
from typing import Optional

from app.config.settings import settings

logger = logging.getLogger(__name__)


class EmailService:
    """Synchronous SMTP sender invoked from Celery worker tasks.

    The worker process is expected to handle retries; this class is the
    primitive that sends a single email.
    """

    def __init__(
        self,
        host: Optional[str] = None,
        port: Optional[int] = None,
        username: Optional[str] = None,
        password: Optional[str] = None,
        from_email: Optional[str] = None,
        from_name: Optional[str] = None,
        use_tls: Optional[bool] = None,
    ) -> None:
        self.host = host or settings.SMTP_HOST
        self.port = port or settings.SMTP_PORT
        self.username = username or settings.SMTP_USER
        self.password = password or settings.SMTP_PASSWORD
        self.from_email = from_email or settings.SMTP_FROM_EMAIL
        self.from_name = from_name or settings.SMTP_FROM_NAME
        self.use_tls = settings.SMTP_TLS if use_tls is None else use_tls

    def send(self, *, to: str, subject: str, html_body: str, text_body: str) -> None:
        msg = EmailMessage()
        msg["From"] = f"{self.from_name} <{self.from_email}>"
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        with smtplib.SMTP(self.host, self.port, timeout=30) as smtp:
            smtp.ehlo()
            if self.use_tls:
                smtp.starttls()
                smtp.ehlo()
            if self.username and self.password:
                smtp.login(self.username, self.password)
            smtp.send_message(msg)

        logger.info("Email sent to %s subject=%s", to, subject)

    @staticmethod
    def render_enrollment_confirmation(
        student_name: str, course_code: str, course_title: str
    ) -> tuple[str, str, str]:
        subject = f"Enrollment Confirmation: {course_code}"
        text = (
            f"Hi {student_name},\n\n"
            f"You have been successfully enrolled in {course_code} - {course_title}.\n\n"
            "Welcome aboard,\nCourse Management Team"
        )
        html = (
            f"<p>Hi <strong>{student_name}</strong>,</p>"
            f"<p>You have been successfully enrolled in "
            f"<strong>{course_code}</strong> - {course_title}.</p>"
            "<p>Welcome aboard,<br/>Course Management Team</p>"
        )
        return subject, text, html

    @staticmethod
    def render_grade_notification(
        student_name: str,
        assignment_title: str,
        points: float,
        max_points: float,
    ) -> tuple[str, str, str]:
        percentage = (points / max_points * 100.0) if max_points else 0.0
        subject = f"New grade posted: {assignment_title}"
        text = (
            f"Hi {student_name},\n\n"
            f"Your grade for {assignment_title} has been posted: "
            f"{points}/{max_points} ({percentage:.1f}%).\n\n"
            "Course Management Team"
        )
        html = (
            f"<p>Hi <strong>{student_name}</strong>,</p>"
            f"<p>Your grade for <em>{assignment_title}</em> has been posted: "
            f"<strong>{points}/{max_points}</strong> ({percentage:.1f}%).</p>"
            "<p>Course Management Team</p>"
        )
        return subject, text, html
