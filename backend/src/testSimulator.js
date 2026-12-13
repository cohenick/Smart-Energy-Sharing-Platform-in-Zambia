
const { generateReadings } = require("./simulator/meterSimulator");

const readings = generateReadings();

console.table(readings);

console.log(`Total households: ${readings.length}`);

``