const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      required: false
    },

   type: {
  type: String,
  enum: [
    "simulation",
    "marketplace",
    "energy_credit"
  ],
  default: "simulation"
},

    supplierId: {
      type: String,
      required: false
    },

    supplierName: {
      type: String,
      required: false
    },

    recipientId: {
      type: String,
      required: false
    },

    recipientName: {
      type: String,
      required: false
    },

    energyKwh: {
      type: Number,
      required: false,
      min: 0
    },

    pricePerKwh: {
      type: Number,
      required: false,
      min: 0
    },

    totalPrice: {
      type: Number,
      required: false,
      min: 0
    },

    offerListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EnergyListing",
      required: false
    },

    requestListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EnergyListing",
      required: false
    },

 status: {
  type: String,
  default: "recorded"
},
simulationTimestamp: {
  type: Date,
  required: false
},
paymentStatus: {
  type: String,
  enum: ["pending", "paid", "not-applicable"],
  default: "not-applicable"
},

  },
  {
    timestamps: true,
    strict: false
  }
);

module.exports = mongoose.model(
  "Transaction",
  transactionSchema
);