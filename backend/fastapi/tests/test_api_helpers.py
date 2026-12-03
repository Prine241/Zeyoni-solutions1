import unittest
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, mock
from zoneinfo import ZoneInfo

import jwt
from bson import ObjectId
from cryptography.fernet import Fernet
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import ValidationError

from app.api import (
    DEFAULT_OPENING_HOURS,
    appointment_paid_at,
    day_bounds,
    opening_intervals,
    patch_appointment,
    payroll_summary,
    report_periods,
    appointment_paid_amount,
    appointment_payment_status,
    validate_payment_update,
    require_owner,
)
from app.schemas import AppointmentPatch, BusinessPatch
from app.auth import current_user
from app.privacy import decrypt_private_text, encrypt_private_text, private_reference


class FakeAppointments:
    def __init__(self, appointment):
        self.appointment = appointment

    async def find_one(self, query):
        return self.appointment

    async def update_one(self, query, update):
        self.appointment.update(update["$set"])


class FakeDatabase:
    def __init__(self, appointment):
        self.appointments = FakeAppointments(appointment)


class FakeCursor:
    def __init__(self, items):
        self.items = items

    def sort(self, *args):
        return self

    async def to_list(self, length=None):
        return self.items


class FakeCollection:
    def __init__(self, items):
        self.items = items

    async def find_one(self, query):
        return next(
            (item for item in self.items if item.get("_id") == query.get("_id")),
            None,
        )

    def find(self, query):
        return FakeCursor(self.items)


class ApiHelperTests(unittest.TestCase):
    def test_owner_routes_reject_clinician_role(self):
        with self.assertRaises(HTTPException) as error:
            require_owner({"role": "clinician"})

        self.assertEqual(error.exception.status_code, 403)

    def test_private_data_is_encrypted_and_patient_reference_is_stable(self):
        key = Fernet.generate_key().decode("ascii")
        with mock.patch(
            "app.privacy.get_settings",
            return_value=SimpleNamespace(private_data_encryption_key=key),
        ):
            encrypted = encrypt_private_text("private clinical note")

            self.assertNotIn("private clinical note", encrypted)
            self.assertEqual(decrypt_private_text(encrypted), "private clinical note")
            self.assertEqual(private_reference("business:patient"), private_reference("business:patient"))
            self.assertNotIn("patient", private_reference("business:patient"))

    def test_business_type_cannot_be_updated_after_registration(self):
        with self.assertRaises(ValidationError):
            BusinessPatch(industry="fitness")

    def test_weekly_report_has_seven_local_days_ending_today(self):
        periods = report_periods("weekly", date(2026, 1, 5))

        self.assertEqual(len(periods), 7)
        self.assertEqual(periods[0], date(2025, 12, 30))
        self.assertEqual(periods[-1], date(2026, 1, 5))

    def test_monthly_report_has_twelve_months_across_year_boundary(self):
        periods = report_periods("monthly", date(2026, 1, 15))

        self.assertEqual(len(periods), 12)
        self.assertEqual(periods[0], date(2025, 2, 1))
        self.assertEqual(periods[-1], date(2026, 1, 1))

    def test_owner_opening_hours_match_booking_interval_schema(self):
        zone = ZoneInfo("Asia/Kolkata")
        monday = date(2026, 1, 5)

        intervals = opening_intervals(
            {"openingHours": DEFAULT_OPENING_HOURS},
            monday,
            zone,
        )

        self.assertEqual(len(intervals), 1)
        self.assertEqual(intervals[0][0].astimezone(zone).hour, 9)
        self.assertEqual(intervals[0][1].astimezone(zone).hour, 18)

    def test_explicitly_empty_hours_mean_closed(self):
        intervals = opening_intervals(
            {"openingHours": {}},
            date(2026, 1, 5),
            ZoneInfo("Asia/Kolkata"),
        )

        self.assertEqual(intervals, [])

    def test_kolkata_local_day_bounds_are_utc_correct(self):
        start, end = day_bounds(date(2026, 1, 1), ZoneInfo("Asia/Kolkata"))

        self.assertEqual(start, datetime(2025, 12, 31, 18, 30, tzinfo=timezone.utc))
        self.assertEqual(end, datetime(2026, 1, 1, 18, 30, tzinfo=timezone.utc))

    def test_invalid_business_hours_are_reported(self):
        with self.assertRaises(HTTPException) as error:
            opening_intervals(
                {"openingHours": {"monday": [{"open": "18:00", "close": "09:00"}]}},
                date(2026, 1, 5),
                ZoneInfo("Asia/Kolkata"),
            )

        self.assertEqual(error.exception.status_code, 422)

    def test_payment_amount_uses_received_amount_and_excludes_unpaid(self):
        appointment = {"status": "confirmed", "paymentStatus": "unpaid", "pricePaise": 5000}

        validate_payment_update(appointment, {
            "paymentStatus": "paid",
            "paidAmountPaise": 2750,
            "paymentMethod": AppointmentPatch(paymentMethod="upi").paymentMethod,
        })
        self.assertEqual(appointment_paid_amount({
            **appointment,
            "paymentStatus": "paid",
            "paidAmountPaise": 2750,
        }), 2750)
        self.assertEqual(appointment_paid_amount(appointment), 0)
        self.assertEqual(
            appointment_paid_amount({**appointment, "status": "completed"}),
            0,
        )

    def test_paid_payment_requires_amount_and_method(self):
        appointment = {"status": "pending", "paymentStatus": "unpaid", "pricePaise": 5000}

        for changes in (
            {"paymentStatus": "paid", "paymentMethod": "cash"},
            {"paymentStatus": "paid", "paidAmountPaise": 5000},
        ):
            with self.assertRaises(HTTPException) as error:
                validate_payment_update(appointment, changes)
            self.assertEqual(error.exception.status_code, 422)

    def test_status_changes_are_independent_of_payment(self):
        appointment = {
            "status": "completed",
            "paymentStatus": "paid",
            "paidAmountPaise": 2750,
            "paymentMethod": "cash",
        }

        validate_payment_update(appointment, {"status": "pending"})
        self.assertEqual(appointment_paid_amount(appointment), 2750)

    def test_legacy_completed_appointments_keep_existing_revenue(self):
        start_at = datetime(2026, 1, 5, 10, 0)
        appointment = {"status": "completed", "pricePaise": 5000, "startAt": start_at}

        self.assertEqual(appointment_payment_status(appointment), "paid")
        self.assertEqual(appointment_paid_amount(appointment), 5000)
        self.assertEqual(appointment_paid_at(appointment), start_at.replace(tzinfo=timezone.utc))


