import re
from calendar import monthrange
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.auth import current_user
from app.database import get_db
from app.schemas import (
    AttendanceCreate,
    AppointmentCreate,
    AppointmentPatch,
    BusinessPatch,
    CustomerCreate,
    MedicalRecordCreate,
    PublicBooking,
    ServiceCreate,
    ServicePatch,
    StaffCreate,
    StaffPatch,
    SubscriptionPaymentCreate,
)
from app.privacy import (
    decrypt_private_json,
    decrypt_private_text,
    encrypt_private_json,
    encrypt_private_text,
    private_reference,
)

router = APIRouter(prefix="/api")
APPOINTMENT_STATUSES = {"pending", "confirmed", "in_progress", "completed", "cancelled"}
ACTIVE_APPOINTMENT_STATUSES = {"pending", "confirmed", "in_progress"}
DEFAULT_TIMEZONE = "Asia/Kolkata"
DEFAULT_CURRENCY = "INR"
SUBSCRIPTION_GRACE_DAYS = 7
DEFAULT_OPENING_HOURS: dict[str, list[dict[str, str]]] = {
    day: ([{"open": "09:00", "close": "18:00"}] if day in {
        "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"
    } else [])
    for day in (
        "monday", "tuesday", "wednesday", "thursday",
        "friday", "saturday", "sunday",
    )
}


def object_id(value: str, label: str = "id") -> ObjectId:
    if not ObjectId.is_valid(value):
        raise HTTPException(status_code=422, detail=f"Invalid {label}")
    return ObjectId(value)


def business_id(user: dict[str, Any]) -> ObjectId:
    return user["business_id"]


def business_timezone(business: dict[str, Any]) -> ZoneInfo:
    value = business.get("timezone") or DEFAULT_TIMEZONE
    try:
        return ZoneInfo(value)
    except (ZoneInfoNotFoundError, TypeError):
        raise HTTPException(status_code=422, detail="Business has an invalid timezone") from None


def serialize_id(document: dict[str, Any]) -> str:
    return str(document.get("_id", ""))


def business_json(document: dict[str, Any]) -> dict[str, Any]:
    opening_hours = document.get("openingHours")
    return {
        "id": serialize_id(document),
        "name": document.get("name", ""),
        "slug": document.get("slug", ""),
        "industry": document.get("industry", ""),
        "timezone": document.get("timezone") or DEFAULT_TIMEZONE,
        "currency": document.get("currency") or DEFAULT_CURRENCY,
        "openingHours": opening_hours if opening_hours is not None else DEFAULT_OPENING_HOURS,
    }


def service_json(document: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": serialize_id(document),
        "name": document.get("name", ""),
        "category": document.get("category", ""),
        "durationMin": int(document.get("durationMin", document.get("durationMinutes", 0))),
        "pricePaise": int(document.get("pricePaise", 0)),
        "active": bool(document.get("active", True)),
    }


def staff_json(document: dict[str, Any]) -> dict[str, Any]:
    date_of_birth = document.get("dateOfBirthEncrypted")
    if date_of_birth:
        date_of_birth = decrypt_private_text(date_of_birth)
    else:
        date_of_birth = document.get("dateOfBirth")
    return {
        "id": serialize_id(document),
        "name": document.get("name", ""),
        "role": document.get("role", ""),
        "email": document.get("email"),
        "qualification": document.get("qualification", ""),
        "employeeId": document.get("employeeId", ""),
        "dateOfBirth": date_of_birth,
        "monthlySalaryPaise": int(document.get("monthlySalaryPaise", 0)),
        "active": bool(document.get("active", True)),
    }


def require_owner(user: dict[str, Any]) -> None:
    if user.get("role") != "owner":
        raise HTTPException(status_code=403, detail="Business owner access required")


async def require_clinical_access(user: dict[str, Any]) -> dict[str, Any] | None:
    role = user.get("role")
    if role == "owner":
        return None
    if role != "clinician" or not user.get("staff_id"):
        raise HTTPException(status_code=403, detail="Clinical record access required")
    staff = await user["db"].staff.find_one({
        "_id": object_id(user["staff_id"], "staffId"),
        "businessId": business_id(user),
        "active": {"$ne": False},
    })
    if staff is None:
        raise HTTPException(status_code=403, detail="Clinical staff profile is inactive")
    return staff


async def require_clinic_business(db: AsyncIOMotorDatabase, bid: ObjectId) -> dict[str, Any]:
    business = await require_business(db, bid)
    if business.get("industry") != "clinic":
        raise HTTPException(status_code=409, detail="Medical records are available for clinic businesses")
    return business


def subscription_status(
    business: dict[str, Any], now: datetime | None = None
) -> str:
    paid_through = business.get("subscriptionPaidThrough")
    if not isinstance(paid_through, datetime):
        return "inactive"
    if paid_through.tzinfo is None:
        paid_through = paid_through.replace(tzinfo=timezone.utc)
    else:
        paid_through = paid_through.astimezone(timezone.utc)
    current_time = now or datetime.now(timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    if current_time <= paid_through:
        return "active"
    if current_time <= paid_through + timedelta(days=SUBSCRIPTION_GRACE_DAYS):
        return "grace_period"
    return "expired"


def require_active_subscription(business: dict[str, Any]) -> None:
    if subscription_status(business) not in {"active", "grace_period"}:
        raise HTTPException(
            status_code=409,
            detail="New bookings are paused. Record the monthly subscription payment to reactivate booking.",
        )


def add_calendar_month(value: datetime) -> datetime:
    year = value.year + (value.month == 12)
    month = 1 if value.month == 12 else value.month + 1
    last_day = (
        datetime(year, month + 1, 1, tzinfo=value.tzinfo) - timedelta(days=1)
        if month < 12
        else datetime(year + 1, 1, 1, tzinfo=value.tzinfo) - timedelta(days=1)
    ).day
    return value.replace(year=year, month=month, day=min(value.day, last_day))


def report_month(value: str | None, zone: ZoneInfo) -> tuple[date, date]:
    if value is None:
        today = datetime.now(zone).date()
        first = date(today.year, today.month, 1)
    else:
        try:
            year, month = (int(part) for part in value.split("-"))
            first = date(year, month, 1)
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail="Month must use YYYY-MM format") from None
    next_month = date(first.year + (first.month == 12), 1 if first.month == 12 else first.month + 1, 1)
    return first, next_month


