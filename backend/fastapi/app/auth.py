from typing import Any

import jwt
from bson import ObjectId
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.database import get_db

bearer_scheme = HTTPBearer(auto_error=False)


async def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    database: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Bearer token required")
    secret = get_settings().jwt_secret
    if not secret:
        raise HTTPException(status_code=503, detail="JWT_SECRET is not configured")
    try:
        claims = jwt.decode(
            credentials.credentials,
            secret,
            algorithms=["HS256"],
            issuer="zeyoni",
            options={
                "require": ["sub", "business_id", "role", "iss"],
                "verify_aud": False,
            },
        )
        business_id = claims["business_id"]
        staff_id = claims.get("staff_id")
        if (
            claims.get("token_use") != "access"
            or not isinstance(claims["sub"], str)
            or not ObjectId.is_valid(claims["sub"])
            or not isinstance(business_id, str)
            or not ObjectId.is_valid(business_id)
            or (
                claims.get("role") == "clinician"
                and (not isinstance(staff_id, str) or not ObjectId.is_valid(staff_id))
            )
        ):
            raise ValueError("Invalid business_id")
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid or expired bearer token") from None
    return {
        "sub": claims["sub"],
        "business_id": ObjectId(claims["business_id"]),
        "role": claims["role"],
        "staff_id": claims.get("staff_id"),
        "db": database,
    }
