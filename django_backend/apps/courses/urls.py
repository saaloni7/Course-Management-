from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.courses.views import CourseViewSet, ModuleViewSet

router = DefaultRouter()
router.register("", CourseViewSet, basename="course")

# Nested modules: /courses/{course_pk}/modules/...
module_list = ModuleViewSet.as_view({"get": "list", "post": "create"})
module_detail = ModuleViewSet.as_view(
    {"get": "retrieve", "put": "update", "patch": "partial_update", "delete": "destroy"}
)

urlpatterns = [
    path(
        "<uuid:course_pk>/modules/",
        module_list,
        name="course-modules-list",
    ),
    path(
        "<uuid:course_pk>/modules/<uuid:pk>/",
        module_detail,
        name="course-modules-detail",
    ),
    path("", include(router.urls)),
]
