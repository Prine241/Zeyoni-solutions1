import unittest
from datetime import date, datetime, time, timedelta, timezone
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
    activate_pending_fitness_pass,
    available_slots,
    appointment_paid_at,
    create_appointment,
    customer_json,
    day_bounds,
    fitness_pass_covers,
    opening_intervals,
    patch_appointment,
    payroll_summary,
    report_periods,
    appointment_paid_amount,
    appointment_payment_status,
    validate_payment_update,
    require_owner,
)
from app.schemas import (
    AppointmentPatch,
    BusinessPatch,
    ServiceCreate,
    StaffCreate,
)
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
    def __init__(self, appointment, customers=None):
        self.appointments = FakeAppointments(appointment)
        self.customers = customers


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


class FakeAppointmentCollection(FakeCollection):
    async def insert_one(self, document):
        document["_id"] = ObjectId()
        self.items.append(document)
        return SimpleNamespace(inserted_id=document["_id"])


class FakeCustomerCollection(FakeCollection):
    async def find_one_and_update(self, query, update, return_document=None):
        customer = self.items[0]
        expiry = customer.get("fitnessPass", {}).get("expiresAt")
        requested_start = update["$set"]["fitnessPass"]["startsAt"]
        if (
            expiry is not None
            and expiry > requested_start
            and customer.get("fitnessPass", {}).get("status") != "cancelled"
        ):
            return None
        customer["fitnessPass"] = update["$set"]["fitnessPass"].copy()
        customer.setdefault("fitnessPassHistory", []).append(
            update["$push"]["fitnessPassHistory"].copy()
        )
        return customer

    async def update_one(self, query, update):
        customer = self.items[0]
        pass_id = query.get("fitnessPassHistory.id")
        history = customer.setdefault("fitnessPassHistory", [])
        history_entry = next(
            (entry for entry in history if entry.get("id") == pass_id),
            None,
        )
        current_pass = customer.setdefault("fitnessPass", {})
        if (
            query.get("fitnessPass.status") is not None
            and current_pass.get("status") != query["fitnessPass.status"]
        ):
            return SimpleNamespace(matched_count=0)
        if (
            query.get("fitnessPass.purchaseAppointmentId") is not None
            and current_pass.get("purchaseAppointmentId")
            != query["fitnessPass.purchaseAppointmentId"]
        ):
            return SimpleNamespace(matched_count=0)
        if pass_id is not None and history_entry is None:
            return SimpleNamespace(matched_count=0)
        for path, value in update["$set"].items():
            if path.startswith("fitnessPass."):
                self.items[0]["fitnessPass"][path.split(".", 1)[1]] = value
            elif path.startswith("fitnessPassHistory.$."):
                history_entry[path.rsplit(".", 1)[1]] = value
            else:
                self.items[0][path] = value
        return SimpleNamespace(matched_count=1)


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

    def test_staff_working_hours_require_whole_hour_windows(self):
        StaffCreate(name="Doctor", workingHours={
            "monday": [{"open": "09:00", "close": "17:00"}],
        })

        with self.assertRaises(ValidationError):
            StaffCreate(name="Doctor", workingHours={
                "monday": [{"open": "09:30", "close": "17:00"}],
            })

    def test_fitness_service_pass_type_is_validated(self):
        service = ServiceCreate(
            name="Monthly fitness pass",
            durationMin=60,
            pricePaise=350000,
            billingType="30_day_pass",
        )

        self.assertEqual(service.billingType, "30_day_pass")
        with self.assertRaises(ValidationError):
            ServiceCreate(
                name="Invalid pass",
                durationMin=60,
                pricePaise=100,
                billingType="monthly",
            )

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

    def test_fitness_pass_purchase_requires_full_payment(self):
        appointment = {
            "status": "confirmed",
            "paymentStatus": "unpaid",
            "pricePaise": 350000,
            "fitnessPassPurchase": True,
        }

        with self.assertRaises(HTTPException) as error:
            validate_payment_update(appointment, {
                "paymentStatus": "paid",
                "paidAmountPaise": 200000,
                "paymentMethod": "cash",
            })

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

    def test_fitness_pass_covers_start_but_not_expiry(self):
        starts = datetime(2026, 1, 1, tzinfo=timezone.utc)
        expires = starts + timedelta(days=30)
        fitness_pass = {"startsAt": starts, "expiresAt": expires}

        self.assertTrue(fitness_pass_covers(fitness_pass, starts))
        self.assertTrue(fitness_pass_covers(fitness_pass, expires - timedelta(seconds=1)))
        self.assertFalse(fitness_pass_covers(fitness_pass, expires))
        self.assertFalse(fitness_pass_covers(
            {**fitness_pass, "status": "cancelled"},
            starts,
        ))
        self.assertEqual(appointment_paid_amount({
            "paymentStatus": "included",
            "pricePaise": 0,
        }), 0)


class BookingAvailabilityTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.zone = ZoneInfo("Asia/Kolkata")
        self.business_id = ObjectId()
        self.target_day = datetime.now(self.zone).date() + timedelta(days=2)
        self.day_name = self.target_day.strftime("%A").lower()
        self.business = {
            "industry": "clinic",
            "timezone": "Asia/Kolkata",
            "subscriptionPaidThrough": datetime.now(timezone.utc) + timedelta(days=30),
            "openingHours": {
                day: [{"open": "09:00", "close": "18:00"}]
                for day in (
                    "monday", "tuesday", "wednesday", "thursday",
                    "friday", "saturday", "sunday",
                )
            },
        }
        self.staff_id = ObjectId()
        self.staff_member = {
            "_id": self.staff_id,
            "active": True,
            "name": "Doctor",
            "workingHours": {
                self.day_name: [{"open": "10:00", "close": "12:00"}],
            },
        }
        self.service = {
            "_id": ObjectId(),
            "name": "Consultation",
            "durationMin": 60,
            "pricePaise": 100000,
        }

    async def test_clinic_slots_follow_doctor_hours_and_are_hourly(self):
        database = SimpleNamespace(
            staff=FakeCollection([self.staff_member]),
            appointments=FakeCollection([]),
        )

        slots = await available_slots(
            database,
            self.business_id,
            self.business,
            self.target_day,
            self.service,
            None,
        )
        local_starts = [
            datetime.fromisoformat(slot["startAt"]).astimezone(self.zone)
            for slot in slots
        ]

        self.assertEqual([start.hour for start in local_starts], [10, 11])
        self.assertTrue(all(start.minute == 0 for start in local_starts))
        self.assertTrue(all(slot["staffId"] == str(self.staff_id) for slot in slots))

    async def test_clinic_rejects_booking_outside_doctor_hours(self):
        database = SimpleNamespace(
            staff=FakeCollection([self.staff_member]),
            appointments=FakeCollection([]),
        )
        start = datetime.combine(
            self.target_day, time(13, 0), tzinfo=self.zone
        )

        with self.assertRaises(HTTPException) as error:
            await create_appointment(
                database,
                self.business_id,
                self.business,
                self.service,
                start,
                str(self.staff_id),
                "Patient",
                None,
                "confirmed",
            )

        self.assertEqual(error.exception.status_code, 409)

    async def test_first_fitness_booking_purchases_pass_and_next_is_included(self):
        self.business["industry"] = "fitness"
        self.service["billingType"] = "30_day_pass"
        self.business["openingHours"] = {
            day: [{"open": "09:00", "close": "18:00"}]
            for day in (
                "monday", "tuesday", "wednesday", "thursday",
                "friday", "saturday", "sunday",
            )
        }
        customer_id = ObjectId()
        customer = {"_id": customer_id, "businessId": self.business_id}
        database = SimpleNamespace(
            staff=FakeCollection([]),
            appointments=FakeAppointmentCollection([]),
            customers=FakeCustomerCollection([customer]),
        )
        first_start = datetime.combine(
            self.target_day, time(10, 0), tzinfo=self.zone
        )

        first = await create_appointment(
            database, self.business_id, self.business, self.service, first_start,
            None, "Member", customer_id, "confirmed",
        )
        with self.assertRaises(HTTPException) as error:
            await create_appointment(
                database, self.business_id, self.business, self.service,
                first_start + timedelta(days=7), None, "Member", customer_id, "confirmed",
            )
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(first["pricePaise"], self.service["pricePaise"])
        self.assertEqual(first["paymentStatus"], "unpaid")

        first.update({
            "status": "completed",
            "paymentStatus": "paid",
            "paidAmountPaise": self.service["pricePaise"],
            "paymentMethod": "cash",
        })
        activation = await activate_pending_fitness_pass(
            database, self.business_id, first
        )
        self.assertIsNotNone(activation)
        second = await create_appointment(
            database, self.business_id, self.business, self.service,
            first_start + timedelta(days=7), None, "Member", customer_id, "confirmed",
        )
        self.assertEqual(customer["fitnessPass"]["status"], "active")
        self.assertEqual(second["pricePaise"], 0)
        self.assertEqual(second["paymentStatus"], "included")
        self.assertTrue(second["includedInFitnessPass"])
        second["status"] = "completed"
        customer_summary = await customer_json(database, self.business_id, customer)
        self.assertEqual(customer_summary["fitnessPass"]["attendedSessions"], 2)
        self.assertEqual(customer_summary["fitnessPass"]["bookedSessions"], 2)


