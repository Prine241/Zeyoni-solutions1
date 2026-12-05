from contextlib import asynccontextmanager
import logging
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo.errors import PyMongoError

from app.config import get_settings


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    client = AsyncIOMotorClient(settings.mongodb_uri, serverSelectionTimeoutMS=3000)
    database = client[settings.mongodb_database]
    try:
        await client.admin.command("ping")
    except PyMongoError as error:
        client.close()
        raise RuntimeError("MongoDB connection failed during startup") from error

    logger.info("Connected successfully to MongoDB")
    app.state.mongo_client = client
    app.state.db = database
    try:
        yield
    finally:
        client.close()


async def get_db(request: Request) -> AsyncIOMotorDatabase:
    database = getattr(request.app.state, "db", None)
    if database is None:
        raise HTTPException(status_code=503, detail="Database is not configured")
    return database


async def ping_database(database: AsyncIOMotorDatabase) -> bool:
    try:
        await database.command("ping")
        return True
    except PyMongoError:
        return False
