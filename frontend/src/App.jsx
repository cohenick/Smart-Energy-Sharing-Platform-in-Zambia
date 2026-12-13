import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
} from "chart.js";

import { Bar, Line } from "react-chartjs-2";
import { useCallback, useEffect, useState } from "react";
import "./App.css";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  Legend
);

const API = "http://localhost:5001/api";

async function getJSON(path) {
  const response = await fetch(`${API}${path}`);
  if (!response.ok) {
    throw new Error(`${path} returned HTTP ${response.status}`);
  }
  return response.json();
}

function number(value) {
  return Number(value ?? 0).toFixed(2);
}

export default function App() {
  const [households, setHouseholds] = useState([]);
  const [readings, setReadings] = useState([]);
  const [balances, setBalances] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [simulations, setSimulations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [scenario, setScenario] = useState("default");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  // Marketplace state
const [listings, setListings] = useState([]);
const [marketplaceLoading, setMarketplaceLoading] = useState(false);
const [marketplaceError, setMarketplaceError] = useState("");
const [marketplaceMessage, setMarketplaceMessage] = useState("");
const [selectedRecommendation, setSelectedRecommendation] =
  useState(null);

const [listingForm, setListingForm] = useState({
  householdId: "HH001",
  type: "offer",
  energyKwh: "",
  pricePerKwh: "",
});


  const refreshData = useCallback(async () => {
    setError("");

    try {
      
const [
  householdData,
  readingData,
  balanceData,
  transactionData,
  simulationData,
  listingData
] = await Promise.all([
  getJSON("/households"),
  getJSON("/readings"),
  getJSON("/energy/balances"),
  getJSON("/transactions"),
  getJSON("/simulations"),
  getJSON("/energy/listings")
]);

      setHouseholds(Array.isArray(householdData) ? householdData : []);
      setReadings(Array.isArray(readingData) ? readingData : []);
      setBalances(Array.isArray(balanceData) ? balanceData : []);
      setTransactions(
        Array.isArray(transactionData) ? transactionData : []
      );
      setSimulations(
        Array.isArray(simulationData) ? simulationData : []
);

setListings(
  Array.isArray(listingData)
    ? listingData
    : Array.isArray(listingData.listings)
    ? listingData.listings
    : []
);

    } catch (err) {
      setError(
        `${err.message}. Check that your backend is running on port 5001.`
      );
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  async function runSimulation() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API}/simulation/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Simulation failed");
      }

      await refreshData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }


async function acceptEnergyRecommendation(recommendation, supplier) {
  const energyKwh = Number(supplier.recommendedKwh);
  const pricePerKwh = 5;
  const totalPrice = Number((energyKwh * pricePerKwh).toFixed(2));

  // Step 1: Confirm the energy transfer details.
  const confirmed = window.confirm(
    `Confirm energy transfer?\n\n` +
    `Recipient: ${recommendation.buyerName}\n` +
    `Supplier: ${supplier.supplierName}\n` +
    `Energy: ${energyKwh.toFixed(2)} kWh\n` +
    `Price: ZMW ${pricePerKwh.toFixed(2)} per kWh\n` +
    `Total: ZMW ${totalPrice.toFixed(2)}\n` 
  );

  if (!confirmed) return;

  // Step 2: Choose a mobile-money provider.
  const providerInput = window.prompt(
    "Choose your mobile-money provider:\n\n" +
    "1. MTN Mobile Money\n" +
    "2. Airtel Money\n" +
    "3. Zamtel Kwacha\n\n" +
    "Enter 1, 2, or 3:"
  );

  if (providerInput === null) return;

  const providers = {
    "1": "MTN Mobile Money",
    "2": "Airtel Money",
    "3": "Zamtel Kwacha",
  };

  const provider = providers[providerInput.trim()];

  if (!provider) {
    window.alert("Invalid provider selection. Please try again.");
    return;
  }

  // Step 3: Collect and validate the mobile-money number.
  const mobileNumber = window.prompt(
    `Provider: ${provider}\n\n` +
    "Enter your mobile-money number:"
  );

  if (mobileNumber === null) return;

  const normalizedNumber = mobileNumber.replace(/[\s-]/g, "");

  // Accept common Zambian mobile-number formats.
  if (!/^(?:\+260|0)?[79]\d{8}$/.test(normalizedNumber)) {
    window.alert(
      "Please enter a valid Zambian mobile number, " +
      "for example 0971234567 or +260971234567."
    );
    return;
  }

  // Step 4: Simulate provider authorization.
  // Never request or collect a real mobile-money PIN.
  const authorization = window.confirm(
    `SIMULATED ${provider.toUpperCase()} AUTHORIZATION\n\n` +
    `Mobile number: ${normalizedNumber}\n` +
    `Amount: ZMW ${totalPrice.toFixed(2)}\n\n` +
    "In a real deployment, your provider would securely " +
    "request your PIN or approval.\n\n" +
    "For this demonstration, select OK to simulate successful " +
    "authorization. No real payment will occur."
  );

  if (!authorization) {
    window.alert("Payment cancelled. No energy was transferred.");
    return;
  }

  // Step 5: Record the confirmed simulated transfer.
  try {
    const response = await fetch(`${API}/energy/transfer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        supplierId: supplier.supplierId,
        recipientId: recommendation.buyerId,
        energyKwh,
        confirm: true,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Could not complete the energy transfer."
      );
    }

    await refreshData();

    window.alert(
      "SIMULATED PAYMENT SUCCESSFUL\n\n" +
      `Provider: ${provider}\n` +
      `Mobile number: ${normalizedNumber}\n` +
      `Energy recipient: ${recommendation.buyerName}\n` +
      `Energy supplier: ${supplier.supplierName}\n` +
      `Energy credited: ${energyKwh.toFixed(2)} kWh\n` +
      `Price: ZMW ${pricePerKwh.toFixed(2)} per kWh\n` +
      `Total: ZMW ${totalPrice.toFixed(2)}\n\n` +
      "The transfer has been recorded in the system."
    );
  } catch (error) {
    window.alert(
      error.message || "The energy transfer could not be completed."
    );
  }
}

async function acceptAllEnergyRecommendations(recommendation) {
  const suppliers = recommendation.suppliers || [];

  if (suppliers.length < 2) {
    window.alert("At least two suppliers are required.");
    return;
  }

  const transfers = suppliers.map((supplier) => ({
    supplierId: supplier.supplierId,
    energyKwh: Number(supplier.recommendedKwh),
    supplierName: supplier.supplierName,
  }));

  const pricePerKwh = 5;
  const totalEnergy = Number(
    transfers.reduce((sum, item) => sum + item.energyKwh, 0).toFixed(2)
  );
  const totalPrice = Number((totalEnergy * pricePerKwh).toFixed(2));

  const supplierDetails = transfers
    .map(
      (item) =>
        `${item.supplierName}: ${item.energyKwh.toFixed(2)} kWh`
    )
    .join("\n");

  const confirmed = window.confirm(
    `Confirm combined energy purchase?\n\n` +
      `Recipient: ${recommendation.buyerName}\n\n` +
      `${supplierDetails}\n\n` +
      `Total energy: ${totalEnergy.toFixed(2)} kWh\n` +
      `Price: ZMW ${pricePerKwh.toFixed(2)} per kWh\n` +
      `Total payment: ZMW ${totalPrice.toFixed(2)}`
  );

  if (!confirmed) return;

  const providerInput = window.prompt(
    "Choose your mobile-money provider:\n\n" +
      "1. MTN Mobile Money\n" +
      "2. Airtel Money\n" +
      "3. Zamtel Kwacha\n\n" +
      "Enter 1, 2, or 3:"
  );

  if (providerInput === null) return;

  const providers = {
    "1": "MTN Mobile Money",
    "2": "Airtel Money",
    "3": "Zamtel Kwacha",
  };

  const provider = providers[providerInput.trim()];

  if (!provider) {
    window.alert("Invalid provider selection. Please try again.");
    return;
  }

  const mobileNumber = window.prompt(
    `Provider: ${provider}\n\nEnter your mobile-money number:`
  );

  if (mobileNumber === null) return;

  const normalizedNumber = mobileNumber.replace(/[\s-]/g, "");

  if (!/^(?:\+260|0)?[79]\d{8}$/.test(normalizedNumber)) {
    window.alert(
      "Please enter a valid Zambian mobile number, " +
        "for example 0971234567 or +260971234567."
    );
    return;
  }

  const authorization = window.confirm(
    `SIMULATED ${provider.toUpperCase()} AUTHORIZATION\n\n` +
      `Mobile number: ${normalizedNumber}\n` +
      `Total amount: ZMW ${totalPrice.toFixed(2)}\n\n` +
      "Select OK to simulate successful authorization. " +
      "No real payment will occur."
  );

  if (!authorization) {
    window.alert("Payment cancelled. No energy was transferred.");
    return;
  }

  try {
    const response = await fetch(`${API}/energy/transfer/batch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipientId: recommendation.buyerId,
        transfers: transfers.map(({ supplierId, energyKwh }) => ({
          supplierId,
          energyKwh,
        })),
        confirm: true,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Could not complete the combined purchase."
      );
    }

    await refreshData();

    window.alert(
      "COMBINED SIMULATED PAYMENT SUCCESSFUL\n\n" +
        `Provider: ${provider}\n` +
        `Mobile number: ${normalizedNumber}\n` +
        `Recipient: ${recommendation.buyerName}\n` +
        `Energy credited: ${Number(result.totalEnergyKwh).toFixed(2)} kWh\n` +
        `Total payment: ZMW ${Number(result.totalPrice).toFixed(2)}\n\n` +
        "All transfers have been recorded."
    );
  } catch (error) {
    window.alert(
      error.message || "The combined purchase could not be completed."
    );
  }
}

async function loadListings() {
  setMarketplaceLoading(true);
  setMarketplaceError("");
  
  try {
    const data = await getJSON("/energy/listings");

    setListings(
      Array.isArray(data)
        ? data
        : Array.isArray(data.listings)
        ? data.listings
        : []
    );
  } catch (err) {
    setMarketplaceError(err.message);
  } finally {
    setMarketplaceLoading(false);
  }
}

async function deleteListing(listingId) {
  const confirmed = window.confirm(
    "Are you sure you want to delete this energy listing? This cannot be undone."
  );

  if (!confirmed) return;

  setMarketplaceLoading(true);
  setMarketplaceError("");
  setMarketplaceMessage("");

  try {
    const response = await fetch(
      `${API}/energy/listings/${listingId}`,
      { method: "DELETE" }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Could not delete the listing."
      );
    }

    setMarketplaceMessage("Energy listing deleted successfully.");

    await loadListings();
  } catch (err) {
    setMarketplaceError(err.message);
  } finally {
    setMarketplaceLoading(false);
  }
}


