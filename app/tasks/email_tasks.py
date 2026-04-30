import logging

from celery import shared_task

from app.services.email_service import EmailService

logger = logging.getLogger(__name__)


@shared_task(
    bind=True,
    name="app.tasks.email_tasks.send_enrollment_confirmation",
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_backoff_max=600,
    retry_jitter=True,
    max_retries=3,
)
def send_enrollment_confirmation(
    self,
    enrollment_id: str,
    student_email: str,
    student_name: str,
    course_code: str,
    course_title: str,
) -> dict:
    subject, text, html = EmailService.render_enrollment_confirmation(
        student_name, course_code, course_title
    )
    EmailService().send(
        to=student_email, subject=subject, html_body=html, text_body=text
    )
    logger.info("Enrollment confirmation sent for %s", enrollment_id)
    return {"enrollment_id": enrollment_id, "status": "sent"}


@shared_task(
    bind=True,
    name="app.tasks.email_tasks.send_grade_notification",
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_backoff_max=600,
    retry_jitter=True,
    max_retries=3,
)
def send_grade_notification(
    self,
    grade_id: str,
    student_email: str,
    student_name: str,
    assignment_title: str,
    points: float,
    max_points: float,
) -> dict:
    subject, text, html = EmailService.render_grade_notification(
        student_name, assignment_title, points, max_points
    )
    EmailService().send(
        to=student_email, subject=subject, html_body=html, text_body=text
    )
    logger.info("Grade notification sent for %s", grade_id)
    return {"grade_id": grade_id, "status": "sent"}
