import logging
import time
import uuid

logger = logging.getLogger("apps.access")


class RequestIdMiddleware:
    """Adds an X-Request-ID + X-Response-Time header and logs each request."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.request_id = request_id

        start = time.perf_counter()
        response = self.get_response(request)
        elapsed_ms = (time.perf_counter() - start) * 1000.0

        response["X-Request-ID"] = request_id
        response["X-Response-Time-ms"] = f"{elapsed_ms:.2f}"
        logger.info(
            "id=%s method=%s path=%s status=%d elapsed_ms=%.2f",
            request_id,
            request.method,
            request.path,
            response.status_code,
            elapsed_ms,
        )
        return response