async function createListing(event) {
  event.preventDefault();
  setMarketplaceError("");
  setMarketplaceMessage("");

  const household = households.find(
    (item) =>
      (item.householdId ?? item.id) === listingForm.householdId
  );

  if (!household) {
    setMarketplaceError("Please select a valid household.");
    return;
  }

  const energyKwh = Number(listingForm.energyKwh);
  const pricePerKwh = Number(listingForm.pricePerKwh);

  if (
    !Number.isFinite(energyKwh) ||
    energyKwh <= 0 ||
    !Number.isFinite(pricePerKwh) ||
    pricePerKwh < 0
  ) {
    setMarketplaceError(
      "Enter a positive energy amount and a valid non-negative price."
    );
    return;
  }

  setMarketplaceLoading(true);

  try {
    const response = await fetch(`${API}/energy/listings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId: listingForm.householdId,
        householdName:
          household.name || household.householdName ||
          listingForm.householdId,
        type: listingForm.type,
        energyKwh,
        pricePerKwh,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Could not create listing.");
    }

    setMarketplaceMessage("Energy listing created successfully.");

    setListingForm((previous) => ({
      ...previous,
      energyKwh: "",
      pricePerKwh: "",
    }));

    await loadListings();
  } catch (err) {
    setMarketplaceError(err.message);
  } finally {
    setMarketplaceLoading(false);
  }
}

async function matchListings() {
  const confirmed = window.confirm(
    "Are you sure you want to match compatible marketplace listings? This may create transactions and update listing quantities."
  );

  if (!confirmed) return;

  setMarketplaceLoading(true);
  setMarketplaceError("");
  setMarketplaceMessage("");

  try {
    const response = await fetch(`${API}/energy/listings/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || result.error || "Energy matching failed."
      );
    }

    setMarketplaceMessage(
      result.message || "Marketplace matching completed."
    );

    await loadListings();
    await refreshData();
  } catch (err) {
    setMarketplaceError(err.message);
  } finally {
    setMarketplaceLoading(false);
  }
}

