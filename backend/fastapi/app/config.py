import os
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()


@lru_cache
def get_settings() -> "Settings":
    return Settings(
        mongodb_uri=os.getenv("MONGO_URI") or os.getenv("MONGODB_URI", "mongodb://localhost:27017"),
        mongodb_database=os.getenv("MONGODB_DATABASE", "zeyoni"),
        jwt_secret=os.getenv("JWT_SECRET", ""),
        private_data_encryption_key=os.getenv("PRIVATE_DATA_ENCRYPTION_KEY", ""),
    )


class Settings:
    def __init__(
        self,
        mongodb_uri: str,
        mongodb_database: str,
        jwt_secret: str,
        private_data_encryption_key: str,
    ) -> None:
        self.mongodb_uri = mongodb_uri
        self.mongodb_database = mongodb_database
        self.jwt_secret = jwt_secret
        self.private_data_encryption_key = private_data_encryption_key
