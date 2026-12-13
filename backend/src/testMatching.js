
const { generateReadings } = require("./simulator/meterSimulator");
const { calculateBalances } = require("./services/energyService");
const { allocateEnergy } = require("./services/matchingService");

const readings = generateReadings();
const balances = calculateBalances(readings);
const transactions = allocateEnergy(balances);

console.log("Energy balances:");
console.table(balances);

console.log("Sharing transactions:");
console.table(transactions);

const totalAllocated = transactions.reduce(
  (sum, transaction) => sum + transaction.energyKwh,
  0
);

console.log("Total energy allocated:", totalAllocated, "kWh");
