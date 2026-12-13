
require("dotenv").config();

const express = require("express");
const cors = require("cors");

const {
  generateReadings,
  BASE_HOUSEHOLDS
} = require("./simulator/meterSimulator");

const {
  calculateBalances
} = require("./services/energyService");

const {
  allocateEnergy
} = require("./services/matchingService");

const app = express();

app.use(cors());
app.use(express.json());

// Temporary in-memory storage.
// Data will be lost when the server restarts.
let currentReadings = [];
let currentBalances = [];
let currentTransactions = [];

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/households", (_req, res) => {
  res.json(
    BASE_HOUSEHOLDS.map((h) => ({
      householdId: h.id,
      name: h.name
    }))
  );
});

app.get("/api/readings", (_req, res) => {
  res.json(currentReadings);
});

app.get("/api/energy/balances", (_req, res) => {
  res.json(currentBalances);
});

app.get("/api/transactions", (_req, res) => {
  res.json(currentTransactions);
});

app.post("/api/simulation/run", (req, res) => {
  try {
    const scenario = req.body?.scenario || "default";

    const readings = generateReadings(scenario);
    const balances = calculateBalances(readings);
    const transactions = allocateEnergy(balances);

    currentReadings = readings;
    currentBalances = balances;
    currentTransactions = [
      ...transactions,
      ...currentTransactions
    ].slice(0, 100);

    res.json({
      scenario,
      householdsProcessed: balances.length,
      transactionsCreated: transactions.length,
      balances,
      transactions
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5001;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Backend running at http://localhost:${PORT}`);
  });
}

module.exports = { app };