async function executeSelectedRecommendation() {
  if (!selectedRecommendation) {
    setMarketplaceError("Please select a supplier first.");
    return;
  }

  const confirmed = window.confirm(
    `Confirm this energy trade?\n\n` +
    `Buyer: ${selectedRecommendation.buyerName}\n` +
    `Supplier: ${selectedRecommendation.supplierName}\n` +
    `Energy: ${selectedRecommendation.energyKwh} kWh\n` +
    `Price: ZMW ${Number(
      selectedRecommendation.pricePerKwh
    ).toFixed(2)} per kWh\n` +
    `Estimated total: ZMW ${Number(
      selectedRecommendation.estimatedCost
    ).toFixed(2)}\n\n` +
    `This will create a marketplace transaction and update listing quantities.`
  );

  if (!confirmed) return;

  setMarketplaceLoading(true);
  setMarketplaceError("");
  setMarketplaceMessage("");

  try {
    const response = await fetch(
      `${API}/energy/listings/execute-selected`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          offerListingId: selectedRecommendation.listingId,
          requestListingId: selectedRecommendation.requestListingId,
          energyKwh: selectedRecommendation.energyKwh,
          confirm: true,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Selected recommendation execution failed."
      );
    }

    setMarketplaceMessage(
      result.message || "Selected recommendation executed successfully."
    );

    setSelectedRecommendation(null);

    await loadListings();
    await refreshData();
  } catch (err) {
    setMarketplaceError(err.message);
  } finally {
    setMarketplaceLoading(false);
  }
}

  const readingById = Object.fromEntries(
    readings.map((reading) => [reading.householdId, reading])
  );

  const balanceById = Object.fromEntries(
    balances.map((balance) => [
      balance.householdId ?? balance.id,
      balance,
    ])
  );

  const rows = households.map((household) => {
    const id = household.householdId ?? household.id;
    const reading = readingById[id] || {};
    const balance = balanceById[id] || {};

 const generation = Number(
  balance.generationKwh ?? reading.generationKwh ?? 0
);

const consumption = Number(
  balance.consumptionKwh ?? reading.consumptionKwh ?? 0
);

const net = Number(
  balance.balanceKwh ?? (generation - consumption)
);

    return {
      id,
      name: household.name || reading.householdName || id,
      generation,
      consumption,
      net,
      status:
        net > 0 ? "Surplus" : net < 0 ? "Deficit" : "Balanced",
    };
  });

