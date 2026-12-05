from contextlib import asynccontextmanager
import logging
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo.errors import CollectionInvalid, PyMongoError

from app.config import get_settings


logger = logging.getLogger(__name__)

REQUIRED_COLLECTIONS = (
    "appointments",
    "attendance",
    "customers",
    "medical_records",
    "services",
    "staff",
    "users",
)


async def ensure_required_collections(database: AsyncIOMotorDatabase) -> None:
    collection_names = set(await database.list_collection_names())
    for collection_name in REQUIRED_COLLECTIONS:
        if collection_name in collection_names:
            continue
        try:
            await database.create_collection(collection_name)
        except CollectionInvalid:
            collection_names = set(await database.list_collection_names())
            if collection_name not in collection_names:
                raise
        else:
            collection_names.add(collection_name)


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

    try:
        await ensure_required_collections(database)
    except PyMongoError as error:
        client.close()
        raise RuntimeError("MongoDB collection initialization failed during startup") from error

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
