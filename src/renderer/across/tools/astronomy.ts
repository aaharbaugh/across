import type { ToolResult } from './types'

// ─── Planet data ──────────────────────────────────────────────────────────────

interface PlanetData {
  name: string
  distanceAU: number
  orbitalPeriodYears: number
  diameterKm: number
  moons: number
  gravityRelative: number // surface gravity, Earth = 1.0
  color: string
  description: string
}

const EARTH_DIAMETER_KM = 12756

const PLANETS: Record<string, PlanetData> = {
  mercury: {
    name: 'Mercury', distanceAU: 0.387, orbitalPeriodYears: 0.241,
    diameterKm: 4879, moons: 0, gravityRelative: 0.38, color: '#a8a8a8',
    description: 'Closest planet to the Sun. Temperature swings from −180 °C to 430 °C with no atmosphere to buffer them.',
  },
  venus: {
    name: 'Venus', distanceAU: 0.723, orbitalPeriodYears: 0.615,
    diameterKm: 12104, moons: 0, gravityRelative: 0.91, color: '#e8cda0',
    description: 'Hottest planet (465 °C average) due to a runaway greenhouse effect. Rotates backwards and very slowly.',
  },
  earth: {
    name: 'Earth', distanceAU: 1.0, orbitalPeriodYears: 1.0,
    diameterKm: 12756, moons: 1, gravityRelative: 1.0, color: '#4b9cd3',
    description: 'The only known planet with liquid water on its surface and confirmed life.',
  },
  mars: {
    name: 'Mars', distanceAU: 1.524, orbitalPeriodYears: 1.881,
    diameterKm: 6792, moons: 2, gravityRelative: 0.38, color: '#c1440e',
    description: 'Home to Olympus Mons (22 km tall) and Valles Marineris (4,000 km long). Thin CO₂ atmosphere.',
  },
  jupiter: {
    name: 'Jupiter', distanceAU: 5.203, orbitalPeriodYears: 11.86,
    diameterKm: 142984, moons: 95, gravityRelative: 2.53, color: '#c88b3a',
    description: 'Largest planet — 1,300 Earths fit inside. The Great Red Spot is a storm >350 years old.',
  },
  saturn: {
    name: 'Saturn', distanceAU: 9.537, orbitalPeriodYears: 29.46,
    diameterKm: 120536, moons: 146, gravityRelative: 1.07, color: '#e4d191',
    description: 'Its spectacular rings are made mostly of ice and rock. Less dense than liquid water.',
  },
  uranus: {
    name: 'Uranus', distanceAU: 19.19, orbitalPeriodYears: 84.01,
    diameterKm: 51118, moons: 28, gravityRelative: 0.89, color: '#7de8e8',
    description: 'An ice giant tilted 98° — it rolls around the Sun on its side. Coldest planetary atmosphere at −224 °C.',
  },
  neptune: {
    name: 'Neptune', distanceAU: 30.07, orbitalPeriodYears: 164.8,
    diameterKm: 49528, moons: 16, gravityRelative: 1.14, color: '#4b70dd',
    description: 'Windiest planet — gusts up to 2,100 km/h. Has a Great Dark Spot analogous to Jupiter\'s storm.',
  },
  pluto: {
    name: 'Pluto', distanceAU: 39.48, orbitalPeriodYears: 248.0,
    diameterKm: 2376, moons: 5, gravityRelative: 0.063, color: '#c8a87a',
    description: 'Dwarf planet in the Kuiper Belt. Its moon Charon is so large the two orbit a shared center of mass.',
  },
  moon: {
    name: 'The Moon', distanceAU: 0.00257, orbitalPeriodYears: 0.0748,
    diameterKm: 3474, moons: 0, gravityRelative: 0.165, color: '#d4d4d4',
    description: "Earth's only natural satellite. Tidally locked so we always see the same face. Surface temperature swings from −173 °C (night) to 127 °C (day).",
  },
  sun: {
    name: 'The Sun', distanceAU: 0, orbitalPeriodYears: 0,
    diameterKm: 1392700, moons: 0, gravityRelative: 27.9, color: '#FDB813',
    description: 'A G-type main-sequence star at the center of our solar system. Contains 99.86% of the solar system\'s total mass. Surface temperature ~5,500 °C; core reaches 15 million °C.',
  },
}

