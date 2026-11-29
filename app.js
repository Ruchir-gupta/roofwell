/**
 * RoofWell — School Rainwater & WASH Resilience Planner
 * Complete Frontend Controller, Live ERA5 Engine & Interactive Visuals
 * 
 * SDG 6 (Clean Water & Sanitation) | SDG 4 (Quality Education) | SDG 13 (Climate Action)
 * Pure Client-Side, Zero Paid APIs, Leaflet + Chart.js
 */

(function () {
  'use strict';

  // Ensure Hydrology library is loaded
  const Hydrology = window.RoofWellHydrology;
  if (!Hydrology) {
    console.error('RoofWellHydrology library not detected.');
    return;
  }

  // Application State
  const state = {
    activePresetId: 'jaipur',
    schoolName: 'Jaipur Govt. School, India',
    regionName: 'Rajasthan, India',
    climateZone: 'Semi-Arid Monsoon',
    lat: 26.9124,
    lon: 75.7873,

    // Input parameters
    inputs: {
      roofArea: 400,
      roofType: 'metal',
      firstFlushMm: 1,
      students: 250,
      demandPerPerson: 5,
      schoolDaysPerWeek: 6,
      breakMonth: 5, // May
      tankCapacity: 25000,
      conservationOn: false,
      steadyStateStart: true,
      droughtReduction: 0
    },

    // Daily rainfall data
    rainfall: {
      dailyRain: new Array(365).fill(0),
      dates: [],
      source: 'offline', // 'offline' | 'live'
      sourceLabel: 'Bundled Climatology',
      annualSumMm: 637.0
    },

    // Current simulation output
    simulation: null,
    optimization: null,

    // Animation / Cross-Section Scrubber
    scrubberMonthIndex: 7, // August (peak monsoon in Jaipur)
    isPlaying: false,
    playTimer: null
  };

  // DOM Elements Cache
  const dom = {
    // Header
    btnMethodology: document.getElementById('btn-methodology'),
    btnShareLink: document.getElementById('btn-share-link'),
    btnPrint: document.getElementById('btn-print'),
    modalMethodology: document.getElementById('modal-methodology'),
    btnCloseModal: document.getElementById('btn-close-modal'),

    // Location & Scenario
    presets: {
      jaipur: document.getElementById('preset-jaipur'),
      capetown: document.getElementById('preset-capetown'),
      nairobi: document.getElementById('preset-nairobi'),
      lima: document.getElementById('preset-lima')
    },
    statusBadge: document.getElementById('status-badge'),
    statusBadgeText: document.getElementById('status-badge-text'),
    annualRainVal: document.getElementById('annual-rain-val'),
    locationDisplayName: document.getElementById('location-display-name'),

    // Map & Coords
    btnToggleMap: document.getElementById('btn-toggle-map'),
    mapDrawerBody: document.getElementById('map-drawer-body'),
    inputLat: document.getElementById('input-lat'),
    inputLon: document.getElementById('input-lon'),
    btnLoadCoords: document.getElementById('btn-load-coords'),
    btnGeo: document.getElementById('btn-geo'),

    // Roof Catchment Controls
    sliderRoofArea: document.getElementById('slider-roof-area'),
    valRoofArea: document.getElementById('val-roof-area'),
    selectRoofType: document.getElementById('select-roof-type'),
    valFirstFlush: document.getElementById('val-first-flush'),
    flushBtns: [
      document.getElementById('btn-flush-0'),
      document.getElementById('btn-flush-1'),
      document.getElementById('btn-flush-2')
    ],

    // School Schedule Controls
    sliderStudents: document.getElementById('slider-students'),
    valStudents: document.getElementById('val-students'),
    sliderDemand: document.getElementById('slider-demand'),
    valDemand: document.getElementById('val-demand'),
    valDaysPerWeek: document.getElementById('val-days-per-week'),
    daysBtns: [
      document.getElementById('btn-days-5'),
      document.getElementById('btn-days-6')
    ],
    selectBreakMonth: document.getElementById('select-break-month'),

    // Cistern & Stress-Test Controls
    sliderTankCapacity: document.getElementById('slider-tank-capacity'),
    valTankCapacity: document.getElementById('val-tank-capacity'),
    valTankKL: document.getElementById('val-tank-kl'),
    toggleConservation: document.getElementById('toggle-conservation'),
    toggleCarryover: document.getElementById('toggle-carryover'),
    valDrought: document.getElementById('val-drought'),
    droughtBtns: [
      document.getElementById('btn-drought-0'),
      document.getElementById('btn-drought-20'),
      document.getElementById('btn-drought-40')
    ],

    // 4 Hero KPI Elements
    kpiScoreVal: document.getElementById('kpi-score-val'),
    kpiScoreBadge: document.getElementById('kpi-score-badge'),
    kpiScoreSub: document.getElementById('kpi-score-sub'),
    btnScoreInfo: document.getElementById('btn-score-info'),
    scorePopover: document.getElementById('score-breakdown-popover'),
    popoverCov: document.getElementById('popover-cov'),
    popoverRel: document.getElementById('popover-rel'),
    popoverUtl: document.getElementById('popover-utl'),

    kpiDaysVal: document.getElementById('kpi-days-val'),
    kpiDaysTotal: document.getElementById('kpi-days-total'),
    kpiDaysPct: document.getElementById('kpi-days-pct'),

    kpiDeliveredVal: document.getElementById('kpi-delivered-val'),
    kpiDemandPct: document.getElementById('kpi-demand-pct'),

    kpiOverflowVal: document.getElementById('kpi-overflow-val'),
    kpiDivertedVal: document.getElementById('kpi-diverted-val'),

    // SVG Blueprint elements
    svgRaindropsGroup: document.getElementById('svg-raindrops-group'),
    svgRoofAreaText: document.getElementById('svg-roof-area-text'),
    svgTankCapText: document.getElementById('svg-tank-cap-text'),
    svgTankWater: document.getElementById('svg-tank-water'),
    svgWaterLevelLine: document.getElementById('svg-water-level-line'),
    svgTankReadoutText: document.getElementById('svg-tank-readout-text'),
    svgGaugeBox: document.getElementById('svg-gauge-box'),
    svgOverflowStream: document.getElementById('svg-overflow-stream'),
    svgTapStream: document.getElementById('svg-tap-stream'),
    svgShortageAlert: document.getElementById('svg-shortage-alert'),

    // Playback & Scrubber Controls
    btnPlaybackToggle: document.getElementById('btn-playback-toggle'),
    btnPlaybackReset: document.getElementById('btn-playback-reset'),
    sliderMonthScrubber: document.getElementById('slider-month-scrubber'),
    badgeScrubberMonth: document.getElementById('badge-scrubber-month'),
    statMonthRain: document.getElementById('stat-month-rain'),
    statMonthStorage: document.getElementById('stat-month-storage'),
    statMonthOverflow: document.getElementById('stat-month-overflow'),
    statMonthShortage: document.getElementById('stat-month-shortage'),
    textMonthInsight: document.getElementById('text-month-insight'),

    // Before vs After Rows
    rowRainwaterOnly: document.getElementById('row-rainwater-only'),
    metricsRainwaterOnly: document.getElementById('metrics-rainwater-only'),
    barRainwaterOnly: document.getElementById('bar-rainwater-only'),
    subRainwaterOnly: document.getElementById('sub-rainwater-only'),

    rowConservationPack: document.getElementById('row-conservation-pack'),
    metricsConservationPack: document.getElementById('metrics-conservation-pack'),
    barConservationPack: document.getElementById('bar-conservation-pack'),
    subConservationPack: document.getElementById('sub-conservation-pack'),

    // Tabs & Charts
    tabDynamicsBtn: document.getElementById('tab-dynamics-btn'),
    tabOptimizerBtn: document.getElementById('tab-optimizer-btn'),
    paneDynamics: document.getElementById('pane-dynamics'),
    paneOptimizer: document.getElementById('pane-optimizer'),
    canvasDynamics: document.getElementById('chart-dynamics'),
    canvasOptimizer: document.getElementById('chart-optimizer'),
    textDynamicsSummary: document.getElementById('text-dynamics-summary'),
    optimizerRecommendationTitle: document.getElementById('optimizer-recommendation-title'),
    optimizerRecommendationDesc: document.getElementById('optimizer-recommendation-desc'),
    btnApplyOptimalTank: document.getElementById('btn-apply-optimal-tank'),
    textOptimizerNote: document.getElementById('text-optimizer-note'),

    // Print Report Fields
    printSchoolName: document.getElementById('print-school-name'),
    printSchoolCoords: document.getElementById('print-school-coords'),
    printClimateZone: document.getElementById('print-climate-zone'),
    printDate: document.getElementById('print-date'),
    printRoofArea: document.getElementById('print-roof-area'),
    printRoofType: document.getElementById('print-roof-type'),
    printTankCap: document.getElementById('print-tank-cap'),
    printFlushDepth: document.getElementById('print-flush-depth'),
    printStudents: document.getElementById('print-students'),
    printDailyDemand: document.getElementById('print-daily-demand'),
    printDataSource: document.getElementById('print-data-source'),
    printAnnualRain: document.getElementById('print-annual-rain'),
    printScore: document.getElementById('print-score'),
    printScoreRating: document.getElementById('print-score-rating'),
    printDays: document.getElementById('print-days'),
    printHarvested: document.getElementById('print-harvested'),
    printOverflow: document.getElementById('print-overflow'),
    printFlush: document.getElementById('print-flush'),
    printRowRwhPct: document.getElementById('print-row-rwh-pct'),
    printRowRwhDays: document.getElementById('print-row-rwh-days'),
    printRowConsPct: document.getElementById('print-row-cons-pct'),
    printRowConsDays: document.getElementById('print-row-cons-days'),
    printOptTank: document.getElementById('print-opt-tank'),
    printOptDesc: document.getElementById('print-opt-desc'),
    printDroughtStatus: document.getElementById('print-drought-status')
  };

  // Leaflet Map & Marker
  let mapInstance = null;
  let mapMarker = null;

  // Chart.js Instances
  let dynamicsChart = null;
  let optimizerChart = null;

  /**
   * Initializes the application:
   * 1. Checks URL parameters for shared plan links; if none, loads Jaipur preset.
   * 2. Renders all visuals, UI, and Leaflet map.
   * 3. Triggers live background Open-Meteo ERA5 fetch.
   */
  function init() {
    // Check URL parameters for shareable plan link
    const hasParams = parseUrlParameters();

    if (!hasParams) {
      // Set immediate preset baseline
      loadPresetData('jaipur', false);
    }

    // Initialize Leaflet Map
    initMap();

    // Initialize Chart.js
    initCharts();

    // Run initial calculation and UI refresh
    recalculate();

    // Wire up all event listeners
    bindEvents();

    // Fetch live historical rainfall in background
    fetchOpenMeteoRainfall(state.lat, state.lon);
  }

  /**
   * Safely reads, validates, and clamps URL query parameters on initial page load.
   * Returns true if URL parameters were found and applied.
   */
  function parseUrlParameters() {
    try {
      const search = window.location.search;
      if (!search || search.length <= 1) return false;

      const params = new URLSearchParams(search);

      // Check if preset or coordinates exist
      const presetParam = params.get('preset');
      const latParam = params.get('lat');
      const lonParam = params.get('lon');

      let matchedLocation = false;

      if (presetParam && Hydrology.PRESETS[presetParam]) {
        loadPresetData(presetParam, false);
        matchedLocation = true;
      } else if (latParam !== null && lonParam !== null) {
        const lat = parseFloat(latParam);
        const lon = parseFloat(lonParam);
        if (!isNaN(lat) && !isNaN(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
          state.lat = Math.round(lat * 10000) / 10000;
          state.lon = Math.round(lon * 10000) / 10000;
          state.activePresetId = null;
          state.schoolName = `School Site (${state.lat > 0 ? state.lat + '°N' : Math.abs(state.lat) + '°S'}, ${state.lon > 0 ? state.lon + '°E' : Math.abs(state.lon) + '°W'})`;
          state.regionName = 'Custom Geospatial Coordinates';
          state.climateZone = 'Historical Archive Evaluation';

          const nearest = Hydrology.findNearestPreset(state.lat, state.lon);
          const bundled = Hydrology.PRESET_DAILY_DATA[nearest.preset.id];
          state.rainfall.dailyRain = bundled.dailyRain.slice();
          state.rainfall.dates = bundled.dates.slice();
          state.rainfall.source = 'offline';
          state.rainfall.sourceLabel = `Offline Baseline: Nearest Climatology (${nearest.preset.name})`;
          state.rainfall.annualSumMm = Math.round(nearest.preset.monthlyMm.reduce((a, b) => a + b, 0) * 10) / 10;
          matchedLocation = true;
        }
      }

      if (!matchedLocation) {
        loadPresetData('jaipur', false);
      }

      // Safe parameter overrides with strict validation & clamping
      if (params.has('roof')) {
        const val = parseFloat(params.get('roof'));
        if (!isNaN(val) && val > 0) {
          state.inputs.roofArea = Math.min(5000, Math.max(50, Math.round(val)));
        }
      }

      if (params.has('mat')) {
        const mat = params.get('mat');
        if (Hydrology.RUNOFF_COEFFICIENTS && Hydrology.RUNOFF_COEFFICIENTS[mat] !== undefined) {
          state.inputs.roofType = mat;
        }
      }

      if (params.has('flush')) {
        const val = parseFloat(params.get('flush'));
        if (!isNaN(val) && (val === 0 || val === 1 || val === 2)) {
          state.inputs.firstFlushMm = val;
        }
      }

      if (params.has('students')) {
        const val = parseInt(params.get('students'), 10);
        if (!isNaN(val) && val > 0) {
          state.inputs.students = Math.min(2000, Math.max(20, val));
        }
      }

      if (params.has('demand')) {
        const val = parseFloat(params.get('demand'));
        if (!isNaN(val) && val > 0) {
          state.inputs.demandPerPerson = Math.min(25, Math.max(2, val));
        }
      }

      if (params.has('days')) {
        const val = parseInt(params.get('days'), 10);
        if (val === 5 || val === 6) {
          state.inputs.schoolDaysPerWeek = val;
        }
      }

      if (params.has('break')) {
        const val = parseInt(params.get('break'), 10);
        if (!isNaN(val) && val >= 0 && val <= 12) {
          state.inputs.breakMonth = val;
        }
      }

      if (params.has('tank')) {
        const val = parseFloat(params.get('tank'));
        if (!isNaN(val) && val > 0) {
          state.inputs.tankCapacity = Math.min(150000, Math.max(1000, Math.round(val)));
        }
      }

      if (params.has('cons')) {
        state.inputs.conservationOn = params.get('cons') === '1' || params.get('cons') === 'true';
      }

      if (params.has('carry')) {
        state.inputs.steadyStateStart = params.get('carry') === '1' || params.get('carry') === 'true';
      }

      if (params.has('drought')) {
        const val = parseFloat(params.get('drought'));
        if (!isNaN(val)) {
          const d = val > 1 ? val / 100 : val;
          if (d === 0 || Math.abs(d - 0.2) < 0.01 || Math.abs(d - 0.4) < 0.01) {
            state.inputs.droughtReduction = d;
          }
        }
      }

      syncInputsToDOM();
      updateLocationDisplay();
      updateStatusBadge();
      return true;
    } catch (e) {
      console.warn('URL parameter parsing failed:', e);
      return false;
    }
  }

  /**
   * Loads a preset's parameters and bundled daily rainfall baseline.
   */
  function loadPresetData(presetId, triggerRecalc = true) {
    const preset = Hydrology.PRESETS[presetId];
    if (!preset) return;

    state.activePresetId = presetId;
    state.schoolName = preset.name;
    state.regionName = preset.region;
    state.climateZone = preset.climate;
    state.lat = preset.lat;
    state.lon = preset.lon;

    // Load inputs from preset
    state.inputs.roofArea = preset.roofArea;
    state.inputs.roofType = preset.roofType;
    state.inputs.students = preset.students;
    state.inputs.demandPerPerson = preset.demandPerPerson;
    state.inputs.tankCapacity = preset.tankCapacity;
    state.inputs.schoolDaysPerWeek = preset.schoolDaysPerWeek;
    state.inputs.breakMonth = preset.breakMonth;

    // Default scrubber month to the wettest month for visual drama
    let maxRainMonth = 0;
    let maxVal = -1;
    preset.monthlyMm.forEach((mm, i) => {
      if (mm > maxVal) {
        maxVal = mm;
        maxRainMonth = i;
      }
    });
    state.scrubberMonthIndex = maxRainMonth;

    // Load bundled offline daily rainfall
    const bundled = Hydrology.PRESET_DAILY_DATA[presetId];
    state.rainfall.dailyRain = bundled.dailyRain.slice();
    state.rainfall.dates = bundled.dates.slice();
    state.rainfall.source = 'offline';
    state.rainfall.sourceLabel = `Bundled Climate Baseline (${preset.climate})`;
    state.rainfall.annualSumMm = Math.round(preset.monthlyMm.reduce((a, b) => a + b, 0) * 10) / 10;

    syncInputsToDOM();
    updateLocationDisplay();
    updateStatusBadge();

    if (mapInstance && mapMarker) {
      mapMarker.setLatLng([state.lat, state.lon]);
      mapInstance.setView([state.lat, state.lon], 9);
    }

    if (triggerRecalc) {
      recalculate();
    }
  }

  /**
   * Synchronizes internal state inputs with HTML form controls.
   */
  function syncInputsToDOM() {
    dom.sliderRoofArea.value = state.inputs.roofArea;
    dom.valRoofArea.textContent = state.inputs.roofArea.toLocaleString();

    dom.selectRoofType.value = state.inputs.roofType;

    dom.flushBtns.forEach((btn) => {
      const flush = Number(btn.dataset.flush);
      btn.classList.toggle('active', flush === state.inputs.firstFlushMm);
    });
    dom.valFirstFlush.textContent = `${state.inputs.firstFlushMm} mm`;

    dom.sliderStudents.value = state.inputs.students;
    dom.valStudents.textContent = state.inputs.students.toLocaleString();

    dom.sliderDemand.value = state.inputs.demandPerPerson;
    dom.valDemand.textContent = state.inputs.demandPerPerson;

    dom.daysBtns.forEach((btn) => {
      const days = Number(btn.dataset.days);
      btn.classList.toggle('active', days === state.inputs.schoolDaysPerWeek);
    });
    dom.valDaysPerWeek.textContent = `${state.inputs.schoolDaysPerWeek} Days/Wk`;

    dom.selectBreakMonth.value = state.inputs.breakMonth;

    dom.sliderTankCapacity.value = state.inputs.tankCapacity;
    dom.valTankCapacity.textContent = state.inputs.tankCapacity.toLocaleString();
    dom.valTankKL.textContent = (state.inputs.tankCapacity / 1000).toFixed(1);

    dom.toggleConservation.checked = state.inputs.conservationOn;
    dom.toggleCarryover.checked = state.inputs.steadyStateStart;

    dom.droughtBtns.forEach((btn) => {
      const d = Number(btn.dataset.drought);
      btn.classList.toggle('active', d === state.inputs.droughtReduction);
    });
    const droughtPercent = Math.round(state.inputs.droughtReduction * 100);
    dom.valDrought.textContent = droughtPercent === 0 ? 'Baseline (0%)' : `-${droughtPercent}% Stress`;

    // Active preset button styling
    Object.keys(dom.presets).forEach((key) => {
      const btn = dom.presets[key];
      const isActive = key === state.activePresetId;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
    });

    // Coordinates inputs
    dom.inputLat.value = state.lat.toFixed(4);
    dom.inputLon.value = state.lon.toFixed(4);

    // Scrubber
    dom.sliderMonthScrubber.value = state.scrubberMonthIndex + 1;
    dom.badgeScrubberMonth.textContent = Hydrology.MONTH_NAMES[state.scrubberMonthIndex];
  }

  /**
   * Initializes the Leaflet interactive map.
   */
  function initMap() {
    const container = document.getElementById('map-container');
    if (!container || !window.L) return;

    try {
      mapInstance = L.map('map-container', {
        center: [state.lat, state.lon],
        zoom: 8,
        zoomControl: true,
        scrollWheelZoom: false
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
        maxZoom: 18
      }).addTo(mapInstance);

      // Custom Clean Marker
      const customIcon = L.divIcon({
        className: 'custom-map-pin',
        html: `<div style="width:20px; height:20px; background:#0369A1; border:3px solid #FFFFFF; border-radius:50%; box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });

      mapMarker = L.marker([state.lat, state.lon], {
        icon: customIcon,
        draggable: true
      }).addTo(mapInstance);

      // Marker drag event
      mapMarker.on('dragend', function (e) {
        const pos = e.target.getLatLng();
        handleNewCoordinates(pos.lat, pos.lng);
      });

      // Map click event
      mapInstance.on('click', function (e) {
        handleNewCoordinates(e.latlng.lat, e.latlng.lng);
      });

    } catch (err) {
      console.warn('Map initialization failed:', err);
    }
  }

  /**
   * Handles user selection of new coordinates via map click, drag, or manual input.
   */
  function handleNewCoordinates(lat, lon) {
    const cleanLat = Math.round(lat * 10000) / 10000;
    const cleanLon = Math.round(lon * 10000) / 10000;

    state.lat = cleanLat;
    state.lon = cleanLon;
    state.activePresetId = null; // custom location

    dom.inputLat.value = cleanLat;
    dom.inputLon.value = cleanLon;

    if (mapMarker) {
      mapMarker.setLatLng([cleanLat, cleanLon]);
    }
    if (mapInstance) {
      mapInstance.panTo([cleanLat, cleanLon]);
    }

    // Clear preset pill highlights
    Object.keys(dom.presets).forEach((key) => {
      dom.presets[key].classList.remove('active');
      dom.presets[key].setAttribute('aria-checked', 'false');
    });

    state.schoolName = `School Site (${cleanLat > 0 ? cleanLat + '°N' : Math.abs(cleanLat) + '°S'}, ${cleanLon > 0 ? cleanLon + '°E' : Math.abs(cleanLon) + '°W'})`;
    state.regionName = 'Custom Geospatial Coordinates';
    state.climateZone = 'Historical Archive Evaluation';

    updateLocationDisplay();
    fetchOpenMeteoRainfall(cleanLat, cleanLon);
  }

  /**
   * Updates the Location header text display.
   */
  function updateLocationDisplay() {
    dom.locationDisplayName.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
        <circle cx="12" cy="10" r="3"/>
      </svg>
      Active Location: <strong>${state.schoolName}</strong> — ${state.regionName} (${state.climateZone})
    `;
  }

  /**
   * Updates the honest Data Source Status Badge.
   */
  function updateStatusBadge(statusOverride, textOverride) {
    const badge = dom.statusBadge;
    const textEl = dom.statusBadgeText;

    badge.className = 'status-badge';

    if (statusOverride === 'loading') {
      badge.classList.add('loading');
      textEl.textContent = textOverride || 'Fetching 365-day Open-Meteo ERA5 archive...';
    } else if (state.rainfall.source === 'live') {
      badge.classList.add('live');
      textEl.textContent = state.rainfall.sourceLabel;
    } else {
      badge.classList.add('fallback');
      textEl.textContent = state.rainfall.sourceLabel;
    }

    dom.annualRainVal.textContent = `${state.rainfall.annualSumMm} mm/yr`;
  }

  /**
   * Fetches real 365-day historical precipitation from Open-Meteo ERA5 Archive.
   * Uses AbortController with a 5000ms timeout.
   */
  async function fetchOpenMeteoRainfall(lat, lon) {
    updateStatusBadge('loading');

    // ERA5 lags ~5-7 days. Use end = today minus 10 days, start = end minus 364 days.
    const now = new Date();
    const endMs = now.getTime() - 10 * 86400000;
    const startMs = endMs - 364 * 86400000;

    const endDate = new Date(endMs).toISOString().split('T')[0];
    const startDate = new Date(startMs).toISOString().split('T')[0];

    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${startDate}&end_date=${endDate}&daily=precipitation_sum&timezone=auto`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP error ${response.status}`);
      }

      const data = await response.json();
      if (!data.daily || !data.daily.precipitation_sum || data.daily.precipitation_sum.length === 0) {
        throw new Error('Invalid Open-Meteo archive payload');
      }

      // Process raw precipitation array (replace nulls with 0)
      const rawRain = data.daily.precipitation_sum.map((v) => (v === null || isNaN(v) ? 0 : Math.max(0, Number(v))));
      const dates = data.daily.time || [];

      // Ensure 365 elements
      const finalDailyRain = rawRain.slice(0, 365);
      while (finalDailyRain.length < 365) finalDailyRain.push(0);

      const annualSum = finalDailyRain.reduce((a, b) => a + b, 0);

      state.rainfall.dailyRain = finalDailyRain;
      state.rainfall.dates = dates.slice(0, 365);
      state.rainfall.source = 'live';
      state.rainfall.sourceLabel = `Live Data: Open-Meteo Historical Archive (${startDate} to ${endDate})`;
      state.rainfall.annualSumMm = Math.round(annualSum * 10) / 10;

      updateStatusBadge();
      recalculate();

    } catch (err) {
      console.warn('Live rainfall fetch fallback triggered:', err.message);

      // If custom coords, pick nearest preset baseline
      if (!state.activePresetId) {
        const nearest = Hydrology.findNearestPreset(lat, lon);
        const bundled = Hydrology.PRESET_DAILY_DATA[nearest.preset.id];
        state.rainfall.dailyRain = bundled.dailyRain.slice();
        state.rainfall.dates = bundled.dates.slice();
        state.rainfall.source = 'offline';
        state.rainfall.sourceLabel = `Offline Baseline: Nearest Climatology (${nearest.preset.name}, ~${nearest.distanceKm} km away)`;
        state.rainfall.annualSumMm = Math.round(nearest.preset.monthlyMm.reduce((a, b) => a + b, 0) * 10) / 10;
      } else {
        const preset = Hydrology.PRESETS[state.activePresetId];
        const bundled = Hydrology.PRESET_DAILY_DATA[state.activePresetId];
        state.rainfall.dailyRain = bundled.dailyRain.slice();
        state.rainfall.dates = bundled.dates.slice();
        state.rainfall.source = 'offline';
        state.rainfall.sourceLabel = `Offline Baseline: Bundled Climatology (${preset.climate})`;
        state.rainfall.annualSumMm = Math.round(preset.monthlyMm.reduce((a, b) => a + b, 0) * 10) / 10;
      }

      updateStatusBadge();
      recalculate();
    }
  }

  /**
   * Main computation pass: runs the hydrological model and parallel scenarios.
   */
  function recalculate() {
    // 1. Run main simulation
    state.simulation = Hydrology.runHydrologicalSimulation(
      state.inputs,
      state.rainfall.dailyRain,
      state.rainfall.dates
    );

    // 2. Run Parallel Before-vs-After Scenarios
    // Scenario 2: Rainwater Only (no conservation)
    const simRwhOnly = Hydrology.runHydrologicalSimulation(
      Object.assign({}, state.inputs, { conservationOn: false }),
      state.rainfall.dailyRain,
      state.rainfall.dates
    );

    // Scenario 3: Rainwater + WASH Conservation (-15%)
    const simConservation = Hydrology.runHydrologicalSimulation(
      Object.assign({}, state.inputs, { conservationOn: true }),
      state.rainfall.dailyRain,
      state.rainfall.dates
    );

    // 3. Run Tank Sizing Optimization Sweep
    state.optimization = Hydrology.optimizeTank(
      state.inputs,
      state.rainfall.dailyRain,
      state.rainfall.dates
    );

    // 4. Update UI displays
    renderKPIs(state.simulation);
    renderBeforeVsAfter(simRwhOnly, simConservation);
    renderCrossSectionVisual();
    updateCharts(state.simulation, state.optimization);
    populatePrintReport(state.simulation, simRwhOnly, simConservation, state.optimization);
  }

  /**
   * Renders the 4 Hero KPI Cards.
   */
  function renderKPIs(sim) {
    // Score & Popover
    dom.kpiScoreVal.textContent = sim.resilienceScore;
    dom.kpiScoreBadge.textContent = sim.resilienceRating;
    dom.kpiScoreBadge.style.background =
      sim.resilienceScore >= 80 ? 'var(--accent-teal-soft)' :
      sim.resilienceScore >= 50 ? 'var(--accent-amber-soft)' : 'var(--accent-red-soft)';
    dom.kpiScoreBadge.style.color = sim.resilienceColor;

    dom.popoverCov.textContent = `${sim.demandCoveragePct}% (Weighted: ${(sim.demandCoveragePct * 0.55).toFixed(1)})`;
    dom.popoverRel.textContent = `${sim.serviceReliabilityPct}% (Weighted: ${(sim.serviceReliabilityPct * 0.25).toFixed(1)})`;
    dom.popoverUtl.textContent = `${sim.harvestUtilizationPct}% (Weighted: ${(sim.harvestUtilizationPct * 0.20).toFixed(1)})`;

    dom.kpiScoreSub.textContent =
      sim.resilienceScore >= 80 ? 'High dry-season resilience and reliable coverage' :
      sim.resilienceScore >= 50 ? 'Moderate resilience; seasonal deficit risk' :
      'High vulnerability; requires supplementary water source';

    // School Days Covered
    dom.kpiDaysVal.textContent = sim.fullServiceSchoolDays.toLocaleString();
    dom.kpiDaysTotal.textContent = `/ ${sim.totalSchoolDays} days`;
    dom.kpiDaysPct.textContent = `${sim.serviceReliabilityPct}%`;

    // Delivered Rainwater
    dom.kpiDeliveredVal.textContent = sim.totalServed.toLocaleString();
    dom.kpiDemandPct.textContent = `${sim.demandCoveragePct}%`;

    // Overflow & First-Flush Diverted
    dom.kpiOverflowVal.textContent = sim.totalOverflow.toLocaleString();
    dom.kpiDivertedVal.textContent = sim.totalFirstFlushDiverted.toLocaleString();
  }

  /**
   * Renders the Before vs After Impact Comparison bars.
   */
  function renderBeforeVsAfter(simRwhOnly, simConservation) {
    // Active state highlighting
    dom.rowRainwaterOnly.classList.toggle('active-state', !state.inputs.conservationOn);
    dom.rowConservationPack.classList.toggle('active-state', state.inputs.conservationOn);

    // Row 2: Rainwater Only
    dom.barRainwaterOnly.style.width = `${simRwhOnly.demandCoveragePct}%`;
    dom.metricsRainwaterOnly.textContent = `${simRwhOnly.demandCoveragePct}% Met (${simRwhOnly.fullServiceSchoolDays} Covered Days)`;
    dom.subRainwaterOnly.textContent = `+${simRwhOnly.totalServed.toLocaleString()} Liters usable rainwater delivered`;

    // Row 3: Rainwater + Conservation
    const extraDays = Math.max(0, simConservation.fullServiceSchoolDays - simRwhOnly.fullServiceSchoolDays);
    dom.barConservationPack.style.width = `${simConservation.demandCoveragePct}%`;
    dom.metricsConservationPack.textContent = `${simConservation.demandCoveragePct}% Met (${simConservation.fullServiceSchoolDays} Covered Days)`;
    dom.subConservationPack.textContent = `+${extraDays} extra dry-season school days secured via low-flow aerators & leak audits`;
  }

  /**
   * Renders the SVG Architectural Cross-Section and playback scrubber stats.
   */
  function renderCrossSectionVisual() {
    if (!state.simulation) return;

    const mIdx = state.scrubberMonthIndex;
    const m = state.simulation.monthlySummaries[mIdx];
    const tankCap = state.simulation.tankCapacity;

    // 1. Text Labels
    dom.svgRoofAreaText.textContent = state.inputs.roofArea;
    dom.svgTankCapText.textContent = (tankCap / 1000).toFixed(1);

    // 2. Water Body in Cistern
    // Max tank fill height in SVG coordinates = 150px (y from 130 to 280)
    const fillRatio = tankCap > 0 ? Math.max(0, Math.min(1, m.endStorageLiters / tankCap)) : 0;
    const waterHeight = Math.max(3, Math.round(150 * fillRatio));
    const waterY = 280 - waterHeight;

    dom.svgTankWater.setAttribute('y', waterY);
    dom.svgTankWater.setAttribute('height', waterHeight);

    dom.svgWaterLevelLine.setAttribute('y1', waterY);
    dom.svgWaterLevelLine.setAttribute('y2', waterY);

    // Reposition gauge box so it is always legible
    const gaugeY = Math.max(135, Math.min(250, waterY - 14));
    dom.svgGaugeBox.setAttribute('y', gaugeY);
    dom.svgTankReadoutText.setAttribute('y', gaugeY + 16);
    dom.svgTankReadoutText.textContent = `${Math.round(m.endStorageLiters).toLocaleString()} L (${Math.round(fillRatio * 100)}%)`;

    // 3. Overflow Stream Visibility
    dom.svgOverflowStream.setAttribute('opacity', m.overflowLiters > 0 ? '1' : '0');

    // 4. Tap Stream & Shortage Alert
    const hasWater = m.endStorageLiters > 50 || m.servedLiters > 0;
    const isBreak = state.inputs.breakMonth > 0 && (mIdx + 1) === state.inputs.breakMonth;

    if (isBreak) {
      dom.svgTapStream.setAttribute('opacity', '0.2');
      dom.svgShortageAlert.setAttribute('opacity', '0');
    } else if (m.shortageDays > 0) {
      dom.svgTapStream.setAttribute('opacity', hasWater ? '0.4' : '0');
      dom.svgShortageAlert.setAttribute('opacity', '1');
    } else {
      dom.svgTapStream.setAttribute('opacity', '1');
      dom.svgShortageAlert.setAttribute('opacity', '0');
    }

    // 5. Raindrops in Sky (Dynamic Particle Density)
    renderRainParticles(m.rainMm);

    // 6. Scrubber Live Stats Grid
    dom.badgeScrubberMonth.textContent = m.monthName;
    dom.statMonthRain.textContent = `${m.rainMm.toFixed(1)} mm`;
    dom.statMonthStorage.textContent = `${Math.round(m.endStorageLiters).toLocaleString()} L (${Math.round(fillRatio * 100)}%)`;
    dom.statMonthOverflow.textContent = `${Math.round(m.overflowLiters).toLocaleString()} L`;

    if (isBreak) {
      dom.statMonthShortage.textContent = '0 days (Recess / Holiday)';
      dom.textMonthInsight.textContent =
        `Annual school break month: Daily WASH consumption is suspended, allowing rainfall to replenish storage before the next term begins.`;
    } else if (m.shortageDays > 0) {
      dom.statMonthShortage.textContent = `${m.shortageDays} days with deficit`;
      dom.textMonthInsight.textContent =
        `Dry-season depletion: Cistern storage is exhausted during this month, resulting in ${m.shortageDays} school days requiring backup water tankers or municipal supply.`;
    } else {
      dom.statMonthShortage.textContent = '0 days (Full 100% Service)';
      dom.textMonthInsight.textContent =
        m.overflowLiters > 0
          ? `High rainfall recharge: Inflow satisfies all ${m.schoolDays} school days and generates ${m.overflowLiters.toLocaleString()} L of excess overflow to the recharge soak pit.`
          : `Stable supply: Cistern carryover storage successfully meets 100% of student WASH needs throughout the month.`;
    }
  }

  /**
   * Generates SVG falling rain particles whose density scales with monthly rain mm.
   */
  function renderRainParticles(rainMm) {
    const group = dom.svgRaindropsGroup;
    group.innerHTML = '';

    if (rainMm <= 1.0) {
      return; // dry month, clear sky
    }

    // Determine drop count: 5 drops for 10 mm up to 45 drops for 200+ mm
    const dropCount = Math.min(45, Math.max(5, Math.round((rainMm / 200) * 45)));

    for (let i = 0; i < dropCount; i++) {
      // Spread across sky above the roof (x from 40 to 300, y from 15 to 90)
      const x1 = 40 + Math.random() * 260;
      const y1 = 15 + Math.random() * 70;
      const length = 6 + Math.random() * 8;
      const angleOffset = 2.5; // slight wind slant

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x1 + angleOffset);
      line.setAttribute('y2', y1 + length);
      line.setAttribute('stroke', '#38BDF8');
      line.setAttribute('stroke-width', rainMm > 100 ? '2' : '1.4');
      line.setAttribute('opacity', String(0.4 + Math.random() * 0.5));

      group.appendChild(line);
    }
  }

  /**
   * Initializes the Chart.js instances.
   */
  function initCharts() {
    if (!window.Chart) return;

    // Tab 1: 12-Month Storage & Rain Dynamics Chart
    const ctx1 = dom.canvasDynamics.getContext('2d');
    dynamicsChart = new Chart(ctx1, {
      type: 'bar',
      data: {
        labels: Hydrology.MONTH_SHORT,
        datasets: [
          {
            type: 'bar',
            label: 'Monthly Rainfall (mm)',
            data: new Array(12).fill(0),
            backgroundColor: 'rgba(56, 189, 248, 0.45)',
            borderColor: '#0284C7',
            borderWidth: 1.5,
            yAxisID: 'yRain',
            order: 2
          },
          {
            type: 'line',
            label: 'End-of-Month Storage (L)',
            data: new Array(12).fill(0),
            borderColor: '#0369A1',
            backgroundColor: 'rgba(3, 105, 161, 0.1)',
            borderWidth: 2.5,
            pointBackgroundColor: '#0369A1',
            pointRadius: 4,
            tension: 0.3,
            fill: false,
            yAxisID: 'yStorage',
            order: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: {
            bottom: 12,
            top: 6,
            left: 4,
            right: 6
          }
        },
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              boxWidth: 14,
              font: { family: 'Inter', size: 11, weight: 600 }
            }
          },
          tooltip: {
            callbacks: {
              label: function (context) {
                const val = context.parsed.y;
                return context.dataset.yAxisID === 'yRain'
                  ? `Rainfall: ${val.toFixed(1)} mm`
                  : `Storage: ${Math.round(val).toLocaleString()} L`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              font: { family: 'Inter', size: 11 },
              padding: 6,
              maxRotation: 0,
              autoSkip: false
            }
          },
          yRain: {
            type: 'linear',
            position: 'left',
            title: {
              display: true,
              text: 'Rainfall (mm)',
              font: { family: 'Inter', size: 11, weight: 600 }
            },
            min: 0,
            grid: { color: '#F1F5F9' },
            ticks: {
              callback: function (val) {
                return Math.round(Number(val));
              }
            }
          },
          yStorage: {
            type: 'linear',
            position: 'right',
            title: {
              display: true,
              text: 'Storage (Liters)',
              font: { family: 'Inter', size: 11, weight: 600 }
            },
            min: 0,
            grid: { display: false },
            ticks: {
              callback: function (val) {
                return Math.round(Number(val)).toLocaleString();
              }
            }
          }
        }
      }
    });

    // Tab 2: Tank Sizing Optimizer Chart
    const ctx2 = dom.canvasOptimizer.getContext('2d');
    optimizerChart = new Chart(ctx2, {
      type: 'line',
      data: {
        labels: Hydrology.TEST_TANK_CAPACITIES.map((c) => `${c / 1000} kL`),
        datasets: [
          {
            type: 'line',
            label: 'Demand Coverage (%)',
            data: [],
            borderColor: '#0F766E',
            backgroundColor: '#0F766E',
            borderWidth: 2.5,
            pointRadius: 5,
            pointHoverRadius: 7,
            yAxisID: 'yCoverage',
            tension: 0.25
          },
          {
            type: 'bar',
            label: 'Overflow Spilled (kL)',
            data: [],
            backgroundColor: 'rgba(203, 213, 225, 0.5)',
            borderColor: '#94A3B8',
            borderWidth: 1,
            yAxisID: 'yOverflow'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: {
            bottom: 12,
            top: 6,
            left: 4,
            right: 6
          }
        },
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              boxWidth: 14,
              font: { family: 'Inter', size: 11, weight: 600 }
            }
          }
        },
        scales: {
          x: {
            title: {
              display: true,
              text: 'Tested Cistern Volume (kL)',
              font: { family: 'Inter', size: 11, weight: 600 }
            },
            grid: { display: false },
            ticks: {
              font: { family: 'Inter', size: 11 },
              padding: 6,
              maxRotation: 0
            }
          },
          yCoverage: {
            type: 'linear',
            position: 'left',
            title: {
              display: true,
              text: 'Demand Coverage (%)',
              font: { family: 'Inter', size: 11, weight: 600 }
            },
            min: 0,
            max: 100,
            grid: { color: '#F1F5F9' }
          },
          yOverflow: {
            type: 'linear',
            position: 'right',
            title: {
              display: true,
              text: 'Overflow (kL)',
              font: { family: 'Inter', size: 11, weight: 600 }
            },
            min: 0,
            grid: { display: false }
          }
        }
      }
    });

    // Dismiss tooltips when tapping/clicking outside chart canvas on mobile
    document.addEventListener('pointerdown', (e) => {
      if (dynamicsChart && dom.canvasDynamics && !dom.canvasDynamics.contains(e.target)) {
        dynamicsChart.setActiveElements([], { x: 0, y: 0 });
        if (dynamicsChart.tooltip) {
          dynamicsChart.tooltip.setActiveElements([], { x: 0, y: 0 });
        }
        dynamicsChart.update('none');
      }
      if (optimizerChart && dom.canvasOptimizer && !dom.canvasOptimizer.contains(e.target)) {
        optimizerChart.setActiveElements([], { x: 0, y: 0 });
        if (optimizerChart.tooltip) {
          optimizerChart.tooltip.setActiveElements([], { x: 0, y: 0 });
        }
        optimizerChart.update('none');
      }
    });
  }

  /**
   * Updates Chart.js datasets with latest simulation & optimization results.
   */
  function updateCharts(sim, opt) {
    if (dynamicsChart && sim) {
      const rainData = sim.monthlySummaries.map((m) => m.rainMm);
      const storageData = sim.monthlySummaries.map((m) => m.endStorageLiters);

      dynamicsChart.data.datasets[0].data = rainData;
      dynamicsChart.data.datasets[1].data = storageData;
      dynamicsChart.options.scales.yStorage.max = Math.max(sim.tankCapacity * 1.1, 10000);
      dynamicsChart.update();

      // Dynamic engineering insight
      let peakMonth = sim.monthlySummaries[0];
      sim.monthlySummaries.forEach((m) => {
        if (m.inflowLiters > peakMonth.inflowLiters) peakMonth = m;
      });

      dom.textDynamicsSummary.textContent =
        `Storage peaks in ${peakMonth.monthName} (inflow: ${Math.round(peakMonth.inflowLiters).toLocaleString()} L). ` +
        (sim.totalOverflow > 0
          ? `A total of ${sim.totalOverflow.toLocaleString()} L of excess water overflows past the cistern, indicating potential to expand storage or recharge local groundwater.`
          : `Zero annual overflow occurred; the current cistern capacity captures 100% of all effective rooftop runoff.`);
    }

    if (optimizerChart && opt) {
      const coverageData = opt.sweepResults.map((r) => r.demandCoveragePct);
      const overflowData = opt.sweepResults.map((r) => r.overflowKL);

      optimizerChart.data.datasets[0].data = coverageData;
      optimizerChart.data.datasets[1].data = overflowData;

      // Highlight recommended tank with distinct point color
      const pointColors = opt.sweepResults.map((r) =>
        r.capacity === opt.recommendedCapacity ? '#B45309' : '#0F766E'
      );
      const pointRadii = opt.sweepResults.map((r) =>
        r.capacity === opt.recommendedCapacity ? 8 : 4
      );

      optimizerChart.data.datasets[0].pointBackgroundColor = pointColors;
      optimizerChart.data.datasets[0].pointRadius = pointRadii;
      optimizerChart.update();

      // Optimizer callout updates
      dom.optimizerRecommendationTitle.textContent = opt.isArid
        ? 'Notice: Rainwater Catchment Structurally Insufficient'
        : `Recommended Cistern Size: ${opt.recommendedCapacity.toLocaleString()} L (${opt.recommendedCapacityKL} kL)`;

      dom.optimizerRecommendationDesc.textContent = opt.recommendationReason;

      dom.btnApplyOptimalTank.textContent = `Apply Recommended Tank (${opt.recommendedCapacity.toLocaleString()} L)`;
      dom.btnApplyOptimalTank.style.display = opt.isArid ? 'none' : 'inline-flex';
    }
  }

  /**
   * Populates the dedicated printable proposal view.
   */
  function populatePrintReport(sim, simRwh, simCons, opt) {
    if (!dom.printSchoolName) return;

    dom.printSchoolName.textContent = state.schoolName;
    dom.printSchoolCoords.textContent = `Lat: ${state.lat.toFixed(4)}, Lon: ${state.lon.toFixed(4)}`;
    if (dom.printClimateZone) dom.printClimateZone.textContent = state.climateZone;
    dom.printDate.textContent = `Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`;

    dom.printRoofArea.textContent = `${state.inputs.roofArea} m²`;
    dom.printRoofType.textContent = state.inputs.roofType.toUpperCase();
    dom.printTankCap.textContent = `${state.inputs.tankCapacity.toLocaleString()} L`;
    if (dom.printFlushDepth) dom.printFlushDepth.textContent = `${state.inputs.firstFlushMm} mm`;
    dom.printStudents.textContent = state.inputs.students.toLocaleString();
    dom.printDailyDemand.textContent = `${state.inputs.demandPerPerson} L/person/day (${state.inputs.schoolDaysPerWeek} days/wk)`;
    if (dom.printDataSource) dom.printDataSource.textContent = state.rainfall.source === 'live' ? 'Open-Meteo ERA5 Archive' : 'Bundled Historical Climatology';
    if (dom.printAnnualRain) dom.printAnnualRain.textContent = `${state.rainfall.annualSumMm} mm/yr`;

    dom.printScore.textContent = `${sim.resilienceScore} / 100 (${sim.resilienceRating})`;
    dom.printScoreRating.textContent = sim.resilienceRating === 'High'
      ? 'High dry-season resilience and reliable coverage'
      : sim.resilienceRating === 'Moderate'
      ? 'Moderate resilience; potential dry-season vulnerability'
      : 'Low resilience; urgent need for additional catchment or tanker pairing';

    dom.printDays.textContent = `${sim.fullServiceSchoolDays} / ${sim.totalSchoolDays} school days (${sim.serviceReliabilityPct}%)`;
    dom.printHarvested.textContent = `${sim.totalServed.toLocaleString()} Liters (${sim.demandCoveragePct}% of demand)`;
    dom.printOverflow.textContent = `${sim.totalOverflow.toLocaleString()} Liters`;
    dom.printFlush.textContent = `${sim.totalFirstFlushDiverted.toLocaleString()} Liters`;

    dom.printRowRwhPct.textContent = `${simRwh.demandCoveragePct}%`;
    dom.printRowRwhDays.textContent = `${simRwh.fullServiceSchoolDays} Days`;

    dom.printRowConsPct.textContent = `${simCons.demandCoveragePct}%`;
    dom.printRowConsDays.textContent = `${simCons.fullServiceSchoolDays} Days`;

    if (opt && dom.printOptTank && dom.printOptDesc) {
      dom.printOptTank.textContent = `${opt.recommendedCapacity.toLocaleString()} L (${opt.recommendedCapacityKL} kL)`;
      dom.printOptDesc.textContent = opt.recommendationReason;
    }

    if (dom.printDroughtStatus) {
      dom.printDroughtStatus.textContent = state.inputs.droughtReduction > 0
        ? `Drought stress-test ACTIVE: -${Math.round(state.inputs.droughtReduction * 100)}% rainfall reduction applied across all 365 days.`
        : `Standard baseline: Evaluated against unreduced 365-day historical precipitation.`;
    }
  }

  /**
   * Animation & Playback controls for the 12-month cross-section scrubber.
   */
  function togglePlayback() {
    if (state.isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  }

  function startPlayback() {
    state.isPlaying = true;
    dom.btnPlaybackToggle.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="4" width="4" height="16"/>
        <rect x="14" y="4" width="4" height="16"/>
      </svg>
      Pause (Month ${state.scrubberMonthIndex + 1})
    `;

    // Step every 750ms
    state.playTimer = setInterval(() => {
      let nextMonth = state.scrubberMonthIndex + 1;
      if (nextMonth > 11) {
        // Reached December, stop
        stopPlayback();
        return;
      }
      setScrubberMonth(nextMonth);
    }, 750);
  }

  function stopPlayback() {
    state.isPlaying = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    dom.btnPlaybackToggle.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
        <polygon points="5 3 19 12 5 21 5 3"/>
      </svg>
      Play Full Year (Jan–Dec)
    `;
  }

  function setScrubberMonth(monthIndex) {
    state.scrubberMonthIndex = Math.max(0, Math.min(11, monthIndex));
    dom.sliderMonthScrubber.value = state.scrubberMonthIndex + 1;
    dom.badgeScrubberMonth.textContent = Hydrology.MONTH_NAMES[state.scrubberMonthIndex];
    renderCrossSectionVisual();
  }

  /**
   * Encodes active configuration into URL query parameters, updates browser history,
   * copies link to clipboard, and provides a 2-second "Link Copied!" visual indicator.
   */
  function handleShareLink() {
    try {
      const params = new URLSearchParams();

      if (state.activePresetId) {
        params.set('preset', state.activePresetId);
      } else {
        params.set('lat', state.lat.toFixed(4));
        params.set('lon', state.lon.toFixed(4));
      }

      params.set('roof', state.inputs.roofArea);
      params.set('mat', state.inputs.roofType);
      params.set('flush', state.inputs.firstFlushMm);
      params.set('students', state.inputs.students);
      params.set('demand', state.inputs.demandPerPerson);
      params.set('days', state.inputs.schoolDaysPerWeek);
      params.set('break', state.inputs.breakMonth);
      params.set('tank', state.inputs.tankCapacity);
      params.set('cons', state.inputs.conservationOn ? '1' : '0');
      params.set('carry', state.inputs.steadyStateStart ? '1' : '0');
      params.set('drought', state.inputs.droughtReduction);

      const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;

      // Update URL without triggering reload
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', `?${params.toString()}`);
      }

      const origHtml = dom.btnShareLink.innerHTML;

      function fallbackCopy(text) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        try {
          document.execCommand('copy');
        } catch (err) {
          console.warn('Fallback clipboard copy failed:', err);
        }
        document.body.removeChild(textarea);
      }

      const copyPromise = (navigator.clipboard && navigator.clipboard.writeText)
        ? navigator.clipboard.writeText(shareUrl)
        : Promise.resolve(fallbackCopy(shareUrl));

      copyPromise.then(() => {
        dom.btnShareLink.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Link Copied!
        `;
        dom.btnShareLink.classList.add('btn-copied');
        setTimeout(() => {
          dom.btnShareLink.innerHTML = origHtml;
          dom.btnShareLink.classList.remove('btn-copied');
        }, 2000);
      }).catch(() => {
        fallbackCopy(shareUrl);
        dom.btnShareLink.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Link Copied!
        `;
        dom.btnShareLink.classList.add('btn-copied');
        setTimeout(() => {
          dom.btnShareLink.innerHTML = origHtml;
          dom.btnShareLink.classList.remove('btn-copied');
        }, 2000);
      });
    } catch (err) {
      console.warn('Share link generation failed:', err);
    }
  }

  /**
   * Binds all UI events and controls.
   */
  function bindEvents() {
    // 1. Methodology Modal
    dom.btnMethodology.addEventListener('click', () => {
      dom.modalMethodology.classList.add('open');
      dom.btnCloseModal.focus();
    });

    dom.btnCloseModal.addEventListener('click', () => {
      dom.modalMethodology.classList.remove('open');
    });

    dom.modalMethodology.addEventListener('click', (e) => {
      if (e.target === dom.modalMethodology) {
        dom.modalMethodology.classList.remove('open');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dom.modalMethodology.classList.contains('open')) {
        dom.modalMethodology.classList.remove('open');
      }
    });

    // 2. Share Link Button
    if (dom.btnShareLink) {
      dom.btnShareLink.addEventListener('click', handleShareLink);
    }

    // 3. Print Button (ensures fresh calculations before print dialog)
    dom.btnPrint.addEventListener('click', () => {
      recalculate();
      window.print();
    });

    // 4. Preset Buttons
    Object.keys(dom.presets).forEach((key) => {
      const btn = dom.presets[key];
      btn.addEventListener('click', () => {
        loadPresetData(key, true);
        fetchOpenMeteoRainfall(state.lat, state.lon);
      });
    });

    // 4. Map Drawer Toggle
    dom.btnToggleMap.addEventListener('click', () => {
      const isCollapsed = dom.mapDrawerBody.classList.toggle('collapsed');
      dom.btnToggleMap.textContent = isCollapsed ? 'Show Map ▼' : 'Hide Map ▲';
      dom.btnToggleMap.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

      if (!isCollapsed && mapInstance) {
        setTimeout(() => mapInstance.invalidateSize(), 150);
      }
    });

    // 5. Coords input & button
    dom.btnLoadCoords.addEventListener('click', () => {
      const lat = parseFloat(dom.inputLat.value);
      const lon = parseFloat(dom.inputLon.value);
      if (!isNaN(lat) && !isNaN(lon)) {
        handleNewCoordinates(lat, lon);
      }
    });

    // 6. Geolocation ("Use My Location")
    dom.btnGeo.addEventListener('click', () => {
      if (navigator.geolocation) {
        dom.btnGeo.textContent = 'Locating...';
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            dom.btnGeo.innerHTML = `
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="22" y1="12" x2="18" y2="12"/>
                <line x1="6" y1="12" x2="2" y2="12"/>
                <line x1="12" y1="6" x2="12" y2="2"/>
                <line x1="12" y1="22" x2="12" y2="18"/>
              </svg> Use My Location`;
            handleNewCoordinates(pos.coords.latitude, pos.coords.longitude);
          },
          (err) => {
            alert('Location access denied or unavailable. Please click on the map.');
            dom.btnGeo.innerHTML = `
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="22" y1="12" x2="18" y2="12"/>
                <line x1="6" y1="12" x2="2" y2="12"/>
                <line x1="12" y1="6" x2="12" y2="2"/>
                <line x1="12" y1="22" x2="12" y2="18"/>
              </svg> Use My Location`;
          },
          { timeout: 7000 }
        );
      }
    });

    // 7. Roof Area Slider & Chips
    dom.sliderRoofArea.addEventListener('input', (e) => {
      state.inputs.roofArea = Number(e.target.value);
      dom.valRoofArea.textContent = state.inputs.roofArea.toLocaleString();
      recalculate();
    });

    document.querySelectorAll('.chip-btn[data-roof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.roof);
        state.inputs.roofArea = val;
        dom.sliderRoofArea.value = val;
        dom.valRoofArea.textContent = val.toLocaleString();
        recalculate();
      });
    });

    // 8. Roof Material
    dom.selectRoofType.addEventListener('change', (e) => {
      state.inputs.roofType = e.target.value;
      recalculate();
    });

    // 9. First-Flush Diversion
    dom.flushBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const flushVal = Number(btn.dataset.flush);
        state.inputs.firstFlushMm = flushVal;
        dom.flushBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        dom.valFirstFlush.textContent = `${flushVal} mm`;
        recalculate();
      });
    });

    // 10. Student Count
    dom.sliderStudents.addEventListener('input', (e) => {
      state.inputs.students = Number(e.target.value);
      dom.valStudents.textContent = state.inputs.students.toLocaleString();
      recalculate();
    });

    // 11. Daily Demand & Chips
    dom.sliderDemand.addEventListener('input', (e) => {
      state.inputs.demandPerPerson = Number(e.target.value);
      dom.valDemand.textContent = state.inputs.demandPerPerson;
      recalculate();
    });

    document.querySelectorAll('.chip-btn[data-demand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.demand);
        state.inputs.demandPerPerson = val;
        dom.sliderDemand.value = val;
        dom.valDemand.textContent = val;
        recalculate();
      });
    });

    // 12. Operating Days per Week
    dom.daysBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.days);
        state.inputs.schoolDaysPerWeek = days;
        dom.daysBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        dom.valDaysPerWeek.textContent = `${days} Days/Wk`;
        recalculate();
      });
    });

    // 13. Break Month
    dom.selectBreakMonth.addEventListener('change', (e) => {
      state.inputs.breakMonth = Number(e.target.value);
      recalculate();
    });

    // 14. Cistern Capacity Slider
    dom.sliderTankCapacity.addEventListener('input', (e) => {
      const cap = Number(e.target.value);
      state.inputs.tankCapacity = cap;
      dom.valTankCapacity.textContent = cap.toLocaleString();
      dom.valTankKL.textContent = (cap / 1000).toFixed(1);
      recalculate();
    });

    // 15. Toggles (Conservation & Carryover)
    dom.toggleConservation.addEventListener('change', (e) => {
      state.inputs.conservationOn = e.target.checked;
      recalculate();
    });

    dom.toggleCarryover.addEventListener('change', (e) => {
      state.inputs.steadyStateStart = e.target.checked;
      recalculate();
    });

    // 16. Drought Stress-Test Buttons
    dom.droughtBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = Number(btn.dataset.drought);
        state.inputs.droughtReduction = d;
        dom.droughtBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const pct = Math.round(d * 100);
        dom.valDrought.textContent = pct === 0 ? 'Baseline (0%)' : `-${pct}% Stress`;
        recalculate();
      });
    });

    // 17. Score Breakdown Popover Trigger
    dom.btnScoreInfo.addEventListener('click', (e) => {
      e.stopPropagation();
      dom.scorePopover.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!dom.scorePopover.contains(e.target) && e.target !== dom.btnScoreInfo) {
        dom.scorePopover.classList.remove('open');
      }
    });

    // 18. Scrubber & Playback
    dom.sliderMonthScrubber.addEventListener('input', (e) => {
      if (state.isPlaying) stopPlayback();
      setScrubberMonth(Number(e.target.value) - 1);
    });

    dom.btnPlaybackToggle.addEventListener('click', togglePlayback);

    dom.btnPlaybackReset.addEventListener('click', () => {
      stopPlayback();
      setScrubberMonth(0);
    });

    // 19. Tab Navigation
    dom.tabDynamicsBtn.addEventListener('click', () => {
      dom.tabDynamicsBtn.classList.add('active');
      dom.tabDynamicsBtn.setAttribute('aria-selected', 'true');
      dom.tabOptimizerBtn.classList.remove('active');
      dom.tabOptimizerBtn.setAttribute('aria-selected', 'false');

      dom.paneDynamics.classList.remove('hidden');
      dom.paneOptimizer.classList.add('hidden');
    });

    dom.tabOptimizerBtn.addEventListener('click', () => {
      dom.tabOptimizerBtn.classList.add('active');
      dom.tabOptimizerBtn.setAttribute('aria-selected', 'true');
      dom.tabDynamicsBtn.classList.remove('active');
      dom.tabDynamicsBtn.setAttribute('aria-selected', 'false');

      dom.paneOptimizer.classList.remove('hidden');
      dom.paneDynamics.classList.add('hidden');

      if (optimizerChart) {
        optimizerChart.resize();
      }
    });

    // 20. Apply Recommended Tank Button
    dom.btnApplyOptimalTank.addEventListener('click', () => {
      if (state.optimization && state.optimization.recommendedCapacity) {
        const cap = state.optimization.recommendedCapacity;
        state.inputs.tankCapacity = cap;
        dom.sliderTankCapacity.value = cap;
        dom.valTankCapacity.textContent = cap.toLocaleString();
        dom.valTankKL.textContent = (cap / 1000).toFixed(1);
        recalculate();
      }
    });

    // Window resize handler for Leaflet
    window.addEventListener('resize', () => {
      if (mapInstance) {
        mapInstance.invalidateSize();
      }
    });
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
