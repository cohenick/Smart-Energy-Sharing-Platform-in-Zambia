
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const {
  generateReadings,
  BASE_HOUSEHOLDS
} = require("./simulator/meterSimulator");

const { calculateBalances } = require("./services/energyService");
const { allocateEnergy } = require("./services/matchingService");
const connectDB = require("./config/database");
const Reading = require("./models/Reading");
const Transaction = require("./models/Transaction");
const Simulation = require("./models/Simulation");
const EnergyListing = require("./models/EnergyListing");
const EnergyTransferLock = require("./models/EnergyTransferLock");
const {
  matchEnergyListings,
  executeSelectedMatch
} = require("./services/marketplaceMatchingService");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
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

// Return readings from the most recent simulation.
app.get("/api/readings", async (_req, res) => {
  try {
    const latest = await Reading.findOne()
      .sort({ timestamp: -1 })
      .lean();

    if (!latest) {
      return res.json([]);
    }

    const readings = await Reading.find({
      timestamp: latest.timestamp
    })
      .sort({ householdId: 1 })
      .lean();

    res.json(readings);
  } catch (error) {
    console.error("Could not retrieve readings:", error);
    res.status(500).json({ error: "Could not retrieve readings" });
  }
});

// Recalculate balances from the latest saved readings.
app.get("/api/energy/balances", async (_req, res) => {
  try {
    const latest = await Reading.findOne()
      .sort({ timestamp: -1 })
      .lean();

    if (!latest) {
      return res.json([]);
    }

    const readings = await Reading.find({
      timestamp: latest.timestamp
    })
      .sort({ householdId: 1 })
      .lean();

   const balances = calculateBalances(readings);

const transfers = await Transaction.find({
  type: "energy_credit",
  simulationTimestamp: latest.timestamp,
  paymentStatus: "paid"
}).lean();

const adjustedBalances = balances.map((household) => {
  let balanceKwh = household.balanceKwh;

  for (const transfer of transfers) {
    if (transfer.supplierId === household.householdId) {
      balanceKwh -= transfer.energyKwh;
    }

    if (transfer.recipientId === household.householdId) {
      balanceKwh += transfer.energyKwh;
    }
  }

  balanceKwh = Number(balanceKwh.toFixed(2));

  return {
    ...household,
    balanceKwh,
    surplusKwh: Number(Math.max(0, balanceKwh).toFixed(2)),
    deficitKwh: Number(Math.max(0, -balanceKwh).toFixed(2)),
    status:
      balanceKwh > 0
        ? "surplus"
        : balanceKwh < 0
          ? "deficit"
          : "balanced"
  };
});

res.json(adjustedBalances);

  } catch (error) {
    console.error("Could not retrieve balances:", error);
    res.status(500).json({ error: "Could not retrieve balances" });
  }
});


