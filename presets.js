/**
 * RoofWell — School Rainwater & WASH Resilience Planner
 * Presets, Deterministic Climatology Generator & Hydrological Modeling Engine
 * 
 * SDG 6 (Clean Water & Sanitation) | SDG 4 (Quality Education) | SDG 13 (Climate Action)
 * 100% Deterministic, Zero Paid APIs, Offline-First.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RoofWellHydrology = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Standard non-leap year days per month (Jan=0 .. Dec=11)
  const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const MONTH_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  // Literature Runoff Coefficients (C_r)
  // Sources: Texas Manual on Rainwater Harvesting; BIS 15797:2008; WHO/UNICEF WASH
  const RUNOFF_COEFFICIENTS = {
    metal: 0.85,     // Corrugated GI / corrugated aluminum sheet
    concrete: 0.80,  // Reinforced cement concrete (RCC) flat roof
    tile: 0.75,      // Clay / ceramic / terracotta roof tiles
    gravel: 0.60     // Built-up gravel / rough asphalt / flat tarred
  };

  // 4 Verified Global School Presets
  const PRESETS = {
    jaipur: {
      id: 'jaipur',
      name: 'Jaipur Govt. School, India',
      region: 'Rajasthan, India',
      climate: 'Semi-Arid Monsoon',
      lat: 26.9124,
      lon: 75.7873,
      roofArea: 400,
      roofType: 'metal',
      students: 250,
      demandPerPerson: 5,
      tankCapacity: 25000,
      schoolDaysPerWeek: 6,
      breakMonth: 5, // May (monsoon break/summer recess in Rajasthan)
      monthlyMm: [7, 11, 4, 4, 15, 58, 205, 220, 88, 16, 4, 5],
      wetDays: [1, 1, 1, 1, 2, 5, 13, 14, 7, 2, 1, 1],
      description: 'Severe dry-season stress with concentrated July–August monsoon rainfall. High overflow risk without properly sized cistern.'
    },
    capetown: {
      id: 'capetown',
      name: 'Cape Town Primary, South Africa',
      region: 'Western Cape, South Africa',
      climate: 'Mediterranean / Winter Rainfall',
      lat: -33.9249,
      lon: 18.4241,
      roofArea: 550,
      roofType: 'metal',
      students: 320,
      demandPerPerson: 5,
      tankCapacity: 35000,
      schoolDaysPerWeek: 5,
      breakMonth: 12, // December (Southern Hemisphere summer holidays)
      monthlyMm: [15, 17, 20, 41, 69, 93, 82, 77, 40, 30, 14, 17],
      wetDays: [3, 3, 4, 6, 9, 11, 10, 10, 7, 5, 3, 3],
      description: 'Post-"Day Zero" resilience planning. Winter rains recharge storage before prolonged dry, hot summer school terms.'
    },
    nairobi: {
      id: 'nairobi',
      name: 'Nairobi Community School, Kenya',
      region: 'Nairobi, Kenya',
      climate: 'Subtropical Highland / Bimodal Rain',
      lat: -1.2921,
      lon: 36.8219,
      roofArea: 350,
      roofType: 'metal',
      students: 220,
      demandPerPerson: 5,
      tankCapacity: 20000,
      schoolDaysPerWeek: 5,
      breakMonth: 8, // August school holidays
      monthlyMm: [42, 48, 92, 210, 170, 40, 18, 24, 28, 56, 135, 90],
      wetDays: [5, 5, 9, 16, 14, 6, 4, 4, 5, 8, 14, 9],
      description: 'Two distinct wet seasons ("Long Rains" March–May and "Short Rains" Oct–Dec) enabling steady year-round cistern replenishment.'
    },
    lima: {
      id: 'lima',
      name: 'Lima Coastal School, Peru',
      region: 'Coastal Desert, Peru',
      climate: 'Hyper-Arid Reality Check',
      lat: -12.0464,
      lon: -77.0428,
      roofArea: 450,
      roofType: 'concrete',
      students: 200,
      demandPerPerson: 4,
      tankCapacity: 15000,
      schoolDaysPerWeek: 5,
      breakMonth: 1, // January summer vacation
      monthlyMm: [1, 1, 1, 0, 1, 2, 3, 3, 2, 1, 1, 1],
      wetDays: [1, 1, 1, 0, 1, 2, 3, 3, 2, 1, 1, 1],
      description: 'Hyper-arid coastal fog desert (<20 mm/yr). Honest engineering test: demonstrates that rainwater alone is not viable here.'
    }
  };

  /**
   * Mulberry32 Seeded Pseudo-Random Number Generator
   * Generates deterministic, repeatable numbers in [0, 1) based on a string or numeric seed.
   */
  function createPrng(seedInput) {
    const str = String(seedInput);
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let seed = (h >>> 0);
    return function prng() {
      let t = (seed += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Expands 12-month climatology and wet day frequencies into an exact 365-day array.
   * Total daily rainfall in each month matches the climatology monthlyMm exactly.
   */
  function generateDeterministicDailyRain(monthlyMm, wetDays, seedStr) {
    const prng = createPrng(seedStr || 'roofwell-seed-default');
    const dailyRain = new Array(365).fill(0);
    const dates = [];

    let dayOffset = 0;
    for (let m = 0; m < 12; m++) {
      const numDays = DAYS_PER_MONTH[m];
      const targetMm = Math.max(0, Number(monthlyMm[m]) || 0);
      const targetWetDays = Math.min(numDays, Math.max(0, Math.round(wetDays[m] || 0)));

      // Fill dates array: 2025-01-01 to 2025-12-31 (calendar non-leap baseline)
      for (let d = 1; d <= numDays; d++) {
        const mmStr = String(m + 1).padStart(2, '0');
        const ddStr = String(d).padStart(2, '0');
        dates.push(`2025-${mmStr}-${ddStr}`);
      }

      if (targetMm <= 0.05 || targetWetDays === 0) {
        dayOffset += numDays;
        continue;
      }

      // Pick distinct wet days in month using Fisher-Yates shuffle
      const dayIndices = [];
      for (let i = 0; i < numDays; i++) {
        dayIndices.push(i);
      }
      for (let i = dayIndices.length - 1; i > 0; i--) {
        const j = Math.floor(prng() * (i + 1));
        const temp = dayIndices[i];
        dayIndices[i] = dayIndices[j];
        dayIndices[j] = temp;
      }
      const chosenDays = dayIndices.slice(0, targetWetDays).sort((a, b) => a - b);

      // Generate skewed weights for realistic storm events (monsoonal bursts)
      const weights = chosenDays.map(() => 0.3 + prng() * 0.7);
      if (weights.length > 2) {
        // Boost 1-2 storm days for typical monsoonal concentration
        const peakIdx = Math.floor(prng() * weights.length);
        weights[peakIdx] += 1.2;
      }
      const sumWeight = weights.reduce((acc, w) => acc + w, 0);

      // Distribute targetMm with 1-decimal precision
      let distributedSum = 0;
      const distributed = [];
      for (let i = 0; i < weights.length; i++) {
        const amount = Math.round((weights[i] / sumWeight) * targetMm * 10) / 10;
        distributed.push(amount);
        distributedSum += amount;
      }

      // Adjust rounding residual on the wettest day so monthly sum equals targetMm exactly
      const residual = Math.round((targetMm - distributedSum) * 10) / 10;
      let maxIdx = 0;
      for (let i = 1; i < distributed.length; i++) {
        if (distributed[i] > distributed[maxIdx]) maxIdx = i;
      }
      distributed[maxIdx] = Math.max(0, Math.round((distributed[maxIdx] + residual) * 10) / 10);

      // Place into 365-day array
      for (let i = 0; i < chosenDays.length; i++) {
        dailyRain[dayOffset + chosenDays[i]] = distributed[i];
      }

      dayOffset += numDays;
    }

    return { dailyRain, dates };
  }

  /**
   * Pre-generates daily rainfall arrays for all 4 presets.
   */
  const PRESET_DAILY_DATA = {};
  Object.keys(PRESETS).forEach((key) => {
    const p = PRESETS[key];
    PRESET_DAILY_DATA[key] = generateDeterministicDailyRain(
      p.monthlyMm,
      p.wetDays,
      `roofwell-${p.id}-${p.lat}-${p.lon}`
    );
  });

  /**
   * Calculates Haversine distance in km between two lat/lon points.
   */
  function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Finds the nearest preset to any arbitrary coordinates.
   */
  function findNearestPreset(lat, lon) {
    let nearest = PRESETS.jaipur;
    let minDist = Infinity;
    Object.keys(PRESETS).forEach((k) => {
      const p = PRESETS[k];
      const dist = haversineDistance(lat, lon, p.lat, p.lon);
      if (dist < minDist) {
        minDist = dist;
        nearest = p;
      }
    });
    return { preset: nearest, distanceKm: Math.round(minDist) };
  }

  /**
   * Pure Hydrological Mass-Balance Engine
   * 
   * Simulates daily roof catchment, first-flush diversion, storage inflow,
   * overflow, school WASH consumption, and shortage over 365 days.
   */
  function runHydrologicalSimulation(inputs, dailyRain, dates) {
    // Sanitize and guard inputs
    const roofArea = Math.max(10, Math.min(10000, Number(inputs.roofArea) || 400));
    const runoffCoeff = RUNOFF_COEFFICIENTS[inputs.roofType] || 0.85;
    const firstFlushMm = Math.max(0, Math.min(5, Number(inputs.firstFlushMm) || 0));
    const students = Math.max(1, Math.min(5000, Number(inputs.students) || 250));
    const demandPerPerson = Math.max(0.5, Math.min(50, Number(inputs.demandPerPerson) || 5));
    const schoolDaysPerWeek = Number(inputs.schoolDaysPerWeek) === 5 ? 5 : 6;
    const breakMonth = Number(inputs.breakMonth) || 0; // 0 = None, 1..12
    const tankCapacity = Math.max(500, Math.min(500000, Number(inputs.tankCapacity) || 25000));
    const conservationOn = Boolean(inputs.conservationOn);
    const droughtReduction = Math.max(0, Math.min(0.9, Number(inputs.droughtReduction) || 0));
    const steadyStateStart = inputs.steadyStateStart !== false;

    const nDays = Math.min(365, dailyRain ? dailyRain.length : 0);
    if (nDays === 0) {
      return getEmptySimulationResult(tankCapacity);
    }

    const demandFactor = conservationOn ? 0.85 : 1.0;
    const baselineDailyDemand = students * demandPerPerson * demandFactor;

    // Helper: inspect day date/calendar properties
    function getDayMeta(t) {
      if (dates && dates[t]) {
        const parts = dates[t].split('-');
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10); // 1..12
        const d = parseInt(parts[2], 10);
        const dateObj = new Date(Date.UTC(y, m - 1, d));
        const dayOfWeek = dateObj.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
        return { month: m, dayOfWeek };
      }
      // Fallback: non-leap year calendar mapping (Jan 1 = Wednesday for 2025)
      let mIdx = 0;
      let daySum = 0;
      for (let m = 0; m < 12; m++) {
        if (t < daySum + DAYS_PER_MONTH[m]) {
          mIdx = m;
          break;
        }
        daySum += DAYS_PER_MONTH[m];
      }
      const dayOfWeek = (3 + t) % 7; // Jan 1 2025 was Wednesday (3)
      return { month: mIdx + 1, dayOfWeek };
    }

    // Single-pass simulator core
    function executePass(initialStorage) {
      let storage = Math.max(0, Math.min(tankCapacity, initialStorage));
      let totalDemand = 0;
      let totalServed = 0;
      let totalInflow = 0;
      let totalOverflow = 0;
      let totalRainfallMm = 0;
      let totalFirstFlushDiverted = 0;
      let totalSchoolDays = 0;
      let fullServiceSchoolDays = 0;
      let partialOrDrySchoolDays = 0;

      // 12-month accumulators
      const monthlySummaries = Array.from({ length: 12 }, (_, i) => ({
        monthIndex: i,
        monthName: MONTH_NAMES[i],
        monthShort: MONTH_SHORT[i],
        rainMm: 0,
        inflowLiters: 0,
        demandLiters: 0,
        servedLiters: 0,
        overflowLiters: 0,
        shortageDays: 0,
        schoolDays: 0,
        endStorageLiters: 0,
        dailyStorageSum: 0,
        daysCount: 0
      }));

      const dailyStorageCurve = new Float32Array(nDays);
      const dailyInflowCurve = new Float32Array(nDays);
      const dailyDemandCurve = new Float32Array(nDays);
      const dailyShortageCurve = new Float32Array(nDays);

      for (let t = 0; t < nDays; t++) {
        const { month, dayOfWeek } = getDayMeta(t);
        const mIdx = Math.max(0, Math.min(11, month - 1));

        // Effective rainfall & roof catchment
        const rawRain = Math.max(0, Number(dailyRain[t]) || 0);
        const stressRain = rawRain * (1 - droughtReduction);
        totalRainfallMm += stressRain;
        monthlySummaries[mIdx].rainMm += stressRain;

        // First-flush diversion (only on days with rainfall)
        let pEff = 0;
        let divertedMm = 0;
        if (stressRain > 0) {
          divertedMm = Math.min(stressRain, firstFlushMm);
          pEff = Math.max(0, stressRain - firstFlushMm);
        }
        const vIn = roofArea * pEff * runoffCoeff; // 1 mm on 1 m² = 1 L
        const divertedLiters = roofArea * divertedMm * runoffCoeff;

        totalInflow += vIn;
        totalFirstFlushDiverted += divertedLiters;
        monthlySummaries[mIdx].inflowLiters += vIn;
        dailyInflowCurve[t] = vIn;

        // School WASH demand check
        // 5-day week: Mon-Fri (1..5)
        // 6-day week: Mon-Sat (1..6)
        let isSchoolDay = false;
        if (schoolDaysPerWeek === 5) {
          isSchoolDay = dayOfWeek >= 1 && dayOfWeek <= 5;
        } else {
          isSchoolDay = dayOfWeek >= 1 && dayOfWeek <= 6;
        }

        // Check school recess/break month
        if (breakMonth > 0 && month === breakMonth) {
          isSchoolDay = false; // Zero demand during school holidays
        }

        const demandToday = isSchoolDay ? baselineDailyDemand : 0;
        dailyDemandCurve[t] = demandToday;
        totalDemand += demandToday;
        monthlySummaries[mIdx].demandLiters += demandToday;
        if (isSchoolDay) {
          totalSchoolDays++;
          monthlySummaries[mIdx].schoolDays++;
        }

        // Hydrological Mass Balance
        // 1. Add inflow to prior storage
        const sTemp = storage + vIn;
        // 2. Spill overflow if capacity exceeded
        const overflow = Math.max(0, sTemp - tankCapacity);
        const sAvail = Math.min(tankCapacity, sTemp);
        // 3. Meet school demand from available water
        const served = Math.min(sAvail, demandToday);
        const shortage = Math.max(0, demandToday - served);
        // 4. Update end-of-day storage
        storage = Math.max(0, sAvail - served);

        // Track stats
        totalOverflow += overflow;
        totalServed += served;
        monthlySummaries[mIdx].overflowLiters += overflow;
        monthlySummaries[mIdx].servedLiters += served;
        monthlySummaries[mIdx].dailyStorageSum += storage;
        monthlySummaries[mIdx].daysCount++;
        monthlySummaries[mIdx].endStorageLiters = storage;

        dailyStorageCurve[t] = storage;
        dailyShortageCurve[t] = shortage;

        if (isSchoolDay) {
          if (shortage < 0.01) {
            fullServiceSchoolDays++;
          } else {
            partialOrDrySchoolDays++;
            monthlySummaries[mIdx].shortageDays++;
          }
        }
      }

      return {
        storageFinal: storage,
        totalDemand,
        totalServed,
        totalInflow,
        totalOverflow,
        totalRainfallMm,
        totalFirstFlushDiverted,
        totalSchoolDays,
        fullServiceSchoolDays,
        partialOrDrySchoolDays,
        monthlySummaries,
        dailyStorageCurve,
        dailyInflowCurve,
        dailyDemandCurve,
        dailyShortageCurve
      };
    }

    // Step 1: Warm-up pass if steady-state carryover is enabled
    let s0 = 0;
    if (steadyStateStart) {
      const warmup = executePass(0);
      s0 = warmup.storageFinal;
    }

    // Step 2: Main reporting pass
    const res = executePass(s0);

    // Compute final KPIs
    const demandCoveragePct = res.totalDemand > 0
      ? Math.min(100, (res.totalServed / res.totalDemand) * 100)
      : 0;

    const serviceReliabilityPct = res.totalSchoolDays > 0
      ? Math.min(100, (res.fullServiceSchoolDays / res.totalSchoolDays) * 100)
      : 0;

    const harvestUtilizationPct = res.totalInflow > 0
      ? Math.min(100, (res.totalServed / res.totalInflow) * 100)
      : 0;

    // Resilience Score: 55% Demand Coverage + 25% Reliability + 20% Harvest Utilization
    const rawScore = 0.55 * demandCoveragePct + 0.25 * serviceReliabilityPct + 0.20 * harvestUtilizationPct;
    const resilienceScore = Math.max(0, Math.min(100, Math.round(rawScore)));

    let resilienceRating = 'Low';
    let resilienceColor = 'var(--accent-red)';
    if (resilienceScore >= 80) {
      resilienceRating = 'High';
      resilienceColor = 'var(--accent-teal)';
    } else if (resilienceScore >= 50) {
      resilienceRating = 'Moderate';
      resilienceColor = 'var(--accent-amber)';
    }

    // Final monthly average storage calculations
    res.monthlySummaries.forEach((m) => {
      m.avgStorageLiters = m.daysCount > 0 ? Math.round(m.dailyStorageSum / m.daysCount) : 0;
      m.coveragePct = m.demandLiters > 0 ? Math.min(100, (m.servedLiters / m.demandLiters) * 100) : 100;
      m.endStoragePct = tankCapacity > 0 ? Math.min(100, (m.endStorageLiters / tankCapacity) * 100) : 0;
    });

    return {
      inputs,
      s0,
      tankCapacity,
      totalRainfallMm: Math.round(res.totalRainfallMm * 10) / 10,
      totalInflow: Math.round(res.totalInflow),
      totalDemand: Math.round(res.totalDemand),
      totalServed: Math.round(res.totalServed),
      totalOverflow: Math.round(res.totalOverflow),
      totalFirstFlushDiverted: Math.round(res.totalFirstFlushDiverted),
      totalSchoolDays: res.totalSchoolDays,
      fullServiceSchoolDays: res.fullServiceSchoolDays,
      partialOrDrySchoolDays: res.partialOrDrySchoolDays,
      demandCoveragePct: Math.round(demandCoveragePct * 10) / 10,
      serviceReliabilityPct: Math.round(serviceReliabilityPct * 10) / 10,
      harvestUtilizationPct: Math.round(harvestUtilizationPct * 10) / 10,
      resilienceScore,
      resilienceRating,
      resilienceColor,
      monthlySummaries: res.monthlySummaries,
      dailyStorageCurve: res.dailyStorageCurve
    };
  }

  function getEmptySimulationResult(tankCapacity) {
    return {
      inputs: {},
      s0: 0,
      tankCapacity,
      totalRainfallMm: 0,
      totalInflow: 0,
      totalDemand: 0,
      totalServed: 0,
      totalOverflow: 0,
      totalFirstFlushDiverted: 0,
      totalSchoolDays: 0,
      fullServiceSchoolDays: 0,
      partialOrDrySchoolDays: 0,
      demandCoveragePct: 0,
      serviceReliabilityPct: 0,
      harvestUtilizationPct: 0,
      resilienceScore: 0,
      resilienceRating: 'None',
      resilienceColor: 'var(--text-secondary)',
      monthlySummaries: Array.from({ length: 12 }, (_, i) => ({
        monthIndex: i,
        monthName: MONTH_NAMES[i],
        monthShort: MONTH_SHORT[i],
        rainMm: 0,
        inflowLiters: 0,
        demandLiters: 0,
        servedLiters: 0,
        overflowLiters: 0,
        shortageDays: 0,
        schoolDays: 0,
        endStorageLiters: 0,
        avgStorageLiters: 0,
        coveragePct: 0,
        endStoragePct: 0
      })),
      dailyStorageCurve: new Float32Array(365)
    };
  }

  /**
   * Tank Size Optimizer
   * Sweeps across 10 realistic tank sizes and finds the optimal diminishing-returns elbow.
   */
  const TEST_TANK_CAPACITIES = [
    2000, 5000, 10000, 15000, 20000, 30000, 40000, 50000, 75000, 100000
  ];

  function optimizeTank(inputs, dailyRain, dates) {
    const sweepResults = [];

    TEST_TANK_CAPACITIES.forEach((cap) => {
      const simInputs = Object.assign({}, inputs, { tankCapacity: cap });
      const sim = runHydrologicalSimulation(simInputs, dailyRain, dates);
      sweepResults.push({
        capacity: cap,
        capacityKL: cap / 1000,
        demandCoveragePct: sim.demandCoveragePct,
        serviceReliabilityPct: sim.serviceReliabilityPct,
        resilienceScore: sim.resilienceScore,
        totalServed: sim.totalServed,
        totalOverflow: sim.totalOverflow,
        overflowKL: Math.round((sim.totalOverflow / 1000) * 10) / 10
      });
    });

    // Check for hyper-arid rainfall condition
    const maxCoverage = Math.max(...sweepResults.map((r) => r.demandCoveragePct));
    const totalRainMm = sweepResults.length > 0 ? sweepResults[0].totalServed : 0;
    const isArid = maxCoverage < 18;

    let recommendedIndex = 0;
    let recommendationReason = '';

    if (isArid) {
      recommendedIndex = 1; // 5kL baseline
      recommendationReason =
        'Annual rooftop rainfall is structurally insufficient for school demand (<18% max coverage). Cisterns alone cannot solve water security here; prioritize municipal tanker supply, fog harvesting (if coastal), and maximum water conservation.';
    } else {
      // Find the first capacity meeting >= 90% coverage
      let highCoverageIdx = -1;
      for (let i = 0; i < sweepResults.length; i++) {
        if (sweepResults[i].demandCoveragePct >= 90) {
          highCoverageIdx = i;
          break;
        }
      }

      if (highCoverageIdx !== -1) {
        recommendedIndex = highCoverageIdx;
        recommendationReason = `Provides ${sweepResults[recommendedIndex].demandCoveragePct}% water coverage, reliably satisfying the school's dry-season WASH target without over-building.`;
      } else {
        // Find elbow where marginal gain per 5,000 L addition drops below 1.5%
        let elbowIdx = 2; // at least 10kL
        for (let i = 1; i < sweepResults.length; i++) {
          const deltaCov = sweepResults[i].demandCoveragePct - sweepResults[i - 1].demandCoveragePct;
          const deltaCapKL = (sweepResults[i].capacity - sweepResults[i - 1].capacity) / 1000;
          const marginalGainPer5k = deltaCapKL > 0 ? (deltaCov / (deltaCapKL / 5)) : 0;

          if (marginalGainPer5k < 1.5 && sweepResults[i - 1].demandCoveragePct >= 18) {
            elbowIdx = i - 1;
            break;
          }
        }
        recommendedIndex = Math.max(1, elbowIdx);
        recommendationReason = `Optimal cost-effectiveness elbow (${sweepResults[recommendedIndex].demandCoveragePct}% coverage). Adding more tank volume yields less than 1.5% coverage per 5,000 L at steep civil engineering cost.`;
      }
    }

    const recommended = sweepResults[recommendedIndex];

    return {
      sweepResults,
      recommendedCapacity: recommended.capacity,
      recommendedCapacityKL: recommended.capacityKL,
      recommendedCoveragePct: recommended.demandCoveragePct,
      recommendedScore: recommended.resilienceScore,
      recommendationReason,
      isArid
    };
  }

  return {
    DAYS_PER_MONTH,
    MONTH_NAMES,
    MONTH_SHORT,
    RUNOFF_COEFFICIENTS,
    ROOF_RUNOFF_COEFFICIENTS: RUNOFF_COEFFICIENTS,
    PRESETS,
    PRESET_DAILY_DATA,
    createPrng,
    generateDeterministicDailyRain,
    haversineDistance,
    findNearestPreset,
    runHydrologicalSimulation,
    optimizeTank,
    TEST_TANK_CAPACITIES
  };
});
