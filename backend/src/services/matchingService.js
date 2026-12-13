
const { randomUUID } = require("crypto");

function allocateEnergy(balances) {
  if (!Array.isArray(balances)) {
    throw new Error("Balances must be an array.");
  }

  // Validate every balance before creating transactions.
  for (const household of balances) {
    if (!household || typeof household.householdId !== "string" ||
        !household.householdId.trim()) {
      throw new Error("Every household must have a valid household ID.");
    }

    for (const field of ["surplusKwh", "deficitKwh"]) {
      const value = household[field];

      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0
      ) {
        throw new Error(`${field} must be a non-negative number.`);
      }
    }
  }

  const suppliers = balances
    .filter((h) => h.surplusKwh > 0)
    .map((h) => ({
      householdId: h.householdId,
      householdName: h.householdName,
      remainingKwh: h.surplusKwh
    }));

  const recipients = balances
    .filter((h) => h.deficitKwh > 0)
    .map((h) => ({
      householdId: h.householdId,
      householdName: h.householdName,
      remainingKwh: h.deficitKwh
    }));

  const transactions = [];

  for (const supplier of suppliers) {
    for (const recipient of recipients) {
      if (supplier.remainingKwh <= 0) break;
      if (recipient.remainingKwh <= 0) continue;

      // A household must never trade with itself.
      if (supplier.householdId === recipient.householdId) continue;

      const allocatedKwh = Number(
        Math.min(
          supplier.remainingKwh,
          recipient.remainingKwh
        ).toFixed(2)
      );

      if (allocatedKwh <= 0) continue;

      transactions.push({
        transactionId: `TX-${randomUUID()}`,
        supplierId: supplier.householdId,
        supplierName: supplier.householdName,
        recipientId: recipient.householdId,
        recipientName: recipient.householdName,
        energyKwh: allocatedKwh,
        status: "recorded",
        timestamp: new Date().toISOString()
      });

      supplier.remainingKwh = Number(
        (supplier.remainingKwh - allocatedKwh).toFixed(2)
      );

      recipient.remainingKwh = Number(
        (recipient.remainingKwh - allocatedKwh).toFixed(2)
      );
    }
  }

  return transactions;
}

module.exports = { allocateEnergy };