app.post("/api/energy/transfer", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const { supplierId, recipientId, energyKwh, confirm } = req.body;

    if (confirm !== true) {
      return res.status(400).json({
        success: false,
        message: "Please confirm the simulated payment."
      });
    }

    if (
      !supplierId ||
      !recipientId ||
      supplierId === recipientId ||
      !Number.isFinite(energyKwh) ||
      energyKwh <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide valid supplier, recipient, and energy amount."
      });
    }

    let transaction;
    let pricePerKwh = 5;
    let totalPrice = 0;

    await session.withTransaction(async () => {
      // Acquire the same lock used by combined transfers.
      const lockResult = await EnergyTransferLock.updateOne(
        { _id: "energy-transfer-lock" },
        { $inc: { revision: 1 } },
        { session }
      );

      if (lockResult.matchedCount !== 1) {
        throw new Error("Energy transfer lock is missing.");
      }

      const latest = await Reading.findOne()
        .sort({ timestamp: -1 })
        .session(session)
        .lean();

      if (!latest) {
        throw new Error("No simulation readings are available.");
      }

      const readings = await Reading.find({
        timestamp: latest.timestamp
      })
        .sort({ householdId: 1 })
        .session(session)
        .lean();

      const balances = calculateBalances(readings);

      const supplier = balances.find(
        household => household.householdId === supplierId
      );

      const recipient = balances.find(
        household => household.householdId === recipientId
      );

      if (!supplier || !recipient) {
        throw new Error(
          "Supplier or recipient was not found in the latest simulation."
        );
      }

      const transfers = await Transaction.find({
        type: "energy_credit",
        simulationTimestamp: latest.timestamp,
        paymentStatus: "paid"
      })
        .session(session)
        .lean();

      const effectiveBalance = household => {
        let balance = household.balanceKwh;

        for (const transfer of transfers) {
          if (transfer.supplierId === household.householdId) {
            balance -= transfer.energyKwh;
          }

          if (transfer.recipientId === household.householdId) {
            balance += transfer.energyKwh;
          }
        }

        return Number(balance.toFixed(2));
      };

      const supplierBalance = effectiveBalance(supplier);
      const recipientBalance = effectiveBalance(recipient);
      const amount = Number(Number(energyKwh).toFixed(2));

      if (amount <= 0) {
        throw new Error("The energy amount must be at least 0.01 kWh.");
      }

      if (supplierBalance <= 0 || amount > supplierBalance + 0.000001) {
        throw new Error(
          `The supplier does not have enough available surplus. Available: ${Math.max(0, supplierBalance)} kWh.`
        );
      }

      if (
        recipientBalance >= 0 ||
        amount > -recipientBalance + 0.000001
      ) {
        throw new Error(
          `The transfer exceeds the recipient's current deficit. Remaining deficit: ${Math.max(0, -recipientBalance)} kWh.`
        );
      }

      pricePerKwh = 5;
      totalPrice = Number((amount * pricePerKwh).toFixed(2));

      const documents = await Transaction.create(
        [{
          transactionId: `EN-${new mongoose.Types.ObjectId()}`,
          type: "energy_credit",
          supplierId: supplier.householdId,
          supplierName: supplier.householdName,
          recipientId: recipient.householdId,
          recipientName: recipient.householdName,
          energyKwh: amount,
          pricePerKwh,
          totalPrice,
          status: "recorded",
          simulationTimestamp: latest.timestamp,
          paymentStatus: "paid"
        }],
        { session }
      );

      transaction = documents[0];
    });

    return res.status(201).json({
      success: true,
      message: "Simulated payment confirmed and energy transfer recorded.",
      transaction,
      pricePerKwh,
      totalPrice
    });
  } catch (error) {
    console.error("Energy transfer failed:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Could not complete the energy transfer."
    });
  } finally {
    await session.endSession();
  }
});



app.post("/api/energy/transfer/batch", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const { recipientId, transfers, confirm } = req.body;

    if (confirm !== true) {
      return res.status(400).json({
        success: false,
        message: "Please confirm the simulated payment."
      });
    }

    if (
      !recipientId ||
      !Array.isArray(transfers) ||
      transfers.length < 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide a recipient and at least two supplier transfers."
      });
    }

    const supplierIds = transfers.map((item) => item.supplierId);

    if (
      supplierIds.some((id) => !id) ||
      new Set(supplierIds).size !== supplierIds.length ||
      supplierIds.includes(recipientId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Supplier IDs must be unique and different from the recipient."
      });
    }

    const normalizedTransfers = transfers.map((item) => ({
      supplierId: item.supplierId,
      energyKwh: Number(item.energyKwh)
    }));

    if (
      normalizedTransfers.some(
        (item) =>
          !Number.isFinite(item.energyKwh) ||
          item.energyKwh <= 0
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Every supplier must have a valid positive energy amount."
      });
    }

    let createdTransactions = [];
    let totalPrice = 0;