class AppointmentStatusTests(IsolatedAsyncioTestCase):
    def make_pass_appointment(self):
        business_id = ObjectId()
        customer_id = ObjectId()
        appointment_id = ObjectId()
        start_at = datetime.now(timezone.utc) + timedelta(days=1)
        appointment = {
            "_id": appointment_id,
            "businessId": business_id,
            "customerId": customer_id,
            "status": "confirmed",
            "paymentStatus": "unpaid",
            "pricePaise": 350000,
            "paidAmountPaise": 0,
            "fitnessPassPurchase": True,
            "fitnessPassId": ObjectId(),
            "startAt": start_at,
        }
        fitness_pass = {
            "id": appointment["fitnessPassId"],
            "status": "pending_payment",
            "purchaseAppointmentId": appointment_id,
            "startsAt": start_at,
            "expiresAt": start_at + timedelta(days=30),
        }
        customer = {
            "_id": customer_id,
            "businessId": business_id,
            "fitnessPass": fitness_pass.copy(),
            "fitnessPassHistory": [fitness_pass.copy()],
        }
        database = FakeDatabase(appointment, FakeCustomerCollection([customer]))
        user = {"db": database, "business_id": business_id, "role": "owner"}
        return appointment, customer, database, user

    async def test_full_payment_alone_does_not_activate_pass(self):
        appointment, customer, _, user = self.make_pass_appointment()

        result = await patch_appointment(
            str(appointment["_id"]),
            AppointmentPatch(
                paymentStatus="paid",
                paidAmountPaise=350000,
                paymentMethod="cash",
            ),
            user,
        )

        self.assertEqual(customer["fitnessPass"]["status"], "pending_payment")
        self.assertIsNone(result["fitnessPassStatus"])

    async def test_full_payment_then_completion_activates_pass(self):
        appointment, customer, _, user = self.make_pass_appointment()
        await patch_appointment(
            str(appointment["_id"]),
            AppointmentPatch(
                paymentStatus="paid",
                paidAmountPaise=350000,
                paymentMethod="cash",
            ),
            user,
        )

        result = await patch_appointment(
            str(appointment["_id"]),
            AppointmentPatch(status="completed"),
            user,
        )

        self.assertEqual(customer["fitnessPass"]["status"], "active")
        self.assertEqual(customer["fitnessPassHistory"][0]["status"], "active")
        self.assertEqual(result["fitnessPassStatus"], "active")
        self.assertEqual(
            customer["fitnessPass"]["expiresAt"] - customer["fitnessPass"]["startsAt"],
            timedelta(days=30),
        )

    async def test_completion_then_full_payment_activates_pass(self):
        appointment, customer, _, user = self.make_pass_appointment()
        await patch_appointment(
            str(appointment["_id"]),
            AppointmentPatch(status="completed"),
            user,
        )
        self.assertEqual(customer["fitnessPass"]["status"], "pending_payment")

        result = await patch_appointment(
            str(appointment["_id"]),
            AppointmentPatch(
                paymentStatus="paid",
                paidAmountPaise=350000,
                paymentMethod="cash",
            ),
            user,
        )

        self.assertEqual(customer["fitnessPass"]["status"], "active")
        self.assertEqual(result["fitnessPassStatus"], "active")

    async def test_cancelling_pending_pass_keeps_cancelled_history(self):
        appointment, customer, _, user = self.make_pass_appointment()

        await patch_appointment(
            str(appointment["_id"]),
            AppointmentPatch(status="cancelled"),
            user,
        )

        self.assertEqual(customer["fitnessPass"]["status"], "cancelled")
        self.assertEqual(customer["fitnessPassHistory"][0]["status"], "cancelled")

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