// ─── Tools ────────────────────────────────────────────────────────────────────

/**
 * Look up a solar system planet by name.
 * Sets: planetName, distanceAU, orbitalPeriodYears, diameterKm, moons,
 *       gravityRelative, sizeVsEarth
 */
export async function astronomy_planet(args: Record<string, unknown>): Promise<ToolResult> {
  const key = (typeof args.planet === 'string' ? args.planet : '').toLowerCase().trim()
  const planet = PLANETS[key]

  if (!planet) {
    const available = Object.keys(PLANETS).join(', ')
    return {
      variables: { astronomyError: `Unknown planet "${args.planet}". Available: ${available}` },
      blocks: [{
        type: 'info_card',
        title: 'Planet Not Found',
        body: `"${args.planet}" is not recognised. Try: ${available}`,
        variant: 'error',
      }],
    }
  }

  const sizeVsEarth = +(planet.diameterKm / EARTH_DIAMETER_KM).toFixed(2)

  return {
    variables: {
      planetName: planet.name,
      distanceAU: planet.distanceAU,
      orbitalPeriodYears: planet.orbitalPeriodYears,
      diameterKm: planet.diameterKm,
      moons: planet.moons,
      gravityRelative: planet.gravityRelative,
      sizeVsEarth,
    },
    blocks: [{
      type: 'planet_card',
      name: planet.name,
      distanceAU: planet.distanceAU,
      orbitalPeriodYears: planet.orbitalPeriodYears,
      diameterKm: planet.diameterKm,
      moons: planet.moons,
      gravityRelative: planet.gravityRelative,
      sizeVsEarth,
      color: planet.color,
      description: planet.description,
    }],
  }
}

/**
 * Compare two planets side-by-side (size, gravity, distance).
 * Sets: planet1Name, planet2Name, sizeDiffFactor, gravityDiffFactor,
 *       distanceDiffFactor (planet2 / planet1 ratios)
 */
export async function astronomy_compare(args: Record<string, unknown>): Promise<ToolResult> {
  const key1 = (typeof args.planet1 === 'string' ? args.planet1 : '').toLowerCase().trim()
  const key2 = (typeof args.planet2 === 'string' ? args.planet2 : '').toLowerCase().trim()
  const p1 = PLANETS[key1]
  const p2 = PLANETS[key2]

  if (!p1 || !p2) {
    const missing = !p1 ? args.planet1 : args.planet2
    return {
      variables: { astronomyError: `Unknown planet "${missing}"` },
      blocks: [{ type: 'info_card', title: 'Planet Not Found', body: `Unknown: "${missing}"`, variant: 'error' }],
    }
  }

  const sizeFactor = +(p2.diameterKm / p1.diameterKm).toFixed(2)
  const gravityFactor = +(p2.gravityRelative / p1.gravityRelative).toFixed(2)
  const distanceFactor = +(p2.distanceAU / p1.distanceAU).toFixed(2)

  const size1Ve = +(p1.diameterKm / EARTH_DIAMETER_KM).toFixed(2)
  const size2Ve = +(p2.diameterKm / EARTH_DIAMETER_KM).toFixed(2)

  return {
    variables: {
      planet1Name: p1.name, planet2Name: p2.name,
      sizeDiffFactor: sizeFactor,
      gravityDiffFactor: gravityFactor,
      distanceDiffFactor: distanceFactor,
    },
    blocks: [
      {
        type: 'planet_compare',
        planet1: { name: p1.name, distanceAU: p1.distanceAU, orbitalPeriodYears: p1.orbitalPeriodYears, diameterKm: p1.diameterKm, moons: p1.moons, gravityRelative: p1.gravityRelative, sizeVsEarth: size1Ve, color: p1.color, description: p1.description },
        planet2: { name: p2.name, distanceAU: p2.distanceAU, orbitalPeriodYears: p2.orbitalPeriodYears, diameterKm: p2.diameterKm, moons: p2.moons, gravityRelative: p2.gravityRelative, sizeVsEarth: size2Ve, color: p2.color, description: p2.description },
        sizeFactor,
        gravityFactor,
        distanceFactor,
      },
    ],
  }
}
