
const { generateReadings } = require("./simulator/meterSimulator");
const { calculateBalances } = require("./services/energyService");

const readings = generateReadings();
const results = calculateBalances(readings);

console.table(
  results.map((r) => ({
    household: r.householdName,
    generation: r.generationKwh,
    consumption: r.consumptionKwh,
    balance: r.balanceKwh,
    surplus: r.surplusKwh,
    deficit: r.deficitKwh,
    status: r.status
  }))
);
