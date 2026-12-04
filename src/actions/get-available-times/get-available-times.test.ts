import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAvailableTimes } from ".";

const mocks = vi.hoisted(() => ({
  findDoctor: vi.fn(),
  findAppointments: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    query: {
      doctorsTable: { findFirst: mocks.findDoctor },
      appointmentsTable: { findMany: mocks.findAppointments },
    },
  },
}));

vi.mock("@/lib/next-safe-action", async () => {
  const { createSafeActionClient } = await import("next-safe-action");
  return { protectedWithClinicActionClient: createSafeActionClient() };
});

const doctor = {
  id: "doctor-1",
  availableFromWeekDay: 1,
  availableToWeekDay: 5,
  availableFromTime: "08:00:00",
  availableToTime: "12:00:00",
};

const MONDAY = "2026-12-07";
const SATURDAY = "2026-12-12";

describe("getAvailableTimes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findDoctor.mockResolvedValue(doctor);
    mocks.findAppointments.mockResolvedValue([]);
  });

  it("returns 30-minute slots within the doctor's working hours", async () => {
    const result = await getAvailableTimes({ doctorId: doctor.id, date: MONDAY });

    expect(result?.data?.map((slot) => slot.label)).toEqual([
      "08:00",
      "08:30",
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
    ]);
    expect(result?.data?.every((slot) => slot.available)).toBe(true);
  });

  it("marks slots already booked on the selected date as unavailable", async () => {
    mocks.findAppointments.mockResolvedValue([
      { date: new Date(`${MONDAY}T09:00:00Z`) },
      { date: new Date(`${MONDAY}T10:30:00Z`) },
    ]);

    const result = await getAvailableTimes({ doctorId: doctor.id, date: MONDAY });

    const unavailable = result?.data
      ?.filter((slot) => !slot.available)
      .map((slot) => slot.value);
    expect(unavailable).toEqual(["09:00:00", "10:30:00"]);
  });

  it("ignores appointments booked on other dates", async () => {
    mocks.findAppointments.mockResolvedValue([
      { date: new Date("2026-12-08T09:00:00Z") },
    ]);

    const result = await getAvailableTimes({ doctorId: doctor.id, date: MONDAY });

    expect(result?.data?.every((slot) => slot.available)).toBe(true);
  });

  it("returns no slots on days the doctor does not work", async () => {
    const result = await getAvailableTimes({
      doctorId: doctor.id,
      date: SATURDAY,
    });

    expect(result?.data).toEqual([]);
    expect(mocks.findAppointments).not.toHaveBeenCalled();
  });

  it("returns a server error when the doctor does not exist", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.findDoctor.mockResolvedValue(undefined);

    const result = await getAvailableTimes({ doctorId: "missing", date: MONDAY });

    expect(result?.data).toBeUndefined();
    expect(result?.serverError).toBeDefined();
  });

  it("rejects an invalid date", async () => {
    const result = await getAvailableTimes({
      doctorId: doctor.id,
      date: "07/12/2026",
    });

    expect(result?.validationErrors).toBeDefined();
    expect(mocks.findDoctor).not.toHaveBeenCalled();
  });
});
