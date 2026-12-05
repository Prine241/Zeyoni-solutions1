import os
import unittest
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, mock

from pymongo.errors import CollectionInvalid, PyMongoError

from app import database
from app.config import get_settings


class FakeMongoAdmin:
    def __init__(self, error=None):
        self.error = error
        self.command_calls = []

    async def command(self, command):
        self.command_calls.append(command)
        if self.error:
            raise self.error
        return {"ok": 1}


class FakeMongoDatabase:
    def __init__(self, collection_names=()):
        self.collection_names = set(collection_names)
        self.created_collections = []

    async def list_collection_names(self):
        return list(self.collection_names)

    async def create_collection(self, name):
        if name in self.collection_names:
            raise CollectionInvalid(f"Collection {name} already exists")
        self.collection_names.add(name)
        self.created_collections.append(name)


class FakeMongoClient:
    def __init__(self, error=None):
        self.admin = FakeMongoAdmin(error)
        self.database = FakeMongoDatabase(("users",))
        self.closed = False

    def __getitem__(self, name):
        return self.database

    def close(self):
        self.closed = True


class MongoStartupTests(IsolatedAsyncioTestCase):
    async def test_lifespan_pings_database_and_closes_client(self):
        client = FakeMongoClient()
        app = SimpleNamespace(state=SimpleNamespace())
        settings = SimpleNamespace(
            mongodb_uri="mongodb://localhost:27017",
            mongodb_database="zeyoni",
        )

        with (
            mock.patch.object(database, "get_settings", return_value=settings),
            mock.patch.object(database, "AsyncIOMotorClient", return_value=client),
        ):
            async with database.lifespan(app):
                self.assertIs(app.state.mongo_client, client)
                self.assertIs(app.state.db, client.database)
                self.assertEqual(client.admin.command_calls, ["ping"])
                self.assertEqual(
                    client.database.collection_names,
                    set(database.REQUIRED_COLLECTIONS),
                )
                self.assertNotIn("users", client.database.created_collections)
                self.assertFalse(client.closed)

        self.assertTrue(client.closed)

    async def test_lifespan_closes_client_and_fails_if_ping_fails(self):
        client = FakeMongoClient(PyMongoError("database unavailable"))
        app = SimpleNamespace(state=SimpleNamespace())
        settings = SimpleNamespace(
            mongodb_uri="mongodb://localhost:27017",
            mongodb_database="zeyoni",
        )

        with (
            mock.patch.object(database, "get_settings", return_value=settings),
            mock.patch.object(database, "AsyncIOMotorClient", return_value=client),
        ):
            with self.assertRaisesRegex(RuntimeError, "MongoDB connection failed during startup"):
                async with database.lifespan(app):
                    self.fail("Lifespan must not start when the MongoDB ping fails")

        self.assertTrue(client.closed)


class MongoUriSettingsTests(unittest.TestCase):
    def tearDown(self):
        get_settings.cache_clear()

    def test_mongo_uri_is_preferred_over_legacy_variable(self):
        with mock.patch.dict(
            os.environ,
            {
                "MONGO_URI": "mongodb+srv://cluster.example",
                "MONGODB_URI": "mongodb://legacy-host",
            },
            clear=True,
        ):
            get_settings.cache_clear()
            self.assertEqual(
                get_settings().mongodb_uri,
                "mongodb+srv://cluster.example",
            )

    def test_legacy_mongodb_uri_remains_supported(self):
        with mock.patch.dict(
            os.environ,
            {"MONGODB_URI": "mongodb://legacy-host"},
            clear=True,
        ):
            get_settings.cache_clear()
            self.assertEqual(get_settings().mongodb_uri, "mongodb://legacy-host")


if __name__ == "__main__":
    unittest.main()
