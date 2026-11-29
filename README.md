# RoofWell — School Rainwater & WASH Resilience Planner

**Live Demo:** https://ruchir-gupta.github.io/roofwell/

RoofWell is a free, client-side hydrological planning tool built for schools and aligned with **SDG 6 (Clean Water & Sanitation)**, **SDG 4 (Quality Education)**, and **SDG 13 (Climate Action)**.

## Key Features
- **Real 365-Day Rainfall Data:** 4 global school presets (Jaipur, Cape Town, Nairobi, Lima) plus interactive Leaflet map clicks powered by the **Open-Meteo Historical Archive API**, with deterministic offline climate baselines.
- **School-Schedule Mass-Balance Engine:** Models daily roof runoff, first-flush diversion, tank overflow, active school-day WASH demand, and weekend/break recharge.
- **Animated Cross-Section:** Interactive SVG with **Play Full Year (Jan–Dec)** playback showing seasonal fill, overflow, and dry-season deficits.
- **Tank Optimizer & Stress-Test:** Diminishing-returns elbow curve to recommend a right-sized cistern, Before-vs-After WASH conservation comparison, and hypothetical `-20%` / `-40%` drought stress-testing.
- **Printable Proposal & Shareable Links:** 1-click `@media print` school planning brief and URL state sharing.

## Tech Stack
HTML5, CSS3, Vanilla JavaScript, Chart.js, Leaflet.js, OpenStreetMap, Open-Meteo API, GitHub Pages.

## Honest Limitations
Uses historical daily precipitation (not future weather forecasts) and standard literature runoff coefficients. Harvested rainwater requires proper filtration and disinfection before drinking, and a civil engineer should verify structural loads before installation.