await session.withTransaction(async () => {
  // Acquire the shared lock before checking energy balances.
  const lockResult = await EnergyTransferLock.updateOne(
    { _id: "energy-transfer-lock" },
    { $inc: { revision: 1 } },
    { session }
  );

  if (lockResult.matchedCount !== 1) {
    throw new Error(
      "Energy transfer lock is missing. Restart the backend and try again."
    );
  }

  const latest = await Reading.findOne()
        .sort({ timestamp: -1 })
        .session(session)
        .lean();

      if (!latest) {
        throw new Error("No simulation readings are available.");
      }

      const readings = await Reading.find({
        timestamp: latest.timestamp
      })
        .sort({ householdId: 1 })
        .session(session)
        .lean();

      const balances = calculateBalances(readings);

      const recipient = balances.find(
        (household) => household.householdId === recipientId
      );

      const suppliers = normalizedTransfers.map((item) => {
        const household = balances.find(
          (balance) => balance.householdId === item.supplierId
        );

        if (!household) {
          throw new Error(
            `Supplier ${item.supplierId} was not found in the latest simulation.`
          );
        }

        return {
          ...item,
          household
        };
      });

      if (!recipient) {
        throw new Error(
          "Recipient was not found in the latest simulation."
        );
      }

      const previousTransfers = await Transaction.find({
        type: "energy_credit",
        simulationTimestamp: latest.timestamp,
        paymentStatus: "paid"
      })
        .session(session)
        .lean();

      const effectiveBalance = (household) => {
        let balance = household.balanceKwh;

        for (const transfer of previousTransfers) {
          if (transfer.supplierId === household.householdId) {
            balance -= transfer.energyKwh;
          }

          if (transfer.recipientId === household.householdId) {
            balance += transfer.energyKwh;
          }
        }

        return Number(balance.toFixed(2));
      };

      const recipientBalance = effectiveBalance(recipient);
      const totalEnergy = Number(
        normalizedTransfers
          .reduce((sum, item) => sum + item.energyKwh, 0)
          .toFixed(2)
      );

      if (recipientBalance >= 0) {
        throw new Error(
          "The recipient no longer has an energy deficit."
        );
      }

      if (totalEnergy > -recipientBalance + 0.000001) {
        throw new Error(
          "The combined transfer exceeds the recipient's remaining deficit."
        );
      }

      for (const supplier of suppliers) {
        const available = effectiveBalance(supplier.household);

        if (available <= 0) {
          throw new Error(
            `${supplier.household.householdName} no longer has available surplus.`
          );
        }

        if (supplier.energyKwh > available + 0.000001) {
          throw new Error(
            `${supplier.household.householdName} does not have enough available surplus.`
          );
        }
      }

      const pricePerKwh = 5;

      const transactionDocuments = suppliers.map((supplier) => ({
        transactionId: `EN-${new mongoose.Types.ObjectId()}`,
        type: "energy_credit",
        supplierId: supplier.household.householdId,
        supplierName: supplier.household.householdName,
        recipientId: recipient.householdId,
        recipientName: recipient.householdName,
        energyKwh: Number(supplier.energyKwh.toFixed(2)),
        pricePerKwh,
        totalPrice: Number(
          (supplier.energyKwh * pricePerKwh).toFixed(2)
        ),
        status: "recorded",
        simulationTimestamp: latest.timestamp,
        paymentStatus: "paid"
      }));

      createdTransactions = await Transaction.create(
        transactionDocuments,
        { session, ordered: true }
      );

      totalPrice = Number(
        createdTransactions
          .reduce((sum, item) => sum + item.totalPrice, 0)
          .toFixed(2)
      );
    });

    return res.status(201).json({
      success: true,
      message: "Combined simulated payment completed and all transfers recorded.",
      transactions: createdTransactions,
      totalEnergyKwh: Number(
        createdTransactions
          .reduce((sum, item) => sum + item.energyKwh, 0)
          .toFixed(2)
      ),
      pricePerKwh: 5,
      totalPrice
    });
  } catch (error) {
    console.error("Combined energy transfer failed:", error);

    return res.status(400).json({
      success: false,
      message:
        error.message || "Could not complete the combined energy transfer."
    });
  } finally {
    await session.endSession();
  }
});


