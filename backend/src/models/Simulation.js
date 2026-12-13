
const mongoose = require("mongoose");

const simulationSchema = new mongoose.Schema(
  {
    scenario: {
      type: String,
      required: true,
      enum: ["default", "high-demand", "high-generation"]
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true
    },
    householdsProcessed: {
      type: Number,
      required: true,
      min: 0
    },
    totalGenerationKwh: {
      type: Number,
      required: true,
      min: 0
    },
    totalConsumptionKwh: {
      type: Number,
      required: true,
      min: 0
    },
    transactionsCreated: {
      type: Number,
      required: true,
      min: 0
    }
  },
  {
    versionKey: false
  }
);

module.exports = mongoose.model("Simulation", simulationSchema);
