from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ServiceCreate(InputModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="", max_length=80)
    durationMin: int = Field(gt=0, le=1440)
    pricePaise: int = Field(ge=0)
    billingType: Literal["per_session", "30_day_pass"] = "per_session"
    active: bool = True


class ServicePatch(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    category: str | None = Field(default=None, max_length=80)
    durationMin: int | None = Field(default=None, gt=0, le=1440)
    pricePaise: int | None = Field(default=None, ge=0)
    billingType: Literal["per_session", "30_day_pass"] | None = None
    active: bool | None = None


class StaffCreate(InputModel):
    name: str = Field(min_length=1, max_length=120)
    role: str = Field(default="", max_length=80)
    email: EmailStr | None = None
    qualification: str = Field(default="", max_length=200)
    employeeId: str = Field(default="", max_length=80)
    dateOfBirth: date | None = None
    monthlySalaryPaise: int = Field(default=0, ge=0)
    workingHours: dict[str, list[dict[str, str]]] | None = None
    active: bool = True

    @field_validator("workingHours")
    @classmethod
    def validate_working_hours(cls, hours: dict[str, list[dict[str, str]]] | None):
        return validate_weekly_hours(hours, "workingHours")


class StaffPatch(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    role: str | None = Field(default=None, max_length=80)
    email: EmailStr | None = None
    qualification: str | None = Field(default=None, max_length=200)
    employeeId: str | None = Field(default=None, max_length=80)
    dateOfBirth: date | None = None
    monthlySalaryPaise: int | None = Field(default=None, ge=0)
    workingHours: dict[str, list[dict[str, str]]] | None = None
    active: bool | None = None

    @field_validator("workingHours")
    @classmethod
    def validate_working_hours(cls, hours: dict[str, list[dict[str, str]]] | None):
        return validate_weekly_hours(hours, "workingHours")


class SubscriptionPaymentCreate(InputModel):
    paymentReference: str = Field(min_length=1, max_length=120)


class AttendanceCreate(InputModel):
    staffId: str
    date: date
    status: Literal["present", "absent", "half_day", "paid_leave", "unpaid_leave"]


class MedicalRecordCreate(InputModel):
    customerId: str
    visitAt: datetime
    clinicianStaffId: str | None = None
    diagnosis: str = Field(min_length=1, max_length=500)
    infectionStatus: Literal["positive", "negative", "not_tested", "unknown"]
    symptoms: str = Field(default="", max_length=2000)
    treatment: str = Field(default="", max_length=2000)
    notes: str = Field(default="", max_length=4000)
    allergies: str = Field(default="", max_length=2000)


class CustomerCreate(InputModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)


class CustomerSnapshot(InputModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)


class AppointmentCreate(InputModel):
    customerId: str | None = None
    customerName: str | None = Field(default=None, min_length=1, max_length=120)
    customer: CustomerSnapshot | None = None
    serviceId: str
    staffId: str | None = None
    startAt: datetime
    status: Literal["pending", "confirmed", "in_progress", "completed", "cancelled"] = "pending"


class AppointmentPatch(InputModel):
    serviceId: str | None = None
    staffId: str | None = None
    startAt: datetime | None = None
    status: Literal["pending", "confirmed", "in_progress", "completed", "cancelled"] | None = None
    paymentStatus: Literal["paid", "unpaid"] | None = None
    paidAmountPaise: int | None = Field(default=None, ge=0)
    paymentMethod: Literal["cash", "upi"] | None = None


class BusinessPatch(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    slug: str | None = Field(default=None, min_length=1, max_length=100)
    timezone: str | None = Field(default=None, max_length=64)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    openingHours: dict[str, list[dict[str, str]]] | None = None

    @field_validator("openingHours")
    @classmethod
    def validate_opening_hours(cls, hours: dict[str, list[dict[str, str]]] | None):
        return validate_weekly_hours(hours, "openingHours")


def validate_weekly_hours(
    hours: dict[str, list[dict[str, str]]] | None,
    field_name: str,
):
    if hours is None:
        return hours
    weekdays = {
        "monday", "tuesday", "wednesday", "thursday",
        "friday", "saturday", "sunday",
    }
    if set(hours) - weekdays:
        raise ValueError(f"{field_name} keys must be weekday names")
    for intervals in hours.values():
        if field_name == "workingHours" and len(intervals) > 1:
            raise ValueError("Doctor availability supports one window per weekday")
        parsed: list[tuple[time, time]] = []
        for interval in intervals:
            if set(interval) != {"open", "close"}:
                raise ValueError("Each working interval needs open and close")
            try:
                opens = time.fromisoformat(interval["open"])
                closes = time.fromisoformat(interval["close"])
            except ValueError:
                raise ValueError("Working times must use HH:MM") from None
            if closes <= opens:
                raise ValueError("Working interval close must be after open")
            if field_name == "workingHours" and (
                opens.minute != 0
                or opens.second != 0
                or closes.minute != 0
                or closes.second != 0
            ):
                raise ValueError("Doctor working hours must use whole hours")
            parsed.append((opens, closes))
        parsed.sort()
        if any(parsed[index][1] > parsed[index + 1][0] for index in range(len(parsed) - 1)):
            raise ValueError("Working intervals cannot overlap")
    return hours


class PublicBooking(InputModel):
    customer: CustomerSnapshot
    serviceId: str
    staffId: str | None = None
    startAt: datetime
