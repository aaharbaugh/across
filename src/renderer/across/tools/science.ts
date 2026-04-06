import type { ToolHandler, ToolResult } from './types'

const CPK_COLORS: Record<string, string> = {
  H: '#ffffff', C: '#404040', N: '#3050f8', O: '#ff0d0d',
  S: '#ffff30', P: '#ff8000', F: '#90e050', Cl: '#1ff01f',
  Br: '#a62929', I: '#940094', Fe: '#e06633', Ca: '#3dff00',
  Mg: '#8aff00', Na: '#ab5cf2', K: '#8f40d4', Zn: '#7d80b0',
  Cu: '#c88033', default: '#cccccc',
}
function cpkColor(element: string): string { return CPK_COLORS[element] ?? CPK_COLORS['default'] }

const ELEMENT_RADIUS: Record<string, number> = {
  H: 0.12, C: 0.22, N: 0.20, O: 0.20, S: 0.28, P: 0.26,
  F: 0.18, Cl: 0.25, Br: 0.28, I: 0.32, Fe: 0.26, Ca: 0.30,
  Mg: 0.28, Na: 0.30, K: 0.34, default: 0.22,
}
function elemRadius(element: string): number { return ELEMENT_RADIUS[element] ?? ELEMENT_RADIUS['default'] }

const ATOMIC_NUM_TO_SYMBOL: Record<number, string> = {
  1: 'H', 2: 'He', 3: 'Li', 4: 'Be', 5: 'B', 6: 'C', 7: 'N', 8: 'O',
  9: 'F', 10: 'Ne', 11: 'Na', 12: 'Mg', 13: 'Al', 14: 'Si', 15: 'P',
  16: 'S', 17: 'Cl', 18: 'Ar', 19: 'K', 20: 'Ca', 26: 'Fe', 29: 'Cu',
  30: 'Zn', 35: 'Br', 53: 'I',
}

// ─── RCSB PDB Molecule ──────────────────────────────────────────────────────

export const pdb_molecule: ToolHandler = async (args) => {
  const pdbId = (args.pdbId as string ?? '1CRN').toUpperCase()
  const url = `https://files.rcsb.org/download/${pdbId}.pdb`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`PDB fetch failed: ${res.status}`)
  const text = await res.text()

  const atoms: { x: number; y: number; z: number; element: string }[] = []
  const bonds: { a: number; b: number }[] = []

  for (const line of text.split('\n')) {
    const rec = line.substring(0, 6).trim()
    if (rec !== 'ATOM' && rec !== 'HETATM') continue
    const x = parseFloat(line.substring(30, 38))
    const y = parseFloat(line.substring(38, 46))
    const z = parseFloat(line.substring(46, 54))
    const elemRaw = line.substring(76, 78).trim()
    const element = elemRaw || line.substring(12, 14).trim().replace(/[0-9]/g, '').substring(0, 1) || 'C'
    if (!isNaN(x)) atoms.push({ x, y, z, element })
  }

  const bondSet = new Set<string>()
  for (const line of text.split('\n')) {
    if (!line.startsWith('CONECT')) continue
    const cols = line.trim().split(/\s+/).map(Number)
    const a0 = cols[1] - 1
    for (let i = 2; i < cols.length; i++) {
      const a1 = cols[i] - 1
      if (!isNaN(a0) && !isNaN(a1) && a0 >= 0 && a1 >= 0 && a0 < atoms.length && a1 < atoms.length) {
        const key = `${Math.min(a0, a1)}-${Math.max(a0, a1)}`
        bondSet.add(key)
      }
    }
  }
  for (const key of bondSet) {
    const [a, b] = key.split('-').map(Number)
    bonds.push({ a, b })
  }

  if (atoms.length === 0) throw new Error(`No atoms found in ${pdbId}`)
  const cx = atoms.reduce((s, a) => s + a.x, 0) / atoms.length
  const cy = atoms.reduce((s, a) => s + a.y, 0) / atoms.length
  const cz = atoms.reduce((s, a) => s + a.z, 0) / atoms.length

  const sample = atoms.length > 500 ? atoms.filter((_, i) => i % Math.ceil(atoms.length / 500) === 0) : atoms
  const scale = 0.25

  const objects = sample.map((atom, i) => ({
    id: `atom_${i}`,
    geometry: { type: 'sphere', radius: elemRadius(atom.element) },
    material: { type: 'standard', color: cpkColor(atom.element), metalness: 0.1, roughness: 0.6 },
    position: [(atom.x - cx) * scale, (atom.y - cy) * scale, (atom.z - cz) * scale] as [number, number, number],
  }))

  const bondObjs = bonds.slice(0, 200).map((bond, i) => {
    const a = atoms[bond.a]
    const b = atoms[bond.b]
    return {
      id: `bond_${i}`,
      geometry: {
        type: 'tube',
        from: [(a.x - cx) * scale, (a.y - cy) * scale, (a.z - cz) * scale] as [number, number, number],
        to: [(b.x - cx) * scale, (b.y - cy) * scale, (b.z - cz) * scale] as [number, number, number],
        radius: 0.04,
      },
      material: { type: 'standard', color: '#888888', metalness: 0.2, roughness: 0.7 },
    }
  })

  const scene = {
    background: '#0a0a1a',
    camera: { position: [0, 0, 10] as [number, number, number], fov: 50 },
    orbitControls: true,
    lights: [
      { type: 'ambient', color: '#ffffff', intensity: 0.6 },
      { type: 'directional', color: '#ffffff', intensity: 0.8, position: [5, 10, 5] as [number, number, number] },
      { type: 'point', color: '#4488ff', intensity: 0.4, position: [-5, -5, 5] as [number, number, number] },
    ],
    objects: [...objects, ...bondObjs],
  }

  const result: ToolResult = {
    blocks: [
      {
        type: 'info_card',
        title: `${pdbId} — PDB Structure`,
        body: `Loaded ${atoms.length} atoms. Rotate with mouse drag, zoom with scroll wheel.`,
        variant: 'accent',
      },
      { type: 'three_scene', scene, label: pdbId },
    ],
    variables: { pdbId, atomCount: atoms.length },
  }
  return result
}