const supplierRemaining = Object.fromEntries(
  rows.map((household) => [
    household.id,
    Math.max(0, Number(household.net) || 0),
  ])
);

const offerRemaining = Object.fromEntries(
  listings.map((listing) => [
    listing._id,
    Math.max(0, Number(listing.remainingKwh) || 0),
  ])
);

const eligibleOffers = rows
  .filter((household) => household.net > 0)
  .map((household) => ({
    listingId: null,
    supplierId: household.id,
    supplierName: household.name,
    pricePerKwh: null,
    availableKwh: Number(household.net.toFixed(2)),
  }))
  .sort((a, b) => b.availableKwh - a.availableKwh);

 const remainingSurplusByHousehold = new Map(
  rows
    .filter((household) => household.net > 0)
    .map((household) => [
      household.id,
      Number(household.net.toFixed(2)),
    ])
);

const deficitRecommendations = rows
  .filter((household) => household.net < 0)
  .map((buyer) => {
    const deficitKwh = Number(Math.abs(buyer.net).toFixed(2));
    let remainingDeficit = deficitKwh;
    const suppliers = [];

    const availableSuppliers = rows
      .filter(
        (household) =>
          household.net > 0 && household.id !== buyer.id
      )
      .sort((a, b) => b.net - a.net);

    for (const supplier of availableSuppliers) {
      if (remainingDeficit <= 0) break;

      const supplierCapacity =
        remainingSurplusByHousehold.get(supplier.id) ?? 0;

      const recommendedKwh = Number(
        Math.min(supplierCapacity, remainingDeficit).toFixed(2)
      );

      if (recommendedKwh <= 0) continue;

      const pricePerKwh = 5;
      const estimatedCost = Number(
        (recommendedKwh * pricePerKwh).toFixed(2)
      );

      suppliers.push({
        listingId: supplier.id,
        supplierId: supplier.id,
        supplierName: supplier.name,
        availableKwh: supplierCapacity,
        pricePerKwh,
        recommendedKwh,
        requestListingId: null,
        estimatedCost,
      });

      remainingSurplusByHousehold.set(
        supplier.id,
        Number((supplierCapacity - recommendedKwh).toFixed(2))
      );

      remainingDeficit = Number(
        Math.max(0, remainingDeficit - recommendedKwh).toFixed(2)
      );
    }

    return {
      buyerId: buyer.id,
      buyerName: buyer.name,
      requestListingId: null,
      deficitKwh,
      suppliers,
      uncoveredKwh: remainingDeficit,
      estimatedTotalCost: Number(
        suppliers
          .reduce((total, supplier) => total + supplier.estimatedCost, 0)
          .toFixed(2)
      ),
    };
  });

