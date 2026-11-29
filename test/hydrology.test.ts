import test from 'node:test';
import assert from 'node:assert/strict';

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const RoofWellHydrology = require('../presets.js');

test('Mulberry32 PRNG produces deterministic values', () => {
  const prng1 = RoofWellHydrology.createPrng('test-seed-123');
  const prng2 = RoofWellHydrology.createPrng('test-seed-123');
  const vals1 = [prng1(), prng1(), prng1()];
  const vals2 = [prng2(), prng2(), prng2()];

  assert.deepEqual(vals1, vals2);
  assert.ok(vals1[0] >= 0 && vals1[0] < 1);
});

test('generateDeterministicDailyRain generates exact 365 days matching monthly climatology', () => {
  const monthly = [7, 11, 4, 4, 15, 58, 205, 220, 88, 16, 4, 5];
  const wetDays = [1, 1, 1, 1, 2, 5, 13, 14, 7, 2, 1, 1];
  const { dailyRain, dates } = RoofWellHydrology.generateDeterministicDailyRain(monthly, wetDays, 'jaipur');

  assert.equal(dailyRain.length, 365);
  assert.equal(dates.length, 365);

  // Check sum of daily rain matches annual total
  const annualTarget = monthly.reduce((a: number, b: number) => a + b, 0);
  const actualAnnual = Math.round(dailyRain.reduce((a: number, b: number) => a + b, 0) * 10) / 10;
  assert.equal(actualAnnual, annualTarget);

  // Check each month's total matches monthly target
  let dayOffset = 0;
  for (let m = 0; m < 12; m++) {
    const daysInMonth = RoofWellHydrology.DAYS_PER_MONTH[m];
    const monthSlice = dailyRain.slice(dayOffset, dayOffset + daysInMonth);
    const monthSum = Math.round(monthSlice.reduce((a: number, b: number) => a + b, 0) * 10) / 10;
    assert.equal(monthSum, monthly[m], `Month ${m} sum mismatch: expected ${monthly[m]} got ${monthSum}`);
    dayOffset += daysInMonth;
  }
});

test('Hydrological simulation handles mass-balance, overflow, and storage constraints', () => {
  const jaipurData = RoofWellHydrology.PRESET_DAILY_DATA.jaipur;
  const inputs = {
    roofArea: 400,
    roofType: 'metal',
    firstFlushMm: 1,
    students: 250,
    demandPerPerson: 5,
    schoolDaysPerWeek: 6,
    breakMonth: 5, // May
    tankCapacity: 25000,
    conservationOn: false,
    droughtReduction: 0,
    steadyStateStart: true
  };

  const result = RoofWellHydrology.runHydrologicalSimulation(inputs, jaipurData.dailyRain, jaipurData.dates);

  assert.ok(Number.isFinite(result.resilienceScore));
  assert.ok(result.resilienceScore >= 0 && result.resilienceScore <= 100);
  assert.ok(result.demandCoveragePct >= 0 && result.demandCoveragePct <= 100);
  assert.ok(result.totalInflow > 0);
  assert.ok(result.totalDemand > 0);
  assert.ok(result.totalServed <= result.totalDemand);
  assert.ok(result.totalOverflow >= 0);

  // May (breakMonth = 5) must have 0 school demand and 0 shortage days
  const maySummary = result.monthlySummaries[4]; // 0-indexed May
  assert.equal(maySummary.demandLiters, 0, 'Break month must have zero school demand');
  assert.equal(maySummary.shortageDays, 0, 'Break month must have zero shortage days');

  // Daily storage must never exceed tank capacity or drop below 0
  for (let t = 0; t < 365; t++) {
    assert.ok(result.dailyStorageCurve[t] >= 0, `Storage below 0 on day ${t}`);
    assert.ok(result.dailyStorageCurve[t] <= inputs.tankCapacity + 0.01, `Storage exceeds capacity on day ${t}`);
  }
});