// ─── PubChem Small Molecule ─────────────────────────────────────────────────

export const pubchem_molecule: ToolHandler = async (args) => {
  const name = (args.molecule as string ?? 'caffeine').toLowerCase()

  const cidUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/cids/JSON`
  const cidRes = await fetch(cidUrl)
  if (!cidRes.ok) throw new Error(`PubChem name lookup failed: ${cidRes.status}`)
  const cidData = await cidRes.json() as { IdentifierList?: { CID: number[] } }
  const cid = cidData.IdentifierList?.CID?.[0]
  if (!cid) throw new Error(`Molecule not found: ${name}`)

  const confUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/JSON?record_type=3d`
  const confRes = await fetch(confUrl)
  if (!confRes.ok) throw new Error(`PubChem 3D fetch failed: ${confRes.status}`)
  const confData = await confRes.json() as {
    PC_Compounds: Array<{
      atoms: { aid: number[]; element: number[] }
      bonds?: { aid1: number[]; aid2: number[] }
      coords: Array<{ conformers: Array<{ x: number[]; y: number[]; z?: number[] }> }>
    }>
  }

  const compound = confData.PC_Compounds?.[0]
  if (!compound) throw new Error('No compound data')
  const coords3d = compound.coords?.[0]?.conformers?.[0]
  if (!coords3d) throw new Error('No 3D coordinates available')

  const atomElements = compound.atoms.element.map((n) => ATOMIC_NUM_TO_SYMBOL[n] ?? 'C')
  const xs = coords3d.x
  const ys = coords3d.y
  const zs = coords3d.z ?? atomElements.map(() => 0)

  const cx = xs.reduce((s, v) => s + v, 0) / xs.length
  const cy = ys.reduce((s, v) => s + v, 0) / ys.length
  const cz = zs.reduce((s, v) => s + v, 0) / zs.length
  const scale = 0.8

  const atomObjs = atomElements.map((el, i) => ({
    id: `atom_${i}`,
    geometry: { type: 'sphere', radius: elemRadius(el) },
    material: { type: 'standard', color: cpkColor(el), metalness: 0.1, roughness: 0.6 },
    position: [(xs[i] - cx) * scale, (ys[i] - cy) * scale, (zs[i] - cz) * scale] as [number, number, number],
  }))

  const bondObjs: unknown[] = []
  if (compound.bonds) {
    const { aid1, aid2 } = compound.bonds
    for (let i = 0; i < aid1.length; i++) {
      const ia = aid1[i] - 1
      const ib = aid2[i] - 1
      if (ia < 0 || ib < 0 || ia >= xs.length || ib >= xs.length) continue
      bondObjs.push({
        id: `bond_${i}`,
        geometry: {
          type: 'tube',
          from: [(xs[ia] - cx) * scale, (ys[ia] - cy) * scale, (zs[ia] - cz) * scale] as [number, number, number],
          to: [(xs[ib] - cx) * scale, (ys[ib] - cy) * scale, (zs[ib] - cz) * scale] as [number, number, number],
          radius: 0.05,
        },
        material: { type: 'standard', color: '#aaaaaa', metalness: 0.2, roughness: 0.6 },
      })
    }
  }

  const scene = {
    background: '#0a0a1a',
    camera: { position: [0, 0, 8] as [number, number, number], fov: 50 },
    orbitControls: true,
    lights: [
      { type: 'ambient', color: '#ffffff', intensity: 0.6 },
      { type: 'directional', color: '#ffffff', intensity: 0.9, position: [5, 10, 5] as [number, number, number] },
      { type: 'point', color: '#88aaff', intensity: 0.3, position: [-4, -4, 4] as [number, number, number] },
    ],
    objects: [...atomObjs, ...bondObjs],
  }

  const displayName = name.charAt(0).toUpperCase() + name.slice(1)
  const result: ToolResult = {
    blocks: [
      {
        type: 'info_card',
        title: `${displayName} — CID ${cid}`,
        body: `${atomElements.length} atoms. Drag to rotate, scroll to zoom. H=white, C=gray, N=blue, O=red, S=yellow.`,
        variant: 'accent',
      },
      { type: 'three_scene', scene, label: name },
    ],
    variables: { cid, moleculeName: name, atomCount: atomElements.length },
  }
  return result
}