class AppointmentStatusTests(IsolatedAsyncioTestCase):
    async def test_status_changes_do_not_require_schedule_updates(self):
        for status in ("confirmed", "in_progress", "completed", "pending", "cancelled"):
            business_id = ObjectId()
            appointment = {
                "_id": ObjectId(),
                "businessId": business_id,
                "status": "pending",
                "pricePaise": 5000,
            }
            database = FakeDatabase(appointment)

            result = await patch_appointment(
                str(appointment["_id"]),
                AppointmentPatch(status=status),
                {"db": database, "business_id": business_id, "role": "owner"},
            )

            self.assertEqual(result["status"], status)
            self.assertEqual(database.appointments.appointment["status"], status)


class AuthTests(IsolatedAsyncioTestCase):
    async def test_clinician_access_token_requires_a_valid_staff_id(self):
        secret = "local-test-secret-with-at-least-thirty-two-bytes"
        token = jwt.encode({
            "sub": str(ObjectId()),
            "business_id": str(ObjectId()),
            "role": "clinician",
            "token_use": "access",
            "iss": "zeyoni",
        }, secret, algorithm="HS256")
        credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

        with mock.patch(
            "app.auth.get_settings",
            return_value=SimpleNamespace(jwt_secret=secret),
        ):
            with self.assertRaises(HTTPException) as error:
                await current_user(credentials, object())

        self.assertEqual(error.exception.status_code, 401)


class PayrollTests(IsolatedAsyncioTestCase):
    async def test_payroll_groups_attendance_by_staff_id(self):
        business_id = ObjectId()
        staff_id = ObjectId()
        database = SimpleNamespace(
            businesses=FakeCollection([{
                "_id": business_id,
                "timezone": "Asia/Kolkata",
            }]),
            attendance=FakeCollection([{
                "staffId": staff_id,
                "date": "2026-11-02",
                "status": "half_day",
            }]),
            staff=FakeCollection([{
                "_id": staff_id,
                "name": "Clinic staff",
                "monthlySalaryPaise": 3000000,
            }]),
        )

        result = await payroll_summary(
            "2026-11",
            {"db": database, "business_id": business_id, "role": "owner"},
        )

        self.assertEqual(len(result["items"]), 1)
        self.assertEqual(result["items"][0]["staffId"], str(staff_id))
        self.assertGreater(result["items"][0]["deductionPaise"], 0)


if __name__ == "__main__":
    unittest.main()
