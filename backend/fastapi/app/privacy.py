import hashlib
import hmac
import json

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.config import get_settings


def private_data_key() -> bytes:
    value = get_settings().private_data_encryption_key
    if not value:
        raise HTTPException(
            status_code=503,
            detail="Private-data encryption is not configured",
        )
    try:
        key = value.encode("ascii")
        Fernet(key)
        return key
    except (ValueError, UnicodeEncodeError):
        raise HTTPException(
            status_code=503,
            detail="Private-data encryption key is invalid",
        ) from None


def private_reference(value: str) -> str:
    return hmac.new(private_data_key(), value.encode("utf-8"), hashlib.sha256).hexdigest()


def private_data_cipher() -> Fernet:
    return Fernet(private_data_key())


def encrypt_private_text(value: str) -> str:
    return private_data_cipher().encrypt(value.encode("utf-8")).decode("ascii")


def decrypt_private_text(value: str) -> str:
    try:
        return private_data_cipher().decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeDecodeError, ValueError):
        raise HTTPException(
            status_code=500,
            detail="Private data could not be decrypted",
        ) from None


def encrypt_private_json(value: dict[str, str]) -> str:
    return encrypt_private_text(json.dumps(value, ensure_ascii=False))


def decrypt_private_json(value: str) -> dict[str, str]:
    try:
        document = json.loads(decrypt_private_text(value))
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=500,
            detail="Private data could not be decoded",
        ) from None
    if not isinstance(document, dict) or not all(
        isinstance(key, str) and isinstance(item, str)
        for key, item in document.items()
    ):
        raise HTTPException(status_code=500, detail="Private data has an invalid shape")
    return document