// ─── USGS Earthquakes Globe ─────────────────────────────────────────────────

export const usgs_earthquakes: ToolHandler = async (args) => {
  const minMag = (args.minMagnitude as number) ?? 5.0
  const period = (args.period as string) ?? 'week'
  const validPeriod = ['day', 'week', 'month'].includes(period) ? period : 'week'

  const url = `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_${validPeriod}.geojson`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`USGS fetch failed: ${res.status}`)

  const data = await res.json() as {
    features: Array<{
      properties: { mag: number; place: string; time: number }
      geometry: { coordinates: [number, number, number] }
    }>
  }

  const quakes = data.features.filter((f) => (f.properties.mag ?? 0) >= minMag)
  const R = 3.0

  function latLonToVec(lat: number, lon: number, r: number): [number, number, number] {
    const phi = (90 - lat) * (Math.PI / 180)
    const theta = (lon + 180) * (Math.PI / 180)
    return [-(r * Math.sin(phi) * Math.cos(theta)), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)]
  }

  const objects: unknown[] = [
    {
      id: 'globe',
      geometry: { type: 'sphere', radius: R },
      material: { type: 'standard', color: '#1a4a7a', metalness: 0.1, roughness: 0.8 },
      position: [0, 0, 0] as [number, number, number],
    },
    {
      id: 'globe_wire',
      geometry: { type: 'sphere', radius: R + 0.01 },
      material: { type: 'basic', color: '#2266aa', wireframe: true, opacity: 0.15, transparent: true },
      position: [0, 0, 0] as [number, number, number],
    },
  ]

  for (let i = 0; i < Math.min(quakes.length, 300); i++) {
    const q = quakes[i]
    const [lon, lat] = q.geometry.coordinates
    const mag = q.properties.mag ?? 5
    const pos = latLonToVec(lat, lon, R + 0.05)
    const size = Math.max(0.03, (mag - 4) * 0.06)
    const color = mag >= 7 ? '#ff2200' : mag >= 6 ? '#ff8800' : mag >= 5 ? '#ffcc00' : '#44ff44'
    objects.push({
      id: `quake_${i}`,
      geometry: { type: 'sphere', radius: size },
      material: { type: 'standard', color, emissive: color, emissiveIntensity: 0.6, metalness: 0, roughness: 0.5 },
      position: pos,
    })
  }

  const scene = {
    background: '#020408',
    camera: { position: [0, 0, 8] as [number, number, number], fov: 50 },
    orbitControls: true,
    lights: [
      { type: 'ambient', color: '#224466', intensity: 0.8 },
      { type: 'directional', color: '#ffffff', intensity: 0.6, position: [10, 10, 10] as [number, number, number] },
      { type: 'point', color: '#aaccff', intensity: 0.4, position: [-8, 0, 4] as [number, number, number] },
    ],
    objects,
  }

  const result: ToolResult = {
    blocks: [
      {
        type: 'info_card',
        title: `Earthquakes — Past ${validPeriod} (M${minMag}+)`,
        body: `Showing ${Math.min(quakes.length, 300)} of ${quakes.length} earthquakes. Red=M7+, Orange=M6+, Yellow=M5+. Drag to rotate.`,
        variant: 'accent',
      },
      { type: 'three_scene', scene, label: `Earthquakes M${minMag}+` },
    ],
    variables: { quakeCount: quakes.length, period: validPeriod, minMagnitude: minMag },
  }
  return result
}

// ─── NASA Solar System (Keplerian orbits) ──────────────────────────────────

