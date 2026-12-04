import { beforeEach, describe, expect, it, vi } from "vitest";

import { usersTable } from "@/db/schema";

import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  retrieveSubscription: vi.fn(),
  update: vi.fn(),
  set: vi.fn(),
  where: vi.fn(),
}));

vi.mock("stripe", () => ({
  default: class {
    webhooks = { constructEvent: mocks.constructEvent };
    subscriptions = { retrieve: mocks.retrieveSubscription };
  },
}));

vi.mock("@/db", () => ({
  db: { update: mocks.update },
}));

vi.mock("drizzle-orm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("drizzle-orm")>()),
  eq: vi.fn((column: unknown, value: unknown) => ({ column, value })),
}));

const invoicePaidEvent = {
  id: "evt_invoice_paid",
  type: "invoice.paid",
  data: {
    object: {
      id: "in_123",
      customer: "cus_123",
      parent: {
        subscription_details: {
          subscription: "sub_123",
          metadata: { userId: "user_123" },
        },
      },
    },
  },
};

const subscriptionDeletedEvent = {
  id: "evt_subscription_deleted",
  type: "customer.subscription.deleted",
  data: { object: { id: "sub_123" } },
};

const buildRequest = (signature: string | null = "t=1,v1=signature") =>
  new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: signature ? { "stripe-signature": signature } : {},
    body: "{}",
  });

describe("POST /api/stripe/webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_123");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_123");
    mocks.update.mockReturnValue({ set: mocks.set });
    mocks.set.mockReturnValue({ where: mocks.where });
    mocks.where.mockResolvedValue(undefined);
  });

  it("rejects requests without a Stripe signature", async () => {
    await expect(POST(buildRequest(null))).rejects.toThrow(
      "Stripe signature not found",
    );
    expect(mocks.constructEvent).not.toHaveBeenCalled();
  });

  it("does not touch the database when the signature is invalid", async () => {
    mocks.constructEvent.mockImplementation(() => {
      throw new Error("No signatures found matching the expected signature");
    });

    await expect(POST(buildRequest())).rejects.toThrow();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("activates the essential plan on invoice.paid", async () => {
    mocks.constructEvent.mockReturnValue(invoicePaidEvent);

    const response = await POST(buildRequest());

    expect(await response.json()).toEqual({ received: true });
    expect(mocks.update).toHaveBeenCalledWith(usersTable);
    expect(mocks.set).toHaveBeenCalledWith({
      stripeSubscriptionId: "sub_123",
      stripeCustomerId: "cus_123",
      plan: "essential",
    });
    expect(mocks.where).toHaveBeenCalledWith({
      column: usersTable.id,
      value: "user_123",
    });
  });

  it("writes the same state when the same invoice.paid event is delivered twice", async () => {
    mocks.constructEvent.mockReturnValue(invoicePaidEvent);

    await POST(buildRequest());
    await POST(buildRequest());

    expect(mocks.set).toHaveBeenCalledTimes(2);
    expect(mocks.set.mock.calls[0]).toEqual(mocks.set.mock.calls[1]);
    expect(mocks.where.mock.calls[0]).toEqual(mocks.where.mock.calls[1]);
  });

  it("fails without writing when invoice.paid has no userId", async () => {
    mocks.constructEvent.mockReturnValue({
      ...invoicePaidEvent,
      data: {
        object: {
          ...invoicePaidEvent.data.object,
          parent: {
            subscription_details: {
              subscription: "sub_123",
              metadata: {},
            },
          },
        },
      },
    });

    await expect(POST(buildRequest())).rejects.toThrow("User ID not found");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("clears the plan on customer.subscription.deleted", async () => {
    mocks.constructEvent.mockReturnValue(subscriptionDeletedEvent);
    mocks.retrieveSubscription.mockResolvedValue({
      id: "sub_123",
      metadata: { userId: "user_123" },
    });

    const response = await POST(buildRequest());

    expect(await response.json()).toEqual({ received: true });
    expect(mocks.retrieveSubscription).toHaveBeenCalledWith("sub_123");
    expect(mocks.set).toHaveBeenCalledWith({
      stripeSubscriptionId: null,
      stripeCustomerId: null,
      plan: null,
    });
    expect(mocks.where).toHaveBeenCalledWith({
      column: usersTable.id,
      value: "user_123",
    });
  });

  it("acknowledges unhandled event types without writing", async () => {
    mocks.constructEvent.mockReturnValue({
      id: "evt_other",
      type: "customer.created",
      data: { object: { id: "cus_123" } },
    });

    const response = await POST(buildRequest());

    expect(await response.json()).toEqual({ received: true });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
