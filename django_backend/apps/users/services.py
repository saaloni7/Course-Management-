"""User service — business logic isolated from views."""
from __future__ import annotations

from typing import Optional

from django.contrib.auth import authenticate
from django.db import IntegrityError

from apps.audit.services import AuditLogService
from apps.common.exceptions import (
    DuplicateResourceError,
    ResourceNotFoundError,
    UnauthorizedError,
)
from apps.users.models import User


class UserService:
    @staticmethod
    def register(*, email: str, password: str, first_name: str, last_name: str, role: str) -> User:
        try:
            user = User.objects.create_user(
                email=email,
                password=password,
                first_name=first_name,
                last_name=last_name,
                role=role,
                is_active=True,
            )
        except IntegrityError as exc:
            raise DuplicateResourceError(f"User with email {email} already exists") from exc

        AuditLogService.log(
            actor=user,
            action="CREATE",
            entity_type="User",
            entity_id=str(user.id),
            metadata={"email": user.email, "role": user.role, "self_registered": True},
        )
        return user

    @staticmethod
    def authenticate(email: str, password: str) -> User:
        user = authenticate(username=email, password=password)
        if user is None:
            raise UnauthorizedError("Invalid email or password")
        if not user.is_active:
            raise UnauthorizedError("User account is disabled")
        AuditLogService.log(actor=user, action="LOGIN", entity_type="User", entity_id=str(user.id))
        return user

    @staticmethod
    def get(user_id) -> User:
        try:
            return User.objects.get(pk=user_id)
        except User.DoesNotExist as exc:
            raise ResourceNotFoundError(f"User {user_id} not found") from exc

    @staticmethod
    def list_users(role: Optional[str] = None):
        qs = User.objects.all()
        if role:
            qs = qs.filter(role=role)
        return qs

    @staticmethod
    def delete(user: User, *, actor: User) -> None:
        user_id = str(user.id)
        user.delete()
        AuditLogService.log(
            actor=actor, action="DELETE", entity_type="User", entity_id=user_id
        )
