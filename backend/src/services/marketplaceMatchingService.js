
const mongoose = require("mongoose");
const EnergyListing = require("../models/EnergyListing");
const Transaction = require("../models/Transaction");

async function matchEnergyListings() {
  const session = await mongoose.startSession();

  try {
    let result = {
      matches: [],
      message: "No compatible energy listings were found."
    };

    await session.withTransaction(async () => {
      const offers = await EnergyListing.find({
        type: "offer",
        status: { $in: ["open", "partially-filled"] },
        remainingKwh: { $gt: 0 }
      })
        .sort({ createdAt: 1 })
        .session(session);

      const requests = await EnergyListing.find({
        type: "request",
        status: { $in: ["open", "partially-filled"] },
        remainingKwh: { $gt: 0 }
      })
        .sort({ createdAt: 1 })
        .session(session);

      const matches = [];

      for (const offer of offers) {
        for (const request of requests) {
          if (offer.remainingKwh <= 0) break;
          if (request.remainingKwh <= 0) continue;

          // A household cannot buy its own offered energy.
          if (offer.householdId === request.householdId) continue;

          // The seller's price must fit the buyer's price limit.
          if (offer.pricePerKwh > request.pricePerKwh) continue;

          const energyKwh = Number(
            Math.min(
              offer.remainingKwh,
              request.remainingKwh
            ).toFixed(2)
          );

          if (energyKwh <= 0) continue;

          const transactionId =
            `MKT-${new mongoose.Types.ObjectId().toString()}`;

          const transaction = {
            transactionId,
            type: "marketplace",
            supplierId: offer.householdId,
            supplierName: offer.householdName,
            recipientId: request.householdId,
            recipientName: request.householdName,
            offerListingId: offer._id,
            requestListingId: request._id,
            energyKwh,
            pricePerKwh: offer.pricePerKwh,
            totalPrice: Number(
              (energyKwh * offer.pricePerKwh).toFixed(2)
            ),
            status: "matched",
            timestamp: new Date()
          };

          await Transaction.create([transaction], { session });

          offer.remainingKwh = Number(
            (offer.remainingKwh - energyKwh).toFixed(2)
          );

          request.remainingKwh = Number(
            (request.remainingKwh - energyKwh).toFixed(2)
          );

          offer.status =
            offer.remainingKwh <= 0 ? "fulfilled" : "partially-filled";

          request.status =
            request.remainingKwh <= 0
              ? "fulfilled"
              : "partially-filled";

          matches.push(transaction);
        }
      }

      if (matches.length > 0) {
        await Promise.all([
          ...offers.map((offer) => offer.save({ session })),
          ...requests.map((request) => request.save({ session }))
        ]);
      }

      result = {
        matches,
        message:
          matches.length > 0
            ? `Successfully matched ${matches.length} marketplace transaction(s).`
            : "No compatible energy listings were found."
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}


async function executeSelectedMatch({
  offerListingId,
  requestListingId,
  energyKwh,
  confirm
}) {
  if (
  typeof energyKwh !== "number" ||
  !Number.isFinite(energyKwh) ||
  energyKwh <= 0
) {
  throw new Error(
    "A valid positive energy quantity is required."
  );
}
  if (confirm !== true) {
    throw new Error("Explicit confirmation is required.");
  }

  if (
    !mongoose.isValidObjectId(offerListingId) ||
    !mongoose.isValidObjectId(requestListingId)
  ) {
    throw new Error("Valid offer and request listing IDs are required.");
  }

  if (offerListingId === requestListingId) {
    throw new Error("The offer and request must be different listings.");
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const offer = await EnergyListing.findOne({
        _id: offerListingId,
        type: "offer",
        status: { $in: ["open", "partially-filled"] },
        remainingKwh: { $gt: 0 }
      }).session(session);

      const request = await EnergyListing.findOne({
        _id: requestListingId,
        type: "request",
        status: { $in: ["open", "partially-filled"] },
        remainingKwh: { $gt: 0 }
      }).session(session);

      if (!offer || !request) {
        throw new Error(
          "The selected offer or request is no longer available."
        );
      }

      if (offer.householdId === request.householdId) {
        throw new Error("A household cannot trade with itself.");
      }

      if (offer.pricePerKwh > request.pricePerKwh) {
        throw new Error(
          "The supplier's price exceeds the buyer's maximum price."
        );
      }

  const matchedEnergyKwh = Number(
    Math.min(
    energyKwh,
    offer.remainingKwh,
    request.remainingKwh
  ).toFixed(2)
);

      if (energyKwh <= 0) {
        throw new Error("No energy remains available to match.");
      }

      const transaction = {
        transactionId: `MKT-${new mongoose.Types.ObjectId()}`,
        type: "marketplace",
        supplierId: offer.householdId,
        supplierName: offer.householdName,
        recipientId: request.householdId,
        recipientName: request.householdName,
        offerListingId: offer._id,
        requestListingId: request._id,
        energyKwh,
        pricePerKwh: offer.pricePerKwh,
        totalPrice: Number(
          (energyKwh * offer.pricePerKwh).toFixed(2)
        ),
        status: "matched",
        timestamp: new Date()
      };

      await Transaction.create([transaction], { session });

      offer.remainingKwh = Number(
        (offer.remainingKwh - energyKwh).toFixed(2)
      );

      request.remainingKwh = Number(
        (request.remainingKwh - energyKwh).toFixed(2)
      );

      offer.status =
        offer.remainingKwh <= 0
          ? "fulfilled"
          : "partially-filled";

      request.status =
        request.remainingKwh <= 0
          ? "fulfilled"
          : "partially-filled";

      await offer.save({ session });
      await request.save({ session });

      result = {
        transaction,
        message: "Selected marketplace recommendation executed successfully."
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  matchEnergyListings,
  executeSelectedMatch
};
