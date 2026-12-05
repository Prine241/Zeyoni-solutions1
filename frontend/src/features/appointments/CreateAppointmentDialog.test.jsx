import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CreateAppointmentDialog from "./CreateAppointmentDialog";
import { dataApi } from "@/features/api";

vi.mock("@/features/api", () => ({
  dataApi: {
    getServices: vi.fn(),
    getStaff: vi.fn(),
    getCustomers: vi.fn(),
    getBusiness: vi.fn(),
    getAppointmentAvailability: vi.fn(),
    createAppointment: vi.fn(),
  },
  getApiErrorMessage: (_error, fallback) => fallback,
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const slot = {
  startAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  staffId: "staff-1",
};

function dialogTree(open, onClose, client) {
  return (
    <QueryClientProvider client={client}>
      <CreateAppointmentDialog open={open} onClose={onClose} />
    </QueryClientProvider>
  );
}

describe("CreateAppointmentDialog", () => {
  let client;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(dataApi.getServices).mockResolvedValue([
      { id: "service-1", name: "Consultation", pricePaise: 100000, active: true },
    ]);
    vi.mocked(dataApi.getStaff).mockResolvedValue([
      { id: "staff-1", name: "Asha", active: true },
    ]);
    vi.mocked(dataApi.getCustomers).mockResolvedValue([]);
    vi.mocked(dataApi.getBusiness).mockResolvedValue({
      name: "Test Studio",
      timezone: "Asia/Kolkata",
      currency: "INR",
    });
    vi.mocked(dataApi.getAppointmentAvailability).mockResolvedValue([slot]);
    vi.mocked(dataApi.createAppointment).mockResolvedValue({ id: "appointment-1" });
  });

  afterEach(() => {
    cleanup();
    client.clear();
    document.body.style.overflow = "";
    document.body.style.overscrollBehavior = "";
    document.documentElement.style.overflow = "";
  });

  it("opens at the top and keeps the header and actions outside the scrolling content", async () => {
    const onClose = vi.fn();
    const { rerender } = render(dialogTree(true, onClose, client));
    const dialog = await screen.findByRole("dialog", { name: "New appointment" });
    const content = dialog.querySelector(".appointment-dialog-fields");
    const backdrop = dialog.closest(".appointment-create-backdrop");

    expect(screen.getByText("Customer details")).toBeVisible();
    expect(content.scrollTop).toBe(0);
    expect(dialog.querySelector(".appointment-dialog-header").contains(content)).toBe(false);
    expect(content.contains(dialog.querySelector(".appointment-form-actions"))).toBe(false);
    expect(backdrop).toHaveClass("appointment-create-backdrop");
    expect(document.body.style.overflow).toBe("hidden");

    Object.defineProperty(content, "scrollHeight", { configurable: true, value: 1000 });
    Object.defineProperty(content, "clientHeight", { configurable: true, value: 300 });
    content.scrollTop = content.scrollHeight;
    expect(content.scrollTop).toBeGreaterThan(0);
    content.scrollTop = 0;
    expect(content.scrollTop).toBe(0);
    backdrop.scrollTop = 20;
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(dialogTree(false, onClose, client));
    expect(document.body.style.overflow).toBe("");
    rerender(dialogTree(true, onClose, client));

    const reopenedDialog = await screen.findByRole("dialog", { name: "New appointment" });
    expect(reopenedDialog.querySelector(".appointment-dialog-fields").scrollTop).toBe(0);
    expect(reopenedDialog.closest(".appointment-create-backdrop").scrollTop).toBe(0);
  });

  it("submits the selected available slot and closes through the parent callback", async () => {
    const onClose = vi.fn();
    render(dialogTree(true, onClose, client));

    fireEvent.click(screen.getByRole("button", { name: "Add new customer" }));
    fireEvent.change(await screen.findByLabelText("Customer name"), {
      target: { value: "Sample Customer" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "sample@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "+911234567890" },
    });
    const serviceSelect = screen.getByLabelText("Service");
    await screen.findByRole("option", { name: /Consultation/ });
    await waitFor(() => expect(serviceSelect).toBeEnabled());
    fireEvent.change(serviceSelect, {
      target: { value: "service-1" },
    });

    const timeSelect = screen.getByLabelText("Available time");
    await waitFor(() => expect(timeSelect.querySelectorAll("option")).toHaveLength(2));
    fireEvent.change(timeSelect, { target: { value: slot.startAt } });
    fireEvent.click(screen.getByRole("button", { name: "Create appointment" }));

    await waitFor(() => expect(dataApi.createAppointment).toHaveBeenCalledWith({
      serviceId: "service-1",
      staffId: "staff-1",
      startAt: slot.startAt,
      status: "confirmed",
      customer: {
        name: "Sample Customer",
        email: "sample@example.test",
        phone: "+911234567890",
      },
    }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("searches for and submits an existing customer by customer ID", async () => {
    vi.mocked(dataApi.getCustomers).mockResolvedValue([{
      id: "customer-1",
      name: "Asha Patel",
      email: "asha@example.test",
      phone: "+911234567890",
    }]);
    const onClose = vi.fn();
    render(dialogTree(true, onClose, client));

    fireEvent.change(await screen.findByLabelText("Search customers"), {
      target: { value: "Asha" },
    });
    const customerOption = await screen.findByRole("button", { name: /Asha Patel/ });
    fireEvent.click(customerOption);

    const serviceSelect = screen.getByLabelText("Service");
    await screen.findByRole("option", { name: /Consultation/ });
    await waitFor(() => expect(serviceSelect).toBeEnabled());
    fireEvent.change(serviceSelect, { target: { value: "service-1" } });

    const timeSelect = screen.getByLabelText("Available time");
    await waitFor(() => expect(timeSelect.querySelectorAll("option")).toHaveLength(2));
    fireEvent.change(timeSelect, { target: { value: slot.startAt } });
    fireEvent.click(screen.getByRole("button", { name: "Create appointment" }));

    await waitFor(() => expect(dataApi.createAppointment).toHaveBeenCalledWith({
      serviceId: "service-1",
      staffId: "staff-1",
      startAt: slot.startAt,
      status: "confirmed",
      customerId: "customer-1",
    }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