const filteredRows = rows
  .filter((row) => {
    const query = searchTerm.trim().toLowerCase();

    const matchesSearch =
      row.name.toLowerCase().includes(query) ||
      String(row.id).toLowerCase().includes(query);

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "surplus" && row.net > 0) ||
      (statusFilter === "deficit" && row.net < 0) ||
      (statusFilter === "balanced" && row.net === 0);

    return matchesSearch && matchesStatus;
  })
  .sort((a, b) => {
    if (sortBy === "generation") {
      return b.generation - a.generation;
    }

    if (sortBy === "consumption") {
      return b.consumption - a.consumption;
    }

    if (sortBy === "net") {
      return b.net - a.net;
    }

    return a.name.localeCompare(b.name);
  });

  const totalGeneration = rows.reduce((sum, row) => sum + row.generation, 0);
  const totalConsumption = rows.reduce(
    (sum, row) => sum + row.consumption,
    0
  );
  const surplusCount = rows.filter((row) => row.net > 0).length;
  const deficitCount = rows.filter((row) => row.net < 0).length;

  const chartData = { 
    labels: rows.map((row) => row.name),
    datasets: [
      {
        label: "Generation (kWh)",
        data: rows.map((row) => row.generation),
        backgroundColor: "#16866a",
        borderRadius: 5,
      },
      {
        label: "Consumption (kWh)",
        data: rows.map((row) => row.consumption),
        backgroundColor: "#e5a13d",
        borderRadius: 5,
      },
    ],
  };
const historyRows = [...simulations].reverse();

const historyChartData = {
  labels: historyRows.map((simulation) =>
    new Date(simulation.timestamp).toLocaleString()
  ),
  datasets: [
    {
      label: "Generation (kWh)",
      data: historyRows.map(
        (simulation) => simulation.totalGenerationKwh
      ),
      borderColor: "#16a34a",
      backgroundColor: "rgba(22, 163, 74, 0.12)",
      tension: 0.3,
    },
    {
      label: "Consumption (kWh)",
      data: historyRows.map(
        (simulation) => simulation.totalConsumptionKwh
      ),
      borderColor: "#2563eb",
      backgroundColor: "rgba(37, 99, 235, 0.12)",
      tension: 0.3,
    },
  ],
};

const historyChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "top",
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      title: {
        display: true,
        text: "Energy (kWh)",
      },
    },
  },
};

  return (
    <main className="dashboard">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">⚡</div>
          <div>
            <h1>GridShare</h1>
            <p>Community Energy Management</p>
          </div>
        </div>
        <span className="status-pill">
          <span className="status-dot" />
          Simulation environment
        </span>
      </header>

      <section className="welcome">
        <div>
          <p className="eyebrow">SMART ENERGY SHARING PLATFORM</p>
          <h2>Energy Dashboard</h2>
          <p className="subtitle">
            Monitor household energy and simulate peer-to-peer sharing.
          </p>
        </div>

        <div className="simulation-controls">
          <label htmlFor="scenario">Simulation Scenario</label>
          <select
            id="scenario"
            value={scenario}
            onChange={(event) => setScenario(event.target.value)}
          >
            <option value="default">Default</option>
            <option value="high-demand">High demand</option>
            <option value="high-generation">High generation</option>
          </select>
          <button onClick={runSimulation} disabled={loading}>
            {loading ? "Running..." : "▶ Run simulation"}
          </button>
        </div>
      </section>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      <section className="summary-grid">
        <article className="summary-card">
          <span className="card-label">Households</span>
          <strong>{households.length}</strong>
          <span className="card-note">Registered participants</span>
        </article>
        <article className="summary-card">
          <span className="card-label">Energy Generated</span>
          <strong>{number(totalGeneration)} <small>kWh</small></strong>
          <span className="card-note">Across listed households</span>
        </article>
        <article className="summary-card">
          <span className="card-label">Energy Consumed</span>
          <strong>{number(totalConsumption)} <small>kWh</small></strong>
          <span className="card-note">Across listed households</span>
        </article>
        <article className="summary-card">
          <span className="card-label">Surplus / Deficit</span>
          <strong>{surplusCount} / {deficitCount}</strong>
          <span className="card-note">Households in each category</span>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Generation vs Consumption</h3>
              <p>Household comparison in kilowatt-hours</p>
            </div>
          </div>
          {rows.length ? (
            <div className="chart-wrap">
              <Bar
                data={chartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: "bottom" },
                  },
                  scales: {
                    y: { beginAtZero: true, title: { display: true, text: "kWh" } },
                  },
                }}
              />
            </div>
          ) : (
            <p className="empty-state">
              No household data yet. Check the backend or run a simulation.
            </p>
          )}
        </article>

        <article className="panel">

<div className="household-controls">
  <input
    type="search"
    placeholder="Search household name or ID..."
    value={searchTerm}
    onChange={(event) => setSearchTerm(event.target.value)}
    aria-label="Search households"
  />

  <select
    value={statusFilter}
    onChange={(event) => setStatusFilter(event.target.value)}
    aria-label="Filter households by energy status"
  >
    <option value="all">All households</option>
    <option value="surplus">Surplus only</option>
    <option value="deficit">Deficit only</option>
    <option value="balanced">Balanced only</option>
  </select>

  <select
    value={sortBy}
    onChange={(event) => setSortBy(event.target.value)}
    aria-label="Sort households"
  >
    <option value="name">Sort by name</option>
    <option value="generation">Highest generation</option>
    <option value="consumption">Highest consumption</option>
    <option value="net">Highest net balance</option>
  </select>
</div>

          <div className="panel-heading">
            <div>
              <h3>Energy Allocation Overview</h3>
              <p>Current household balance</p>
            </div>
          </div>
          <div className="balance-list">
            {filteredRows.map((row) => (
              <div className="balance-row" key={row.id}>
                <div>
                  <strong>{row.name}</strong>
                  <p>{row.id}</p>
                </div>
                <div className="balance-value">
                  <strong>
                    {row.net > 0 ? "+" : ""}
                    {number(row.net)} kWh
                  </strong>
                  <span
                    className={`tag ${
                      row.net > 0
                        ? "tag-surplus"
                        : row.net < 0
                        ? "tag-deficit"
                        : "tag-balanced"
                    }`}
                  >
                    {row.status}
                  </span>
                </div>
              </div>
            ))}
            {!rows.length && (
              <p className="empty-state">No household balances to display.</p>
            )}
          </div>
        </article>
      </section>

