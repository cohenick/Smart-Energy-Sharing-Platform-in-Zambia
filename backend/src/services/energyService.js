
function validateReading(reading) {
  if (!reading || !reading.householdId) {
    throw new Error("A household ID is required.");
  }

  for (const field of ["generationKwh", "consumptionKwh"]) {
    const value = reading[field];

    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      throw new Error(`${field} must be a non-negative number.`);
    }
  }
}

function calculateBalance(reading) {
  validateReading(reading);

  const balanceKwh = Number(
    (reading.generationKwh - reading.consumptionKwh).toFixed(2)
  );

  return {
    ...reading,
    balanceKwh,
    surplusKwh: Math.max(0, balanceKwh),
    deficitKwh: Math.max(0, -balanceKwh),
    status:
      balanceKwh > 0
        ? "surplus"
        : balanceKwh < 0
          ? "deficit"
          : "balanced"
  };
}

function calculateBalances(readings) {
  if (!Array.isArray(readings)) {
    throw new Error("Readings must be an array.");
  }

  return readings.map(calculateBalance);
}

module.exports = {
  validateReading,
  calculateBalance,
  calculateBalances
};