// Return saved transactions, newest first.
app.get("/api/transactions", async (_req, res) => {
  try {
    const transactions = await Transaction.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json(transactions);
  } catch (error) {
    console.error("Could not retrieve transactions:", error);
    res.status(500).json({ error: "Could not retrieve transactions" });
  }
});

// Return saved simulation history.
app.get("/api/simulations", async (_req, res) => {
  try {
    const simulations = await Simulation.find()
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    res.json(simulations);
  } catch (error) {
    console.error("Could not retrieve simulations:", error);

    res.status(500).json({
      error: "Could not retrieve simulations"
    });
  }
});

// Run the simulation and save its results.
app.post("/api/simulation/run", async (req, res) => {
  try {
    const scenario = req.body?.scenario || "default";

    const allowedScenarios = [
      "default",
      "high-demand",
      "high-generation"
    ];

    // Validate the scenario before running the simulation.
    if (!allowedScenarios.includes(scenario)) {
      return res.status(400).json({
        success: false,
        message: "Invalid simulation scenario",
        allowedScenarios
      });
    }

    const readings = generateReadings(scenario);
    const balances = calculateBalances(readings);
    const transactions = allocateEnergy(balances);

    await Reading.insertMany(readings);

    if (transactions.length > 0) {
      await Transaction.insertMany(transactions);
    }

    const totalGenerationKwh = readings.reduce(
      (total, reading) => total + reading.generationKwh,
      0
    );

    const totalConsumptionKwh = readings.reduce(
      (total, reading) => total + reading.consumptionKwh,
      0
    );

    const savedSimulation = await Simulation.create({
      scenario,
      timestamp: new Date(),
      householdsProcessed: balances.length,
      totalGenerationKwh,
      totalConsumptionKwh,
      transactionsCreated: transactions.length
    });

    return res.json({
      scenario,
      householdsProcessed: balances.length,
      transactionsCreated: transactions.length,
      balances,
      transactions,
      simulationId: savedSimulation._id,
      totalGenerationKwh: savedSimulation.totalGenerationKwh,
      totalConsumptionKwh: savedSimulation.totalConsumptionKwh
    });
  } catch (error) {
    console.error("Simulation or database save failed:", error);

    return res.status(500).json({
      error: "Simulation or database save failed",
      details: error.message
    });
  }
});

// Create an energy offer or request.
app.post("/api/energy/listings", async (req, res) => {
  try {
    const {
      householdId,
      householdName,
      type,
      energyKwh,
      pricePerKwh
    } = req.body || {};

    if (
      typeof householdId !== "string" ||
      !householdId.trim() ||
      typeof householdName !== "string" ||
      !householdName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid household ID and name are required."
      });
    }

    if (!["offer", "request"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Type must be "offer" or "request".'
      });
    }

    if (
      typeof energyKwh !== "number" ||
      !Number.isFinite(energyKwh) ||
      energyKwh <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Energy must be a positive number in kWh."
      });
    }

    if (
      typeof pricePerKwh !== "number" ||
      !Number.isFinite(pricePerKwh) ||
      pricePerKwh < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Price must be a non-negative number in ZMW per kWh."
      });
    }

    const listing = await EnergyListing.create({
      householdId: householdId.trim(),
      householdName: householdName.trim(),
      type,
      energyKwh,
      pricePerKwh,
      remainingKwh: energyKwh
    });

    return res.status(201).json({
      success: true,
      message: "Energy listing created successfully.",
      listing
    });
  } catch (error) {
    console.error("Could not create energy listing:", error);

    return res.status(500).json({
      success: false,
      message: "Could not create energy listing."
    });
  }
});