<section className="panel recommendations-panel">
  <div className="panel-heading">
    <div>
      <h3>Automatic Supplier Recommendations</h3>
      <p>
        Automatic surplus-to-deficit matching at ZMW 5 per kWh
      </p>
    </div>
    <span className="count-badge">
      {deficitRecommendations.length} households need energy
    </span>
  </div>

  {deficitRecommendations.length === 0 ? (
    <p className="empty-state">
      No household deficits detected in the current simulation.
    </p>
  ) : (
    <div className="recommendations-list">
      {deficitRecommendations.map((recommendation) => (
        <article
          className="recommendation-card"
          key={recommendation.buyerId}
        >
          <div className="recommendation-header">
            <div>
              <h4>{recommendation.buyerName}</h4>
              <p>{recommendation.buyerId} needs additional energy</p>
            </div>

            <div className="deficit-value">
              −{number(recommendation.deficitKwh)} kWh
            </div>
          </div>

{recommendation.suppliers.length === 0 ? (
  <p className="empty-state">
    No suitable surplus households are currently available to cover this deficit.
  </p>
) : (
  <>
    <div className="table-scroll">
      <table>
        
<thead>
  <tr>
    <th>Supplier household</th>
    <th>Available surplus</th>
    <th>Recommended supply</th>
    <th>Estimated cost</th>
    <th>Remaining deficit after supply</th>
    <th>Action</th>
  </tr>
</thead>

        <tbody>
          {recommendation.suppliers.map((supplier, index) => (
            <tr key={`${recommendation.buyerId}-${supplier.supplierId}-${index}`}>
              <td>
                <strong>{supplier.supplierName}</strong>
                <div>{supplier.supplierId}</div>
              </td>
              <td>{number(supplier.availableKwh)} kWh</td>
         <td>{number(supplier.recommendedKwh)} kWh</td>

<td>
  ZMW {number(supplier.estimatedCost)}
</td>

<td>
  {number(
    Math.max(
      0,
      recommendation.deficitKwh -
        recommendation.suppliers
          .slice(0, index + 1)
          .reduce(
            (total, item) => total + item.recommendedKwh,
            0
          )
    )
  )} kWh
</td>
<td>
  <button
    type="button"
    onClick={() =>
      acceptEnergyRecommendation(recommendation, supplier)
    }
  >
    Accept &amp; Simulate Payment
  </button>
</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

{recommendation.suppliers.length >= 2 && (
  <>
    <div className="combined-purchase">
      <button
        type="button"
        onClick={() => acceptAllEnergyRecommendations(recommendation)}
      >
        Purchase from All {recommendation.suppliers.length} Suppliers
      </button>
    </div>

    <p className="combined-estimated-cost">
      Combined estimated cost: ZMW{" "}
      {number(recommendation.estimatedTotalCost)}
    </p>
  </>
)}


    <div className="recommendation-summary">
      <div>
        <span>Original deficit</span>
        <strong>{number(recommendation.deficitKwh)} kWh</strong>
      </div>

      <div>
        <span>Uncovered deficit</span>
        <strong
          className={
            recommendation.uncoveredKwh > 0
              ? "uncovered-warning"
              : "covered-value"
          }
        >
          {number(recommendation.uncoveredKwh)} kWh
        </strong>
      </div>
      <div>
  <span>Estimated total cost</span>
  <strong>
    ZMW {number(recommendation.estimatedTotalCost)}
  </strong>
</div>
    </div>

    {recommendation.uncoveredKwh > 0 && (
      <p className="uncovered-notice">
        The available household surplus cannot cover the entire deficit.
        Additional surplus energy is needed.
      </p>
    )}
  </>
)}
        </article>
      ))}
    </div>
  )}
</section>


{selectedRecommendation && (
  <section className="panel">
    <div className="panel-heading">
      <div>
        <h3>Selected Supplier</h3>
        <p>Review the proposed energy allocation</p>
      </div>
    </div>

    <p>
      <strong>Buyer:</strong>{" "}
      {selectedRecommendation.buyerName} (
      {selectedRecommendation.buyerId})
    </p>

    <p>
      <strong>Supplier:</strong>{" "}
      {selectedRecommendation.supplierName} (
      {selectedRecommendation.supplierId})
    </p>

    <p>
      <strong>Energy:</strong>{" "}
      {number(selectedRecommendation.energyKwh)} kWh
    </p>

    <p>
      <strong>Price per kWh:</strong> ZMW{" "}
      {number(selectedRecommendation.pricePerKwh)}
    </p>

    <p>
      <strong>Estimated cost:</strong> ZMW{" "}
      {number(selectedRecommendation.estimatedCost)}
    </p>

    <button
      type="button"
      onClick={() => setSelectedRecommendation(null)}
    >
      Clear selection
    </button>
  </section>
)}

<section className="panel transactions-panel">
  <div className="panel-heading">
    <div>
      <h3>Energy Sharing Transactions</h3>
      <p>History of simulated energy transfers and payments</p>
    </div>

    <span className="count-badge">
      {transactions.length} records
    </span>
  </div>

  <div className="table-wrapper">
    <table>
      <thead>
        <tr>
          <th>Transaction</th>
          <th>Type</th>
          <th>Supplier</th>
          <th>Recipient</th>
          <th>Energy</th>
          <th>Total cost</th>
          <th>Payment status</th>
          <th>Date</th>
        </tr>
      </thead>

      <tbody>
        {transactions.map((transaction, index) => (
          <tr key={transaction._id || transaction.id || index}>
            <td>
              {transaction.transactionId ||
                transaction._id ||
                transaction.id ||
                `TX-${index + 1}`}
            </td>

            <td>
              {transaction.type === "energy_credit"
                ? "Energy credit"
                : transaction.type || "Simulation"}
            </td>

            <td>
              {transaction.supplierName ||
                transaction.supplierId ||
                "—"}
            </td>

            <td>
              {transaction.recipientName ||
                transaction.recipientId ||
                "—"}
            </td>

            <td>
              {Number(
                transaction.energyKwh ??
                transaction.amountKwh ??
                transaction.kwh ??
                0
              ).toFixed(2)} kWh
            </td>

            <td>
              {transaction.totalPrice != null
                ? `ZMW ${Number(transaction.totalPrice).toFixed(2)}`
                : "—"}
            </td>

            <td>
              {transaction.paymentStatus === "paid"
                ? "Paid (simulated)"
                : transaction.status || "Recorded"}
            </td>

            <td>
              {transaction.createdAt
                ? new Date(transaction.createdAt).toLocaleString()
                : "—"}
            </td>
          </tr>
        ))}

        {transactions.length === 0 && (
          <tr>
            <td colSpan={8}>No transactions recorded yet.</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
</section>

<section className="panel transactions-panel">
  <div className="panel-heading">
    <div>
      <h3>Simulation History</h3>
      <p>Previously saved simulation results</p>
    </div>
    <span className="count-badge">
      {simulations.length} records
    </span>
  </div>

  {simulations.length > 0 ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Date and time</th>
            <th>Scenario</th>
            <th>Households</th>
            <th>Generation</th>
            <th>Consumption</th>
            <th>Transactions</th>
          </tr>
        </thead>

        <tbody>
          {simulations.map((simulation) => (
            <tr key={simulation._id}>
              <td>
                {simulation.timestamp
                  ? new Date(simulation.timestamp).toLocaleString()
                  : "—"}
              </td>
              <td>{simulation.scenario}</td>
              <td>{simulation.householdsProcessed}</td>
              <td>
                {number(simulation.totalGenerationKwh)} kWh
              </td>
              <td>
                {number(simulation.totalConsumptionKwh)} kWh
              </td>
              <td>{simulation.transactionsCreated}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="empty-state">
      No simulation history yet. Run a simulation to create a record.
    </p>
  )}
</section>
<section className="panel history-chart-panel">
  <div className="panel-heading">
    <div>
      <h2>Historical Energy Trends</h2>
      <p>Compare generation and consumption across simulation runs.</p>
    </div>
  </div>

  {historyRows.length >= 2 ? (
    <div className="history-chart-container">
      <Line
        data={historyChartData}
        options={historyChartOptions}
      />
    </div>
  ) : (
    <p className="empty-state">
      Run at least two simulations to display historical energy trends.
    </p>
  )}
</section>
      <footer>
        Smart Energy Sharing Platform · Academic simulation prototype
      </footer>
    </main>
  );
}