def scheduled_workdays(business: dict[str, Any], first: date, next_month: date) -> list[date]:
    days: list[date] = []
    current = first
    zone = business_timezone(business)
    while current < next_month:
        if opening_intervals(business, current, zone):
            days.append(current)
        current += timedelta(days=1)
    return days


def appointment_json(document: dict[str, Any]) -> dict[str, Any]:
    start_at = document.get("startAt")
    if isinstance(start_at, datetime) and start_at.tzinfo is None:
        start_at = start_at.replace(tzinfo=timezone.utc)
    paid_at = appointment_paid_at(document)
    return {
        "id": serialize_id(document),
        "customerName": document.get("customerName", ""),
        "customerId": str(document["customerId"]) if document.get("customerId") else None,
        "serviceId": str(document.get("serviceId", "")),
        "serviceName": document.get("serviceName", ""),
        "staffId": str(document["staffId"]) if document.get("staffId") else None,
        "staffName": document.get("staffName", ""),
        "startAt": start_at.isoformat() if isinstance(start_at, datetime) else None,
        "status": document.get("status", "pending"),
        "pricePaise": int(document.get("pricePaise", 0)),
        "paymentStatus": appointment_payment_status(document),
        "paidAmountPaise": appointment_paid_amount(document),
        "paymentMethod": document.get("paymentMethod"),
        "paidAt": paid_at.isoformat() if paid_at else None,
    }


def appointment_payment_status(document: dict[str, Any]) -> str:
    if "paymentStatus" in document:
        return document["paymentStatus"]
    return "paid" if document.get("status") == "completed" else "unpaid"


def appointment_paid_amount(document: dict[str, Any]) -> int:
    if appointment_payment_status(document) == "unpaid":
        return 0
    return int(document.get("paidAmountPaise", document.get("pricePaise", 0)))


def appointment_paid_at(document: dict[str, Any]) -> datetime | None:
    paid_at = document.get("paidAt")
    if paid_at is None and "paymentStatus" not in document and document.get("status") == "completed":
        paid_at = document.get("startAt")
    if isinstance(paid_at, datetime) and paid_at.tzinfo is None:
        return paid_at.replace(tzinfo=timezone.utc)
    return paid_at


def validate_payment_update(appointment: dict[str, Any], changes: dict[str, Any]) -> None:
    payment_fields = {"paymentStatus", "paidAmountPaise", "paymentMethod"}
    if not payment_fields.intersection(changes):
        return

    current_status = appointment_payment_status(appointment)
    next_status = changes.get("paymentStatus", current_status)
    next_amount = int(changes.get("paidAmountPaise", appointment_paid_amount(appointment)))
    next_method = changes.get("paymentMethod", appointment.get("paymentMethod"))

    if next_status == "paid":
        if current_status != "paid" and "paidAmountPaise" not in changes:
            raise HTTPException(status_code=422, detail="Enter the amount received")
        if next_method not in {"cash", "upi"}:
            raise HTTPException(status_code=422, detail="Choose cash or UPI for the payment")
    elif next_amount != 0 or next_method is not None:
        raise HTTPException(status_code=422, detail="Unpaid appointments cannot have a payment amount or method")


async def require_business(db: AsyncIOMotorDatabase, bid: ObjectId) -> dict[str, Any]:
    business = await db.businesses.find_one({"_id": bid})
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found")
    return business


async def scoped_service(
    db: AsyncIOMotorDatabase, bid: ObjectId, service_id: str
) -> dict[str, Any]:
    service = await db.services.find_one(
        {"_id": object_id(service_id, "serviceId"), "businessId": bid}
    )
    if service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return service


async def scoped_staff(
    db: AsyncIOMotorDatabase, bid: ObjectId, staff_id: str
) -> dict[str, Any]:
    staff = await db.staff.find_one(
        {"_id": object_id(staff_id, "staffId"), "businessId": bid}
    )
    if staff is None:
        raise HTTPException(status_code=404, detail="Staff member not found")
    if not staff.get("active", True):
        raise HTTPException(status_code=409, detail="Staff member is inactive")
    return staff


def duration_minutes(service: dict[str, Any]) -> int:
    return int(service.get("durationMin", service.get("durationMinutes", 0)))


def local_datetime(value: datetime, zone: ZoneInfo) -> datetime:
    if value.tzinfo is None:
        value = value.replace(tzinfo=zone)
    return value.astimezone(timezone.utc)


def day_bounds(day: date, zone: ZoneInfo) -> tuple[datetime, datetime]:
    start = datetime.combine(day, time.min, tzinfo=zone).astimezone(timezone.utc)
    return start, (datetime.combine(day + timedelta(days=1), time.min, tzinfo=zone)).astimezone(
        timezone.utc
    )