test('First-flush diversion reduces inflow and tracks diverted volume', () => {
  const jaipurData = RoofWellHydrology.PRESET_DAILY_DATA.jaipur;
  const baseInputs = {
    roofArea: 400,
    roofType: 'metal',
    students: 250,
    demandPerPerson: 5,
    schoolDaysPerWeek: 6,
    breakMonth: 5,
    tankCapacity: 25000,
    conservationOn: false,
    droughtReduction: 0,
    steadyStateStart: false
  };

  const res0 = RoofWellHydrology.runHydrologicalSimulation({ ...baseInputs, firstFlushMm: 0 }, jaipurData.dailyRain, jaipurData.dates);
  const res1 = RoofWellHydrology.runHydrologicalSimulation({ ...baseInputs, firstFlushMm: 1 }, jaipurData.dailyRain, jaipurData.dates);
  const res2 = RoofWellHydrology.runHydrologicalSimulation({ ...baseInputs, firstFlushMm: 2 }, jaipurData.dailyRain, jaipurData.dates);

  assert.ok(res0.totalInflow > res1.totalInflow);
  assert.ok(res1.totalInflow > res2.totalInflow);
  assert.equal(res0.totalFirstFlushDiverted, 0);
  assert.ok(res1.totalFirstFlushDiverted > 0);
  assert.ok(res2.totalFirstFlushDiverted > res1.totalFirstFlushDiverted);
});

test('Conservation mode reduces school demand by 15%', () => {
  const jaipurData = RoofWellHydrology.PRESET_DAILY_DATA.jaipur;
  const baseInputs = {
    roofArea: 400,
    roofType: 'metal',
    firstFlushMm: 1,
    students: 250,
    demandPerPerson: 5,
    schoolDaysPerWeek: 6,
    breakMonth: 5,
    tankCapacity: 25000,
    droughtReduction: 0,
    steadyStateStart: true
  };

  const resStandard = RoofWellHydrology.runHydrologicalSimulation({ ...baseInputs, conservationOn: false }, jaipurData.dailyRain, jaipurData.dates);
  const resConservation = RoofWellHydrology.runHydrologicalSimulation({ ...baseInputs, conservationOn: true }, jaipurData.dailyRain, jaipurData.dates);

  const ratio = resConservation.totalDemand / resStandard.totalDemand;
  assert.ok(Math.abs(ratio - 0.85) < 0.001, `Demand ratio should be 0.85, got ${ratio}`);
});

test('Resilience Score formula matches 55% coverage + 25% reliability + 20% utilization', () => {
  const jaipurData = RoofWellHydrology.PRESET_DAILY_DATA.jaipur;
  const inputs = {
    roofArea: 400,
    roofType: 'metal',
    firstFlushMm: 1,
    students: 250,
    demandPerPerson: 5,
    schoolDaysPerWeek: 6,
    breakMonth: 5,
    tankCapacity: 25000,
    conservationOn: false,
    droughtReduction: 0,
    steadyStateStart: true
  };

  const res = RoofWellHydrology.runHydrologicalSimulation(inputs, jaipurData.dailyRain, jaipurData.dates);
  const expectedRaw = 0.55 * res.demandCoveragePct + 0.25 * res.serviceReliabilityPct + 0.20 * res.harvestUtilizationPct;
  const expectedScore = Math.max(0, Math.min(100, Math.round(expectedRaw)));

  assert.equal(res.resilienceScore, expectedScore);
});

test('Tank optimizer handles arid environments and selects realistic elbow', () => {
  const limaData = RoofWellHydrology.PRESET_DAILY_DATA.lima;
  const limaInputs = {
    roofArea: 450,
    roofType: 'concrete',
    firstFlushMm: 1,
    students: 200,
    demandPerPerson: 4,
    schoolDaysPerWeek: 5,
    breakMonth: 1,
    conservationOn: false,
    droughtReduction: 0,
    steadyStateStart: true
  };

  const optLima = RoofWellHydrology.optimizeTank(limaInputs, limaData.dailyRain, limaData.dates);
  assert.equal(optLima.isArid, true);
  assert.ok(optLima.recommendationReason.includes('insufficient'));

  const jaipurData = RoofWellHydrology.PRESET_DAILY_DATA.jaipur;
  const jaipurInputs = {
    roofArea: 400,
    roofType: 'metal',
    firstFlushMm: 1,
    students: 250,
    demandPerPerson: 5,
    schoolDaysPerWeek: 6,
    breakMonth: 5,
    conservationOn: false,
    droughtReduction: 0,
    steadyStateStart: true
  };

  const optJaipur = RoofWellHydrology.optimizeTank(jaipurInputs, jaipurData.dailyRain, jaipurData.dates);
  assert.equal(optJaipur.isArid, false);
  assert.ok(optJaipur.recommendedCapacity >= 10000);
  assert.ok(optJaipur.sweepResults.length === 10);
});
