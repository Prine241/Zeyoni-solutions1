import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "./guards/RequireAuth";
import { RequireRole } from "./guards/RequireRole";

const LoginPage = lazy(() => import("@/features/auth/LoginPage"));
const RegisterPage = lazy(() => import("@/features/auth/RegisterPage"));
const AcceptInvitePage = lazy(() => import("@/features/auth/AcceptInvitePage"));
const HomePage = lazy(() => import("@/features/home/HomePage"));
const DashboardPage = lazy(() => import("@/features/dashboard/DashboardPage"));
const CalendarPage = lazy(() => import("@/features/calendar/CalendarPage"));
const ServicesPage = lazy(() => import("@/features/services/ServicesPage"));
const StaffPage = lazy(() => import("@/features/staff/StaffPage"));
const CustomersPage = lazy(() => import("@/features/customers/CustomersPage"));
const BookingPage = lazy(() => import("@/features/public-booking/BookingPage"));
const AppointmentsPage = lazy(() => import("@/features/appointments/AppointmentsPage"));
const ReportsPage = lazy(() => import("@/features/reports/ReportsPage"));
const PlansPage = lazy(() => import("@/features/billing/PlansPage"));
const BusinessSettingsPage = lazy(() => import("@/features/settings/BusinessSettingsPage"));
const OnboardingWizard = lazy(() => import("@/features/onboarding/OnboardingWizard"));
const CustomerProfile = lazy(() => import("@/features/customers/CustomerProfile"));
const AttendancePage = lazy(() => import("@/features/staff/AttendancePage"));
const MedicalRecordsPage = lazy(() => import("@/features/medical/MedicalRecordsPage"));

const wrap = (el) => <Suspense fallback={null}>{el}</Suspense>;

export const router = createBrowserRouter([
  // Public routes (customers, no login)
  { path: "/", element: wrap(<HomePage />) },
  { path: "/book/:slug", element: wrap(<BookingPage />) },
  { path: "/login", element: wrap(<LoginPage />) },
  { path: "/register", element: wrap(<RegisterPage />) },
  { path: "/accept-invite", element: wrap(<AcceptInvitePage />) },

  // Business dashboard (login required)
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            element: <RequireRole roles={["owner"]} />,
            children: [
              { path: "/dashboard", element: wrap(<DashboardPage />) },
              { path: "/calendar", element: wrap(<CalendarPage />) },
              { path: "/services", element: wrap(<ServicesPage />) },
              { path: "/staff", element: wrap(<StaffPage />) },
              { path: "/attendance", element: wrap(<AttendancePage />) },
              { path: "/customers", element: wrap(<CustomersPage />) },
              { path: "/appointments", element: wrap(<AppointmentsPage />) },
              { path: "/reports", element: wrap(<ReportsPage />) },
              { path: "/billing", element: wrap(<PlansPage />) },
              { path: "/settings", element: wrap(<BusinessSettingsPage />) },
              { path: "/onboarding", element: wrap(<OnboardingWizard />) },
              { path: "/customers/:customerId", element: wrap(<CustomerProfile />) },
            ],
          },
          {
            element: <RequireRole roles={["owner", "clinician"]} />,
            children: [{ path: "/medical-records", element: wrap(<MedicalRecordsPage />) }],
          },
        ],
      },
    ],
  },

  { path: "*", element: <Navigate to="/" replace /> },
]);