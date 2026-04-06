import type { ToolHandler } from './types'
import { lichess_daily_puzzle, lichess_puzzle_by_theme, lichess_cloud_eval } from './lichess'
import { astronomy_planet, astronomy_compare } from './astronomy'
import { math_plot, math_evaluate } from './math'
import { pdb_molecule, pubchem_molecule, usgs_earthquakes, nasa_horizons_planet } from './science'
import { met_artwork, chicago_artwork } from './art'

/**
 * Pre-approved tool registry.
 * Graph authors reference tools by name in ToolCallNode.toolName.
 * Add new tools here — they are never exposed to untrusted code.
 */
export const toolRegistry: Record<string, ToolHandler> = {
  // Chess / Lichess
  lichess_daily_puzzle,
  lichess_puzzle_by_theme,
  lichess_cloud_eval,

  // Astronomy
  astronomy_planet,
  astronomy_compare,

  // Math
  math_plot,
  math_evaluate,

  // Science — 3D visualizations (no API key required)
  pdb_molecule,          // any protein/molecule from RCSB by PDB ID
  pubchem_molecule,      // small molecules by name (caffeine, aspirin, etc.)
  usgs_earthquakes,      // real earthquake data visualized on a 3D globe
  nasa_horizons_planet,  // real-time solar system positions from NASA JPL

  // Art — museum collections (no API key required)
  met_artwork,           // Metropolitan Museum of Art (470k+ CC0 artworks)
  chicago_artwork,       // Art Institute of Chicago open collection
}

export function lookupTool(name: string): ToolHandler | undefined {
  return toolRegistry[name]
}
