
const mongoose = require("mongoose");

const energyTransferLockSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: "energy-transfer-lock"
    },
    revision: {
      type: Number,
      default: 0
    }
  },
  {
    versionKey: false
  }
);

module.exports = mongoose.model(
  "EnergyTransferLock",
  energyTransferLockSchema
);
