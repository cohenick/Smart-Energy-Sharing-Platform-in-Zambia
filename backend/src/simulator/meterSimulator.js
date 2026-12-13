const BASE_HOUSEHOLDS = [
  {
    id: "HH001",
    name: "Household A",
    generationKwh: 12,
    consumptionKwh: 5
  },
  {
    id: "HH002",
    name: "Household B",
    generationKwh: 0,
    consumptionKwh: 6
  },
  {
    id: "HH003",
    name: "Household C",
    generationKwh: 0,
    consumptionKwh: 5
  },
  {
    id: "HH004",
    name: "Household D",
    generationKwh: 14,
    consumptionKwh: 4
  }
];

function generateReadings(scenario = "default") {
  const timestamp = new Date().toISOString();

  const allowedScenarios = [
    "default",
    "high-demand",
    "high-generation"
  ];

  if (!allowedScenarios.includes(scenario)) {
    throw new Error("Invalid simulation scenario");
  }

  return BASE_HOUSEHOLDS.map((household) => {
    // Small controlled variation: 90% to 110% of baseline.
    const generationFactor = 0.9 + Math.random() * 0.2;
    const consumptionFactor = 0.9 + Math.random() * 0.2;

    let generationKwh =
      household.generationKwh * generationFactor;

    let consumptionKwh =
      household.consumptionKwh * consumptionFactor;

    if (scenario === "high-demand") {
      consumptionKwh *= 1.2;
    } else if (scenario === "high-generation") {
      generationKwh *= 1.5;
    }

    return {
      householdId: household.id,
      householdName: household.name,
      generationKwh: Number(generationKwh.toFixed(2)),
      consumptionKwh: Number(consumptionKwh.toFixed(2)),
      timestamp
    };
  });
}

module.exports = {
  BASE_HOUSEHOLDS,
  generateReadings
};
