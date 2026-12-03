from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from app.api import router
from app.database import lifespan

app = FastAPI(
    title="Zeyoni Domain API",
    version="1.0.0",
    description="MongoDB-backed business, booking, and reporting API.",
    lifespan=lifespan,
)
app.include_router(router)


@app.exception_handler(PyMongoError)
async def mongo_error_handler(request: Request, exc: PyMongoError):
    return JSONResponse(
        status_code=503,
        content={"detail": "Database is temporarily unavailable"},
    )
