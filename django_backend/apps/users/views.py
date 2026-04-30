from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.audit.services import AuditLogService
from apps.common.exceptions import UnauthorizedError
from apps.common.permissions import IsAdmin
from apps.users.models import User
from apps.users.serializers import (
    RegisterSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from apps.users.services import UserService


class UserViewSet(viewsets.ModelViewSet):
    """Admin-only CRUD over users. `me/` is open to any authenticated user."""

    queryset = User.objects.all().order_by("-created_at")
    permission_classes = (IsAdmin,)
    filterset_fields = ("role", "is_active")
    search_fields = ("email", "first_name", "last_name")
    ordering_fields = ("created_at", "email", "role")

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in {"update", "partial_update"}:
            return UserUpdateSerializer
        return UserSerializer

    def perform_create(self, serializer):
        user = serializer.save()
        AuditLogService.log(
            actor=self.request.user,
            action="CREATE",
            entity_type="User",
            entity_id=str(user.id),
            metadata={"email": user.email, "role": user.role},
        )

    def perform_update(self, serializer):
        user = serializer.save()
        AuditLogService.log(
            actor=self.request.user,
            action="UPDATE",
            entity_type="User",
            entity_id=str(user.id),
            metadata={"fields": list(serializer.validated_data.keys())},
        )

    def perform_destroy(self, instance):
        UserService.delete(instance, actor=self.request.user)

    @action(
        detail=False, methods=["get"], url_path="me", permission_classes=[permissions.IsAuthenticated]
    )
    def me(self, request):
        return Response(UserSerializer(request.user).data)


class RegisterView(APIView):
    """Public self-service registration (STUDENT/INSTRUCTOR only)."""

    permission_classes = (permissions.AllowAny,)

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = UserService.register(
            email=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
            first_name=serializer.validated_data["first_name"],
            last_name=serializer.validated_data["last_name"],
            role=serializer.validated_data["role"],
        )
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(TokenObtainPairView):
    """JWT login. Returns access + refresh + user profile."""


class RefreshView(TokenRefreshView):
    pass


class LogoutView(APIView):
    """Blacklist a refresh token."""

    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request):
        refresh = request.data.get("refresh")
        if not refresh:
            raise UnauthorizedError("Refresh token is required")
        try:
            token = RefreshToken(refresh)
            token.blacklist()
        except TokenError as exc:
            raise UnauthorizedError("Invalid or expired refresh token") from exc
        AuditLogService.log(
            actor=request.user, action="LOGOUT", entity_type="User", entity_id=str(request.user.id)
        )
        return Response({"message": "Logged out"})


class MeView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        return Response(UserSerializer(request.user).data)