const PLANET_DATA: Record<string, { a: number; period: number; color: string; radius: number }> = {
  mercury: { a: 0.387, period: 0.241, color: '#b5b5b5', radius: 0.08 },
  venus:   { a: 0.723, period: 0.615, color: '#e8cda0', radius: 0.19 },
  earth:   { a: 1.000, period: 1.000, color: '#2266cc', radius: 0.20 },
  mars:    { a: 1.524, period: 1.881, color: '#cc4422', radius: 0.11 },
  jupiter: { a: 5.203, period: 11.86, color: '#c88b3a', radius: 0.60 },
  saturn:  { a: 9.537, period: 29.46, color: '#e4d191', radius: 0.50 },
  uranus:  { a: 19.19, period: 84.01, color: '#7de8e8', radius: 0.35 },
  neptune: { a: 30.07, period: 164.8, color: '#3f54ba', radius: 0.33 },
}

export const nasa_horizons_planet: ToolHandler = async (args) => {
  const planetArg = (args.planet as string ?? 'all').toLowerCase()
  const showOrbits = (args.showOrbits as boolean) ?? true

  const planetsToShow = planetArg === 'all'
    ? Object.keys(PLANET_DATA)
    : [planetArg].filter((p) => p in PLANET_DATA)

  if (planetsToShow.length === 0) throw new Error(`Unknown planet: ${planetArg}`)

  function auToScene(au: number): number {
    return au < 2 ? au * 3 : 6 + Math.log2(au / 2) * 3
  }

  const objects: unknown[] = [
    {
      id: 'sun',
      geometry: { type: 'sphere', radius: 0.8 },
      material: { type: 'standard', color: '#ffee44', emissive: '#ffaa00', emissiveIntensity: 1.5, metalness: 0, roughness: 1 },
      position: [0, 0, 0] as [number, number, number],
    },
    {
      id: 'sun_glow',
      geometry: { type: 'sphere', radius: 1.0 },
      material: { type: 'basic', color: '#ffdd00', opacity: 0.15, transparent: true },
      position: [0, 0, 0] as [number, number, number],
    },
  ]

  const yearsFromJ2000 = (Date.now() - new Date('2000-01-01T12:00:00Z').getTime()) / (365.25 * 24 * 3600 * 1000)

  for (const pName of planetsToShow) {
    const pd = PLANET_DATA[pName]
    const r = auToScene(pd.a)
    const meanLon = (yearsFromJ2000 / pd.period) * 2 * Math.PI
    const px = r * Math.cos(meanLon)
    const pz = r * Math.sin(meanLon)

    objects.push({
      id: pName,
      geometry: { type: 'sphere', radius: pd.radius },
      material: { type: 'standard', color: pd.color, metalness: 0.1, roughness: 0.8 },
      position: [px, 0, pz] as [number, number, number],
      animate: { type: 'orbit', radius: r, center: [0, 0, 0] as [number, number, number], speed: 0.2 / pd.period },
    })

    if (pName === 'saturn') {
      objects.push({
        id: 'saturn_rings',
        geometry: { type: 'torus', radius: 0.75, tube: 0.15 },
        material: { type: 'standard', color: '#d4b896', metalness: 0.0, roughness: 0.9, opacity: 0.7, transparent: true },
        position: [px, 0, pz] as [number, number, number],
        rotation: [Math.PI / 2, 0, 0] as [number, number, number],
        animate: { type: 'orbit', radius: r, center: [0, 0, 0] as [number, number, number], speed: 0.2 / pd.period },
      })
    }

    if (showOrbits) {
      objects.push({
        id: `${pName}_orbit`,
        geometry: { type: 'torus', radius: r, tube: 0.02 },
        material: { type: 'basic', color: '#334455', opacity: 0.4, transparent: true },
        position: [0, 0, 0] as [number, number, number],
        rotation: [Math.PI / 2, 0, 0] as [number, number, number],
      })
    }
  }

  const camDist = planetArg === 'all' ? 45 : auToScene(PLANET_DATA[planetsToShow[0]]?.a ?? 1) * 2.5
  const scene = {
    background: '#000008',
    camera: { position: [0, camDist * 0.4, camDist] as [number, number, number], fov: 55 },
    orbitControls: true,
    lights: [
      { type: 'point', color: '#ffeeaa', intensity: 2.0, position: [0, 0, 0] as [number, number, number] },
      { type: 'ambient', color: '#112233', intensity: 0.3 },
    ],
    objects,
  }

  const label = planetArg === 'all'
    ? 'Solar System'
    : planetsToShow[0].charAt(0).toUpperCase() + planetsToShow[0].slice(1)

  const result: ToolResult = {
    blocks: [
      {
        type: 'info_card',
        title: planetArg === 'all' ? 'Solar System — Current Positions' : label,
        body: `Approximate orbital positions as of today. Animations show relative orbital speeds. Drag to rotate, scroll to zoom.`,
        variant: 'accent',
      },
      { type: 'three_scene', scene, label },
    ],
    variables: { planets: planetsToShow, yearsFromJ2000 },
  }
  return result
}
