import type { TrackerDb } from "../db/postgres";
import { currentDate } from "../tracker/rules.mjs";
import { mutate, snapshot } from "../tracker/service.mjs";

export type ExternalPaymentEvent = {
  provider: "stripe" | "razorpay" | "manual";
  externalId: string;
  personId: string;
  amountPaise: number;
  category: "Initial programme" | "Continuation renewal" | "Other" | "Refund";
  reference: string;
  method: "UPI" | "Bank transfer" | "Cash" | "Card" | "Other";
  date?: string;
  autoVerify?: boolean;
  refundOf?: string;
  cancelMembership?: boolean;
};

export interface BillingProvider {
  readonly name: string;
  reconcilePayment(
    db: TrackerDb,
    systemActor: Record<string, unknown>,
    event: ExternalPaymentEvent,
  ): Promise<{ recorded: boolean; verified: boolean }>;
}

/**
 * Default transactional billing adapter.
 * Both manual finance reconciliation today and external payment webhooks
 * tomorrow route through this exact idempotent state-machine path.
 */
export const billingProvider: BillingProvider = {
  name: "manual-ledger",
  async reconcilePayment(db, systemActor, event) {
    const today = currentDate();
    const date = event.date || today;
    const before = await snapshot(db, systemActor, today);

    await mutate(
      db,
      systemActor,
      {
        action: "payment",
        person: event.personId,
        amount: event.amountPaise,
        category: event.category,
        date,
        reference: event.reference,
        method: event.method,
        externalId: event.externalId,
        refundOf: event.refundOf,
        versions: before.versions,
      },
      today,
    );

    if (!event.autoVerify) {
      return { recorded: true, verified: false };
    }

    const afterRecord = await snapshot(db, systemActor, today);
    const payments = "payments" in afterRecord ? afterRecord.payments : [];
    const created = (payments || []).find(
      (p: { id: string; external_id?: string; reference?: string }) =>
        p.external_id === event.externalId ||
        p.reference === event.reference.trim().toUpperCase(),
    );

    if (!created) {
      return { recorded: true, verified: false };
    }

    await mutate(
      db,
      systemActor,
      {
        action: "review",
        id: created.id,
        status: "Verified",
        cancelMembership: event.cancelMembership,
        versions: afterRecord.versions,
      },
      today,
    );

    return { recorded: true, verified: true };
  },
};