def report_periods(report_range: Literal["weekly", "monthly"], today: date) -> list[date]:
    if report_range == "weekly":
        return [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    current_month = today.year * 12 + today.month - 1
    month_numbers = [current_month - offset for offset in range(11, -1, -1)]
    return [date(month // 12, month % 12 + 1, 1) for month in month_numbers]


def opening_intervals(business: dict[str, Any], day: date, zone: ZoneInfo) -> list[tuple[datetime, datetime]]:
    hours = business.get("openingHours")
    if hours is None:
        hours = DEFAULT_OPENING_HOURS
    ranges = hours.get(day.strftime("%A").lower(), [])
    intervals: list[tuple[datetime, datetime]] = []
    for item in ranges:
        try:
            opens = time.fromisoformat(item["open"])
            closes = time.fromisoformat(item["close"])
            start_local = datetime.combine(day, opens, tzinfo=zone)
            end_local = datetime.combine(day, closes, tzinfo=zone)
            if end_local <= start_local:
                raise HTTPException(status_code=422, detail="Business openingHours are invalid")
            intervals.append((start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)))
        except (KeyError, TypeError, ValueError):
            raise HTTPException(status_code=422, detail="Business openingHours are invalid") from None
    return intervals


def within_opening_hours(
    business: dict[str, Any], start: datetime, end: datetime, zone: ZoneInfo
) -> bool:
    local_day = start.astimezone(zone).date()
    return any(open_at <= start and end <= close_at for open_at, close_at in opening_intervals(business, local_day, zone))


async def appointments_for_day(
    db: AsyncIOMotorDatabase, bid: ObjectId, day: date, zone: ZoneInfo
) -> list[dict[str, Any]]:
    start, end = day_bounds(day, zone)
    return await db.appointments.find(
        {"businessId": bid, "startAt": {"$lt": end}, "endAt": {"$gt": start}, "status": {"$ne": "cancelled"}}
    ).to_list(length=None)


def overlaps(
    appointments: list[dict[str, Any]], start: datetime, end: datetime, staff_id: ObjectId | None
) -> bool:
    for appointment in appointments:
        if appointment.get("staffId") != staff_id:
            continue
        existing_start = appointment.get("startAt")
        existing_end = appointment.get("endAt")
        if existing_start and existing_end:
            if existing_start.tzinfo is None:
                existing_start = existing_start.replace(tzinfo=timezone.utc)
            if existing_end.tzinfo is None:
                existing_end = existing_end.replace(tzinfo=timezone.utc)
            if start < existing_end and end > existing_start:
                return True
    return False


async def available_slots(
    db: AsyncIOMotorDatabase,
    bid: ObjectId,
    business: dict[str, Any],
    day: date,
    service: dict[str, Any],
    requested_staff_id: str | None,
) -> list[dict[str, Any]]:
    require_active_subscription(business)
    zone = business_timezone(business)
    duration = duration_minutes(service)
    if duration <= 0:
        raise HTTPException(status_code=422, detail="Service duration must be positive")
    if requested_staff_id:
        staff_members = [await scoped_staff(db, bid, requested_staff_id)]
    else:
        staff_members = await db.staff.find(
            {"businessId": bid, "active": {"$ne": False}}
        ).sort("_id", 1).to_list(length=None)
    staff_ids: list[ObjectId | None] = [member["_id"] for member in staff_members] or [None]
    existing = await appointments_for_day(db, bid, day, zone)
    slots: list[dict[str, Any]] = []
    now = datetime.now(timezone.utc)
    for opens, closes in opening_intervals(business, day, zone):
        candidate = opens
        while candidate + timedelta(minutes=duration) <= closes:
            ends = candidate + timedelta(minutes=duration)
            if candidate > now:
                for staff_id in staff_ids:
                    if not overlaps(existing, candidate, ends, staff_id):
                        slots.append({
                            "startAt": candidate.isoformat(),
                            "staffId": str(staff_id) if staff_id else None,
                        })
            candidate += timedelta(minutes=15)
    slots.sort(key=lambda slot: (slot["startAt"], slot["staffId"] or ""))
    return slots


async def create_appointment(
    db: AsyncIOMotorDatabase,
    bid: ObjectId,
    business: dict[str, Any],
    service: dict[str, Any],
    start_at: datetime,
    staff_id: str | None,
    customer_name: str,
    customer_id: ObjectId | None,
    status: str,
) -> dict[str, Any]:
    zone = business_timezone(business)
    if duration_minutes(service) <= 0:
        raise HTTPException(status_code=422, detail="Service duration must be positive")
    start = local_datetime(start_at, zone)
    end = start + timedelta(minutes=duration_minutes(service))
    if start <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Appointments must start in the future")
    if not within_opening_hours(business, start, end, zone):
        raise HTTPException(status_code=409, detail="Appointment is outside business opening hours")

    if staff_id:
        staff = await scoped_staff(db, bid, staff_id)
        selected_staff_id = staff["_id"]
    else:
        staff_members = await db.staff.find(
            {"businessId": bid, "active": {"$ne": False}}
        ).sort("_id", 1).to_list(length=None)
        selected_staff_id = None
        staff = None
        for candidate in staff_members:
            existing = await appointments_for_day(db, bid, start.astimezone(zone).date(), zone)
            if not overlaps(existing, start, end, candidate["_id"]):
                staff = candidate
                selected_staff_id = candidate["_id"]
                break
        if staff_members and staff is None:
            raise HTTPException(status_code=409, detail="No staff member is available at this time")
        if not staff_members:
            existing = await appointments_for_day(db, bid, start.astimezone(zone).date(), zone)
            if overlaps(existing, start, end, None):
                raise HTTPException(status_code=409, detail="Appointment time is unavailable")

    existing = await appointments_for_day(db, bid, start.astimezone(zone).date(), zone)
    if overlaps(existing, start, end, selected_staff_id):
        raise HTTPException(status_code=409, detail="Appointment overlaps an existing appointment")

    appointment = {
        "businessId": bid,
        "customerId": customer_id,
        "customerName": customer_name,
        "serviceId": service["_id"],
        "serviceName": service.get("name", ""),
        "staffId": selected_staff_id,
        "staffName": staff.get("name", "") if staff else "",
        "startAt": start,
        "endAt": end,
        "status": status,
        "pricePaise": int(service.get("pricePaise", 0)),
        "paymentStatus": "unpaid",
        "paidAmountPaise": 0,
        "paidAt": None,
        "createdAt": datetime.now(timezone.utc),
        "updatedAt": datetime.now(timezone.utc),
    }
    result = await db.appointments.insert_one(appointment)
    appointment["_id"] = result.inserted_id
    return appointment


async def customer_json(db: AsyncIOMotorDatabase, bid: ObjectId, customer: dict[str, Any]) -> dict[str, Any]:
    appointments = await db.appointments.find(
        {"businessId": bid, "customerId": customer["_id"]}
    ).to_list(length=None)
    visits = [item for item in appointments if item.get("status") == "completed"]
    last_visit = max(
        (item.get("startAt") for item in visits if item.get("startAt")),
        default=None,
    )
    if isinstance(last_visit, datetime) and last_visit.tzinfo is None:
        last_visit = last_visit.replace(tzinfo=timezone.utc)
    return {
        "id": serialize_id(customer),
        "name": customer.get("name", ""),
        "email": customer.get("email"),
        "phone": customer.get("phone"),
        "visits": len(visits),
        "spentPaise": sum(appointment_paid_amount(item) for item in appointments),
        "lastVisitAt": last_visit.isoformat() if last_visit else None,
    }


async def upsert_customer(
    db: AsyncIOMotorDatabase, bid: ObjectId, customer_data: dict[str, Any]
) -> dict[str, Any]:
    selectors = []
    if customer_data.get("phone"):
        selectors.append({"phone": customer_data["phone"]})
    if customer_data.get("email"):
        selectors.append({"email": customer_data["email"]})
    if not selectors:
        document = {
            **customer_data,
            "businessId": bid,
            "createdAt": datetime.now(timezone.utc),
            "visits": 0,
            "spentPaise": 0,
        }
        result = await db.customers.insert_one(document)
        document["_id"] = result.inserted_id
        return document

    customer = await db.customers.find_one_and_update(
        {"businessId": bid, "$or": selectors},
        {
            "$set": customer_data,
            "$setOnInsert": {
                "createdAt": datetime.now(timezone.utc),
                "visits": 0,
                "spentPaise": 0,
            },
            "$currentDate": {"updatedAt": True},
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return customer


@router.get("/health")
async def health(db: AsyncIOMotorDatabase = Depends(get_db)):
    from app.database import ping_database

    if await ping_database(db):
        return {"status": "ok", "database": "ready"}
    raise HTTPException(status_code=503, detail={"status": "unavailable", "database": "not_ready"})


@router.get("/business/me")
async def get_business(user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    return business_json(await require_business(user["db"], business_id(user)))


@router.get("/business/subscription")
async def get_business_subscription(user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    business = await require_business(user["db"], business_id(user))
    return {
        "status": subscription_status(business),
        "paidThrough": business.get("subscriptionPaidThrough"),
        "gracePeriodDays": SUBSCRIPTION_GRACE_DAYS,
        "payments": business.get("subscriptionPayments", []),
    }


@router.post("/business/subscription/payments", status_code=201)
async def record_subscription_payment(
    payload: SubscriptionPaymentCreate,
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    reference = payload.paymentReference.strip()
    if not reference:
        raise HTTPException(status_code=422, detail="Enter the payment reference")
    now = datetime.now(timezone.utc)
    paid_through = business.get("subscriptionPaidThrough")
    if not isinstance(paid_through, datetime):
        paid_through = now
    elif paid_through.tzinfo is None:
        paid_through = paid_through.replace(tzinfo=timezone.utc)
    else:
        paid_through = paid_through.astimezone(timezone.utc)
    if paid_through < now:
        paid_through = now
    paid_through = add_calendar_month(paid_through)
    payment = {
        "paymentReference": reference,
        "paidAt": now,
        "paidThrough": paid_through,
    }
    await db.businesses.update_one(
        {"_id": bid},
        {
            "$set": {"subscriptionPaidThrough": paid_through},
            "$push": {"subscriptionPayments": payment},
        },
    )
    return {
        "status": "active",
        "paidThrough": paid_through,
        "payment": payment,
        "gracePeriodDays": SUBSCRIPTION_GRACE_DAYS,
    }


@router.patch("/business/me")
async def patch_business(
    payload: BusinessPatch, user: dict[str, Any] = Depends(current_user)
):
    require_owner(user)
    db = user["db"]
    bid = business_id(user)
    current = await require_business(db, bid)
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "timezone" in changes:
        try:
            ZoneInfo(changes["timezone"])
        except (ZoneInfoNotFoundError, TypeError):
            raise HTTPException(status_code=422, detail="Invalid timezone") from None
    if "currency" in changes:
        changes["currency"] = changes["currency"].upper()
    if "slug" in changes:
        changes["slug"] = changes["slug"].strip().lower()
        if not changes["slug"] or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", changes["slug"]):
            raise HTTPException(status_code=422, detail="Slug must contain lowercase letters, numbers, and hyphens")
        if await db.businesses.find_one({"slug": changes["slug"], "_id": {"$ne": bid}}):
            raise HTTPException(status_code=409, detail="Business slug is already in use")
    if changes:
        await db.businesses.update_one({"_id": bid}, {"$set": changes})
        current.update(changes)
    return business_json(current)


@router.get("/services")
async def list_services(user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    items = await user["db"].services.find({"businessId": business_id(user)}).sort("name", 1).to_list(length=None)
    return {"items": [service_json(item) for item in items]}


@router.post("/services", status_code=201)
async def create_service(payload: ServiceCreate, user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    await require_business(db, bid)
    document = payload.model_dump()
    document.update({"businessId": bid, "createdAt": datetime.now(timezone.utc)})
    result = await db.services.insert_one(document)
    document["_id"] = result.inserted_id
    return service_json(document)


@router.patch("/services/{service_id}")
async def patch_service(
    service_id: str, payload: ServicePatch, user: dict[str, Any] = Depends(current_user)
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    service = await scoped_service(db, bid, service_id)
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if changes:
        await db.services.update_one({"_id": service["_id"], "businessId": bid}, {"$set": changes})
        service.update(changes)
    return service_json(service)


@router.get("/staff")
async def list_staff(user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    items = await user["db"].staff.find({"businessId": business_id(user)}).sort("name", 1).to_list(length=None)
    return {"items": [staff_json(item) for item in items]}


@router.post("/staff", status_code=201)
async def create_staff(payload: StaffCreate, user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    await require_business(db, bid)
    document = payload.model_dump()
    date_of_birth = document.pop("dateOfBirth")
    if date_of_birth is not None:
        document["dateOfBirthEncrypted"] = encrypt_private_text(date_of_birth.isoformat())
    document.update({"businessId": bid, "createdAt": datetime.now(timezone.utc)})
    result = await db.staff.insert_one(document)
    document["_id"] = result.inserted_id
    return staff_json(document)


@router.patch("/staff/{staff_id}")
async def patch_staff(
    staff_id: str,
    payload: StaffPatch,
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    staff = await db.staff.find_one(
        {"_id": object_id(staff_id, "staffId"), "businessId": bid}
    )
    if staff is None:
        raise HTTPException(status_code=404, detail="Staff member not found")
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "dateOfBirth" in changes:
        date_of_birth = changes.pop("dateOfBirth")
        changes["dateOfBirthEncrypted"] = encrypt_private_text(date_of_birth.isoformat())
    if changes:
        await db.staff.update_one(
            {"_id": staff["_id"], "businessId": bid}, {"$set": changes}
        )
        staff.update(changes)
    return staff_json(staff)


@router.get("/attendance")
async def list_attendance(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    staff_id: str | None = Query(default=None, alias="staffId"),
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    zone = business_timezone(business)
    first, next_month = report_month(month, zone)
    query: dict[str, Any] = {
        "businessId": bid,
        "date": {"$gte": first.isoformat(), "$lt": next_month.isoformat()},
    }
    if staff_id:
        staff_object_id = object_id(staff_id, "staffId")
        if not await db.staff.find_one({"_id": staff_object_id, "businessId": bid}):
            raise HTTPException(status_code=404, detail="Staff member not found")
        query["staffId"] = staff_object_id
    records = await db.attendance.find(query).sort("date", 1).to_list(length=None)
    return {
        "items": [
            {
                "id": serialize_id(record),
                "staffId": str(record["staffId"]),
                "date": record["date"],
                "status": record["status"],
            }
            for record in records
        ]
    }


@router.post("/attendance", status_code=201)
async def record_attendance(
    payload: AttendanceCreate,
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    staff_object_id = object_id(payload.staffId, "staffId")
    if not await db.staff.find_one({"_id": staff_object_id, "businessId": bid}):
        raise HTTPException(status_code=404, detail="Staff member not found")
    zone = business_timezone(business)
    if payload.date > datetime.now(zone).date():
        raise HTTPException(status_code=422, detail="Future attendance cannot be recorded")
    if not opening_intervals(business, payload.date, zone):
        raise HTTPException(status_code=422, detail="Attendance can only be recorded on a scheduled workday")
    date_value = payload.date.isoformat()
    now = datetime.now(timezone.utc)
    await db.attendance.update_one(
        {"businessId": bid, "staffId": staff_object_id, "date": date_value},
        {
            "$set": {
                "status": payload.status,
                "updatedAt": now,
                "updatedBy": object_id(user["sub"], "userId"),
            },
            "$setOnInsert": {
                "businessId": bid,
                "staffId": staff_object_id,
                "date": date_value,
                "createdAt": now,
            },
        },
        upsert=True,
    )
    record = await db.attendance.find_one({
        "businessId": bid,
        "staffId": staff_object_id,
        "date": date_value,
    })
    return {
        "id": serialize_id(record),
        "staffId": str(staff_object_id),
        "date": date_value,
        "status": record["status"],
    }


@router.get("/payroll")
async def payroll_summary(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    zone = business_timezone(business)
    first, next_month = report_month(month, zone)
    month_days = scheduled_workdays(business, first, next_month)
    today = datetime.now(zone).date()
    period_end = min(today, next_month - timedelta(days=1))
    elapsed_days = [day for day in month_days if day <= period_end]
    attendance_items = await db.attendance.find({
        "businessId": bid,
        "date": {"$gte": first.isoformat(), "$lt": next_month.isoformat()},
    }).to_list(length=None)
    attendance_by_staff = {
        str(staff_id): {
            item["date"]: item["status"]
            for item in attendance_items
            if item["staffId"] == staff_id
        }
        for staff_id in {item["staffId"] for item in attendance_items}
    }
    staff_members = await db.staff.find({"businessId": bid}).sort("name", 1).to_list(length=None)
    payroll_items = []
    for member in staff_members:
        recorded = attendance_by_staff.get(str(member["_id"]), {})
        missing_days = [day.isoformat() for day in elapsed_days if day.isoformat() not in recorded]
        unpaid_units = sum(
            Decimal("1") if recorded.get(day.isoformat()) in {"absent", "unpaid_leave"}
            else Decimal("0.5") if recorded.get(day.isoformat()) == "half_day"
            else Decimal("0")
            for day in elapsed_days
        )
        salary = int(member.get("monthlySalaryPaise", 0))
        total_workdays = len(month_days)
        gross = (
            int((Decimal(salary) * Decimal(len(elapsed_days)) / Decimal(total_workdays)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            if total_workdays
            else 0
        )
        deduction = (
            int((Decimal(salary) * unpaid_units / Decimal(total_workdays)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            if total_workdays
            else 0
        )
        payroll_items.append({
            "staffId": serialize_id(member),
            "name": member.get("name", ""),
            "monthlySalaryPaise": salary,
            "scheduledWorkdays": total_workdays,
            "elapsedWorkdays": len(elapsed_days),
            "missingAttendanceDays": missing_days,
            "grossEarnedPaise": gross,
            "deductionPaise": deduction,
            "netPayPaise": max(0, gross - deduction) if not missing_days else None,
        })
    return {
        "month": first.strftime("%Y-%m"),
        "periodEnd": period_end.isoformat(),
        "items": payroll_items,
    }


@router.get("/customers")
async def list_customers(
    search: str | None = Query(default=None, max_length=100),
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    customer_query: dict[str, Any] = {"businessId": bid}
    if search and search.strip():
        pattern = re.escape(search.strip())
        customer_query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"email": {"$regex": pattern, "$options": "i"}},
            {"phone": {"$regex": pattern, "$options": "i"}},
        ]
    items = await db.customers.find(customer_query).sort("name", 1).to_list(length=None)
    return {"items": [await customer_json(db, bid, item) for item in items]}


@router.post("/customers", status_code=201)
async def create_customer(payload: CustomerCreate, user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    await require_business(db, bid)
    document = payload.model_dump(exclude_none=True)
    document.update({"businessId": bid, "createdAt": datetime.now(timezone.utc)})
    result = await db.customers.insert_one(document)
    document["_id"] = result.inserted_id
    return await customer_json(db, bid, document)


@router.get("/customers/{customer_id}")
async def get_customer(customer_id: str, user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    customer = await db.customers.find_one(
        {"_id": object_id(customer_id, "customerId"), "businessId": bid}
    )
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return await customer_json(db, bid, customer)


@router.get("/medical-records/patients")
async def list_medical_record_patients(user: dict[str, Any] = Depends(current_user)):
    await require_clinical_access(user)
    db, bid = user["db"], business_id(user)
    business = await require_clinic_business(db, bid)
    customers = await db.customers.find(
        {"businessId": bid},
        {"name": 1},
    ).sort("name", 1).to_list(length=None)
    return {
        "timezone": str(business_timezone(business)),
        "items": [
            {"id": serialize_id(customer), "name": customer.get("name", "")}
            for customer in customers
        ]
    }


async def medical_record_json(
    db: AsyncIOMotorDatabase, record: dict[str, Any]
) -> dict[str, Any]:
    private_data = decrypt_private_json(record["encryptedData"])
    customer_id = object_id(private_data["customerId"], "customerId")
    customer = await db.customers.find_one({
        "_id": customer_id,
        "businessId": record["businessId"],
    })
    visit_at = record["visitAt"]
    if visit_at.tzinfo is None:
        visit_at = visit_at.replace(tzinfo=timezone.utc)
    return {
        "id": serialize_id(record),
        "customerId": str(customer_id),
        "patientName": customer.get("name", "") if customer else "Unknown patient",
        "visitAt": visit_at.isoformat(),
        "clinicianStaffId": str(record["clinicianStaffId"]) if record.get("clinicianStaffId") else None,
        "diagnosis": private_data["diagnosis"],
        "infectionStatus": private_data["infectionStatus"],
        "symptoms": private_data["symptoms"],
        "treatment": private_data["treatment"],
        "notes": private_data["notes"],
        "allergies": private_data["allergies"],
    }


@router.get("/medical-records")
async def list_medical_records(
    customer_id: str | None = Query(default=None, alias="customerId"),
    user: dict[str, Any] = Depends(current_user),
):
    await require_clinical_access(user)
    db, bid = user["db"], business_id(user)
    await require_clinic_business(db, bid)
    query: dict[str, Any] = {"businessId": bid}
    if customer_id:
        customer = await db.customers.find_one({
            "_id": object_id(customer_id, "customerId"),
            "businessId": bid,
        })
        if customer is None:
            raise HTTPException(status_code=404, detail="Patient not found")
        query["patientRefHash"] = private_reference(f"{bid}:{customer_id}")
    records = await db.medical_records.find(query).sort("visitAt", -1).to_list(length=None)
    return {"items": [await medical_record_json(db, record) for record in records]}


@router.post("/medical-records", status_code=201)
async def create_medical_record(
    payload: MedicalRecordCreate,
    user: dict[str, Any] = Depends(current_user),
):
    clinical_staff = await require_clinical_access(user)
    db, bid = user["db"], business_id(user)
    business = await require_clinic_business(db, bid)
    customer_id = object_id(payload.customerId, "customerId")
    customer = await db.customers.find_one({"_id": customer_id, "businessId": bid})
    if customer is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    zone = business_timezone(business)
    visit_at = local_datetime(payload.visitAt, zone)
    if visit_at > datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Medical record date cannot be in the future")
    clinician_staff_id = clinical_staff["_id"] if clinical_staff else (
        object_id(payload.clinicianStaffId, "staffId") if payload.clinicianStaffId else None
    )
    if clinician_staff_id and clinical_staff is None:
        staff = await db.staff.find_one({
            "_id": clinician_staff_id,
            "businessId": bid,
            "active": {"$ne": False},
        })
        if staff is None:
            raise HTTPException(status_code=404, detail="Clinical staff member not found")
    private_data = payload.model_dump(exclude={"customerId", "visitAt", "clinicianStaffId"})
    private_data["customerId"] = str(customer_id)
    record = {
        "businessId": bid,
        "patientRefHash": private_reference(f"{bid}:{customer_id}"),
        "visitAt": visit_at,
        "clinicianStaffId": clinician_staff_id,
        "encryptedData": encrypt_private_json(private_data),
        "createdAt": datetime.now(timezone.utc),
        "createdBy": object_id(user["sub"], "userId"),
    }
    result = await db.medical_records.insert_one(record)
    record["_id"] = result.inserted_id
    return await medical_record_json(db, record)


@router.get("/appointments")
async def list_appointments(
    date_filter: date | None = Query(default=None, alias="date"),
    status: str | None = None,
    search: str | None = None,
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    query: dict[str, Any] = {"businessId": bid}
    if status:
        if status not in APPOINTMENT_STATUSES:
            raise HTTPException(status_code=422, detail="Invalid appointment status")
        query["status"] = status
    if date_filter:
        start, end = day_bounds(date_filter, business_timezone(business))
        query["startAt"] = {"$gte": start, "$lt": end}
    if search:
        pattern = re.escape(search.strip())
        query["$or"] = [
            {"customerName": {"$regex": pattern, "$options": "i"}},
            {"serviceName": {"$regex": pattern, "$options": "i"}},
            {"staffName": {"$regex": pattern, "$options": "i"}},
        ]
    items = await db.appointments.find(query).sort("startAt", 1).to_list(length=None)
    return {"items": [appointment_json(item) for item in items]}


@router.post("/appointments", status_code=201)
async def create_private_appointment(
    payload: AppointmentCreate, user: dict[str, Any] = Depends(current_user)
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    require_active_subscription(business)
    service = await scoped_service(db, bid, payload.serviceId)
    if not service.get("active", True):
        raise HTTPException(status_code=409, detail="Service is inactive")
    customer_id = object_id(payload.customerId, "customerId") if payload.customerId else None
    customer_name = payload.customerName or (payload.customer.name if payload.customer else "")
    if customer_id:
        customer = await db.customers.find_one({"_id": customer_id, "businessId": bid})
        if customer is None:
            raise HTTPException(status_code=404, detail="Customer not found")
        customer_name = customer.get("name", customer_name)
    elif payload.customer:
        customer = await upsert_customer(
            db, bid, payload.customer.model_dump(exclude_none=True)
        )
        customer_id = customer["_id"]
        customer_name = customer.get("name", customer_name)
    if not customer_name:
        raise HTTPException(status_code=422, detail="customerId or customerName is required")
    appointment = await create_appointment(
        db, bid, business, service, payload.startAt, payload.staffId,
        customer_name, customer_id, payload.status,
    )
    return appointment_json(appointment)


@router.patch("/appointments/{appointment_id}")
async def patch_appointment(
    appointment_id: str,
    payload: AppointmentPatch,
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    appointment = await db.appointments.find_one(
        {"_id": object_id(appointment_id, "appointmentId"), "businessId": bid}
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    changes = payload.model_dump(exclude_unset=True)
    changes = {
        key: value for key, value in changes.items()
        if value is not None or key in {"staffId", "paymentMethod"}
    }
    if not changes:
        return appointment_json(appointment)
    payment_fields = {"paymentStatus", "paidAmountPaise", "paymentMethod"}
    has_payment_update = bool(payment_fields.intersection(changes))
    legacy_paid_appointment = (
        "paymentStatus" not in appointment
        and appointment.get("status") == "completed"
    )
    validate_payment_update(appointment, changes)
    status = changes.get("status", appointment.get("status", "pending"))
    if legacy_paid_appointment and not has_payment_update and "status" in changes:
        changes["paymentStatus"] = "paid"
        changes["paidAmountPaise"] = appointment_paid_amount(appointment)
        changes["paidAt"] = appointment_paid_at(appointment)
    elif legacy_paid_appointment and has_payment_update and changes.get("paymentStatus") != "unpaid":
        changes.setdefault("paymentStatus", "paid")
        changes.setdefault("paidAmountPaise", appointment_paid_amount(appointment))
    schedule_fields = {"serviceId", "staffId", "startAt"}
    if status == "cancelled" and schedule_fields.intersection(changes):
        raise HTTPException(status_code=409, detail="Cancel an appointment separately from changing its schedule")
    if schedule_fields.intersection(changes):
        business = await require_business(db, bid)
        service_id = changes.get("serviceId", str(appointment["serviceId"]))
        service = await scoped_service(db, bid, service_id)
        if changes.get("serviceId") and not service.get("active", True):
            raise HTTPException(status_code=409, detail="Service is inactive")
        start_at = changes.get("startAt", appointment["startAt"])
        staff_id = changes.get("staffId")
        if "staffId" not in changes:
            staff_id = str(appointment["staffId"]) if appointment.get("staffId") else None
        start = local_datetime(start_at, business_timezone(business))
        end = start + timedelta(minutes=duration_minutes(service))
        if not within_opening_hours(business, start, end, business_timezone(business)):
            raise HTTPException(status_code=409, detail="Appointment is outside business opening hours")
        if staff_id:
            staff = await scoped_staff(db, bid, staff_id)
            selected_staff_id = staff["_id"]
        else:
            selected_staff_id = None
        existing = await appointments_for_day(db, bid, start.astimezone(business_timezone(business)).date(), business_timezone(business))
        existing = [item for item in existing if item["_id"] != appointment["_id"]]
        if overlaps(existing, start, end, selected_staff_id):
            raise HTTPException(status_code=409, detail="Appointment overlaps an existing appointment")
        changes.update({
            "serviceId": service["_id"],
            "serviceName": service.get("name", ""),
            "pricePaise": int(service.get("pricePaise", 0)),
            "staffId": selected_staff_id,
            "staffName": staff.get("name", "") if staff_id else "",
            "startAt": start,
            "endAt": end,
        })
    if status == "cancelled":
        changes["status"] = "cancelled"
    changes["updatedAt"] = datetime.now(timezone.utc)
    if has_payment_update:
        changes["paidAt"] = (
            datetime.now(timezone.utc)
            if changes.get("paymentStatus", appointment_payment_status(appointment)) == "paid"
            else None
        )
    elif legacy_paid_appointment and "status" in changes:
        changes["paidAt"] = appointment_paid_at(appointment)
    await db.appointments.update_one(
        {"_id": appointment["_id"], "businessId": bid}, {"$set": changes}
    )
    appointment.update(changes)
    return appointment_json(appointment)


@router.get("/availability")
async def availability(
    date_filter: date = Query(alias="date"),
    service_id: str = Query(alias="serviceId"),
    staff_id: str | None = Query(default=None, alias="staffId"),
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    service = await scoped_service(db, bid, service_id)
    if not service.get("active", True):
        raise HTTPException(status_code=409, detail="Service is inactive")
    return {"slots": await available_slots(db, bid, business, date_filter, service, staff_id)}


@router.get("/dashboard")
async def dashboard(user: dict[str, Any] = Depends(current_user)):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    zone = business_timezone(business)
    today = datetime.now(zone).date()
    today_start, today_end = day_bounds(today, zone)
    appts = await appointments_for_day(db, bid, today, zone)
    revenue_appointments = await db.appointments.find({
        "businessId": bid,
        "paymentStatus": "paid",
        "paidAt": {"$gte": today_start, "$lt": today_end},
    }).to_list(length=None)
    legacy_revenue_appointments = await db.appointments.find({
        "businessId": bid,
        "paymentStatus": {"$exists": False},
        "status": "completed",
        "startAt": {"$gte": today_start, "$lt": today_end},
    }).to_list(length=None)
    customer_count = await db.customers.count_documents({"businessId": bid})
    services_count = await db.services.count_documents({"businessId": bid, "active": {"$ne": False}})
    staff_count = await db.staff.count_documents({"businessId": bid})
    appointments = [
        item for item in appts if item.get("status") != "cancelled"
    ]
    appointments.sort(key=lambda item: item.get("startAt", datetime.max.replace(tzinfo=timezone.utc)))
    revenue = sum(
        appointment_paid_amount(item)
        for item in [*revenue_appointments, *legacy_revenue_appointments]
    )
    return {
        "business": business_json(business),
        "metrics": {
            "appointmentsToday": len(appointments),
            "revenueTodayPaise": revenue,
            "customersCount": customer_count,
            "activeServicesCount": services_count,
            "staffCount": staff_count,
        },
        "appointments": [appointment_json(item) for item in appointments],
    }


@router.get("/reports")
async def reports(
    report_range: Literal["weekly", "monthly"] = Query(default="weekly", alias="range"),
    user: dict[str, Any] = Depends(current_user),
):
    require_owner(user)
    db, bid = user["db"], business_id(user)
    business = await require_business(db, bid)
    zone = business_timezone(business)
    today = datetime.now(zone).date()
    periods = report_periods(report_range, today)
    if report_range == "weekly":
        bucket_for = lambda day: day.isoformat()
        labels = {day.isoformat(): day.strftime("%a %d %b") for day in periods}
    else:
        bucket_for = lambda day: date(day.year, day.month, 1).isoformat()
        labels = {day.isoformat(): day.strftime("%b %Y") for day in periods}
    first_day = periods[0]
    start, _ = day_bounds(first_day, zone)
    _, end = day_bounds(today, zone)
    records = await db.appointments.find({
        "businessId": bid, "startAt": {"$gte": start, "$lt": end},
    }).to_list(length=None)
    payment_records = await db.appointments.find({
        "businessId": bid,
        "paymentStatus": "paid",
        "paidAt": {"$gte": start, "$lt": end},
    }).to_list(length=None)
    payment_records.extend(await db.appointments.find({
        "businessId": bid,
        "paymentStatus": {"$exists": False},
        "status": "completed",
        "startAt": {"$gte": start, "$lt": end},
    }).to_list(length=None))
    revenues = {period.isoformat(): 0 for period in periods}
    service_totals: dict[str, dict[str, Any]] = {}
    for record in records:
        if record.get("status") != "cancelled":
            name = record.get("serviceName", "Unknown service")
            service = service_totals.setdefault(name, {"name": name, "count": 0, "revenuePaise": 0})
            service["count"] += 1
    for record in payment_records:
        paid_at = appointment_paid_at(record)
        if not paid_at:
            continue
        bucket = bucket_for(paid_at.astimezone(zone).date())
        paid_amount = appointment_paid_amount(record)
        revenues[bucket] = revenues.get(bucket, 0) + paid_amount
        name = record.get("serviceName", "Unknown service")
        service = service_totals.setdefault(name, {"name": name, "count": 0, "revenuePaise": 0})
        service["revenuePaise"] += paid_amount
    return {
        "metrics": {
            "appointmentsCount": len([item for item in records if item.get("status") != "cancelled"]),
            "activeAppointments": len([item for item in records if item.get("status") in ACTIVE_APPOINTMENT_STATUSES]),
            "uniqueCustomers": len({
                str(item.get("customerId") or item.get("customerName", "").strip().lower())
                for item in records
                if item.get("customerId") or item.get("customerName")
            }),
            "revenuePaise": sum(appointment_paid_amount(item) for item in payment_records),
        },
        "revenueSeries": [
            {"label": labels[period.isoformat()], "revenuePaise": revenues[period.isoformat()]}
            for period in periods
        ],
        "servicePerformance": sorted(service_totals.values(), key=lambda item: item["name"].lower()),
    }


@router.get("/public/businesses/{slug}")
async def get_public_business(slug: str, db: AsyncIOMotorDatabase = Depends(get_db)):
    business = await db.businesses.find_one({"slug": slug})
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found")
    bid = business["_id"]
    services = await db.services.find({"businessId": bid, "active": {"$ne": False}}).sort("name", 1).to_list(length=None)
    staff = await db.staff.find({"businessId": bid, "active": {"$ne": False}}).sort("name", 1).to_list(length=None)
    return {
        "business": business_json(business),
        "services": [service_json(item) for item in services],
        "staff": [staff_json(item) for item in staff],
        "bookingEnabled": subscription_status(business) in {"active", "grace_period"},
    }


@router.get("/public/businesses/{slug}/availability")
async def public_availability(
    slug: str,
    date_filter: date = Query(alias="date"),
    service_id: str = Query(alias="serviceId"),
    staff_id: str | None = Query(default=None, alias="staffId"),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    business = await db.businesses.find_one({"slug": slug})
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found")
    service = await scoped_service(db, business["_id"], service_id)
    if not service.get("active", True):
        raise HTTPException(status_code=409, detail="Service is inactive")
    return {
        "slots": await available_slots(db, business["_id"], business, date_filter, service, staff_id)
    }


@router.post("/public/bookings/{slug}", status_code=201)
async def public_booking(
    slug: str, payload: PublicBooking, db: AsyncIOMotorDatabase = Depends(get_db)
):
    business = await db.businesses.find_one({"slug": slug})
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found")
    bid = business["_id"]
    service = await scoped_service(db, bid, payload.serviceId)
    if not service.get("active", True):
        raise HTTPException(status_code=409, detail="Service is inactive")
    zone = business_timezone(business)
    requested_start = local_datetime(payload.startAt, zone)
    slots = await available_slots(
        db, bid, business, requested_start.astimezone(zone).date(), service, payload.staffId
    )
    matching_slot = next(
        (
            slot for slot in slots
            if datetime.fromisoformat(slot["startAt"]) == requested_start
        ),
        None,
    )
    if matching_slot is None:
        raise HTTPException(status_code=409, detail="Appointment time is unavailable")
    customer = await upsert_customer(
        db, bid, payload.customer.model_dump(exclude_none=True)
    )
    appointment = await create_appointment(
        db, bid, business, service, payload.startAt, matching_slot["staffId"],
        customer.get("name", ""), customer["_id"], "pending",
    )
    return {"appointment": appointment_json(appointment)}