// Retrieve available energy offers and requests.
app.get("/api/energy/listings", async (req, res) => {
  try {
    const { type, status } = req.query;
    const filter = {};

    if (type !== undefined) {
      if (!["offer", "request"].includes(type)) {
        return res.status(400).json({
          success: false,
          message: 'Type must be "offer" or "request".'
        });
        
      }

      filter.type = type;
    }

    if (status !== undefined) {
      if (
        !["open", "partially-filled", "fulfilled", "cancelled"]
          .includes(status)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid listing status."
        });
      }

      filter.status = status;
    } else {
      filter.status = { $in: ["open", "partially-filled"] };
    }

    const listings = await EnergyListing.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.json({
      success: true,
      count: listings.length,
      listings
    });
  } catch (error) {
    console.error("Could not retrieve energy listings:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve energy listings."
    });
  }
});

app.post("/api/energy/listings/match", async (req, res) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message:
          "Matching not started. Send { confirm: true } to confirm marketplace matching."
      });
    }

    const result = await matchEnergyListings();

    return res.status(200).json({
      success: true,
      message: result.message,
      matchCount: result.matches.length,
      matches: result.matches
    });
  } catch (error) {
    console.error("Marketplace matching failed:", error);

    return res.status(500).json({
      success: false,
      message: "Marketplace matching failed.",
      error: error.message
    });
  }
});

app.post("/api/energy/listings/execute-selected", async (req, res) => {
  try {
    const {
  offerListingId,
  requestListingId,
  energyKwh,
  confirm
} = req.body || {};

    if (confirm !== true) {
      return res.status(400).json({
        success: false,
        message: "Explicit confirmation is required."
      });
    }

    if (!offerListingId || !requestListingId) {
      return res.status(400).json({
        success: false,
        message: "Offer and request listing IDs are required."
      });
    }

    const result = await executeSelectedMatch({
  offerListingId,
  requestListingId,
  energyKwh,
  confirm
});

    return res.status(200).json({
      success: true,
      message: result.message,
      transaction: result.transaction
    });
  } catch (error) {
    console.error("Selected marketplace match failed:", error);

    const clientErrors = [
      "Valid offer and request listing IDs are required.",
      "The selected offer or request is no longer available.",
      "A household cannot trade with itself.",
      "The supplier's price exceeds the buyer's maximum price.",
      "No energy remains available to match.",
      "Explicit confirmation is required.",
      "A valid positive energy quantity is required."
    ];

    const status = clientErrors.includes(error.message) ? 400 : 500;

    return res.status(status).json({
      success: false,
      message: error.message || "Selected marketplace matching failed."
    });
  }
});

// Only connect and listen when this file is run directly.
// Importing the app for tests will not start a server.
if (require.main === module) {
  connectDB()
    .then(async() => {
            await EnergyTransferLock.updateOne(
        { _id: "energy-transfer-lock" },
        { $setOnInsert: { revision: 0 } },
        { upsert: true }
      );
      const PORT = process.env.PORT || 5001;

      app.listen(PORT, () => {
        console.log(`Backend running at http://localhost:${PORT}`);
      });
    })
    .catch((error) => {
      console.error("MongoDB connection failed:", error.message);
      process.exit(1);
    });


app.delete("/api/energy/listings/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid listing ID.",
      });
    }

    const listing = await EnergyListing.findByIdAndDelete(id);

    if (!listing) {
      return res.status(404).json({
        success: false,
        error: "Energy listing not found.",
      });
    }

    return res.json({
      success: true,
      message: "Energy listing deleted successfully.",
      deletedListingId: id,
    });
  } catch (err) {
    console.error("Delete energy listing error:", err);

    return res.status(500).json({
      success: false,
      error: "Failed to delete energy listing.",
    });
  }
});

}  

module.exports = { app };