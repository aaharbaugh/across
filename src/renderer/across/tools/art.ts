import type { ToolResult } from './types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function galleryScene(imageUrl: string, aspectRatio: number): Record<string, unknown> {
  const w = 3.2
  const h = w / aspectRatio
  return {
    // No background — renderer is transparent, painting floats
    camera: { position: [0, 0, h * 1.8], target: [0, 0, 0], fov: 50 },
    orbitControls: true,
    // default: left-click rotates, right-click pans, scroll zooms
    lights: [
      { type: 'ambient', color: '#ffffff', intensity: 1.0 },
      { type: 'point', color: '#fff8e7', intensity: 0.6, position: [0, h + 2, 3] },
    ],
    objects: [
      {
        id: 'painting',
        geometry: { type: 'plane', width: w, height: h },
        material: { type: 'basic', texture: imageUrl, doubleSide: true },
        position: [0, 0, 0],
      },
    ],
  }
}

// ─── Metropolitan Museum of Art ───────────────────────────────────────────────

/**
 * Search the Met's public collection (no API key, CC0 public domain).
 * Returns an image block + 3D gallery scene + artwork metadata as variables.
 *
 * Args:
 *   query       — search term: artist name, style, subject, period
 *   department  — optional department ID (11 = European Paintings, 21 = Modern Art, etc.)
 */
const MET_DEPT_IDS: Record<string, number> = {
  'American Decorative Arts': 6,
  'American Paintings and Sculpture': 1,
  'Ancient Near Eastern Art': 3,
  'Arms and Armor': 4,
  'Arts of Africa, Oceania, and the Americas': 5,
  'Asian Art': 6,
  'Costume Institute': 8,
  'Drawings and Prints': 9,
  'Egyptian Art': 10,
  'European Paintings': 11,
  'European Sculpture and Decorative Arts': 12,
  'Greek and Roman Art': 13,
  'Islamic Art': 14,
  'Medieval Art': 17,
  'Modern and Contemporary Art': 21,
  'Musical Instruments': 18,
  'Photographs': 19,
  'The American Wing': 2,
}

export async function met_artwork(args: Record<string, unknown>): Promise<ToolResult> {
  const query = typeof args.query === 'string' ? args.query.trim() : 'impressionism'
  const deptName = typeof args.department === 'string' ? args.department.trim() : ''
  const deptId = deptName ? MET_DEPT_IDS[deptName] : undefined
  const deptParam = deptId ? `&departmentId=${deptId}` : ''

  try {
    // Search
    const searchUrl = `https://collectionapi.metmuseum.org/public/collection/v1/search?q=${encodeURIComponent(query)}&hasImages=true&isPublicDomain=true${deptParam}`
    const searchRes = await fetch(searchUrl)
    if (!searchRes.ok) throw new Error(`Met search failed: ${searchRes.status}`)
    const searchData = await searchRes.json() as { total: number; objectIDs: number[] | null }

    if (!searchData.objectIDs?.length) {
      return {
        variables: { artError: `No public domain artworks found for "${query}"` },
        blocks: [{ type: 'info_card', title: 'No Results', body: `Try a different search term. Searched: "${query}"`, variant: 'warning' }],
      }
    }

    // Scan up to 10 results to find one with a full image, preferring painting departments
    const PREFERRED_DEPTS = new Set(['European Paintings', 'Modern and Contemporary Art', 'American Paintings and Sculpture', 'Drawings and Prints', 'Photographs'])
    const candidates = searchData.objectIDs.slice(0, 20)

    type MetObj = { title: string; artistDisplayName: string; objectDate: string; medium: string; primaryImage: string; primaryImageSmall: string; department: string; dimensions: string; objectURL: string }
    let obj: MetObj | null = null

    for (const id of candidates) {
      const r = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`)
      if (!r.ok) continue
      const candidate = await r.json() as MetObj
      if (!candidate.primaryImage) continue
      obj = candidate
      if (PREFERRED_DEPTS.has(candidate.department)) break  // good enough — stop
    }

    if (!obj) throw new Error('No image available for any result')

    const textureUrl = obj.primaryImage

    // Approximate aspect ratio — Met doesn't give dimensions in a parseable way always,
    // so load image to get natural dimensions (or default to landscape 4:3)
    const aspectRatio = 1.35 // default landscape; good enough for framing

    const scene = galleryScene(obj.primaryImage, aspectRatio)

    return {
      variables: {
        artTitle:      obj.title,
        artArtist:     obj.artistDisplayName || 'Unknown',
        artYear:       obj.objectDate,
        artMedium:     obj.medium,
        artDepartment: obj.department,
        artImageUrl:   obj.primaryImage,
        artObjectUrl:  obj.objectURL,
        artMuseum:     'The Metropolitan Museum of Art',
      },
      blocks: [
        {
          type: 'info_card',
          title: obj.title || 'Untitled',
          body: [obj.artistDisplayName, obj.objectDate, obj.medium, obj.department].filter(Boolean).join(' · '),
          variant: 'accent',
        },
        { type: 'three_scene', scene, label: 'Metropolitan Museum of Art' },
      ],
    }
  } catch (err) {
    return {
      variables: { artError: String(err) },
      blocks: [{ type: 'info_card', title: 'Met API Error', body: String(err), variant: 'error' }],
    }
  }
}

// ─── Art Institute of Chicago ─────────────────────────────────────────────────

/**
 * Search the Art Institute of Chicago's open collection (no API key, CC0).
 * Returns an image block + 3D gallery scene + artwork metadata.
 *
 * Args:
 *   query — search term: artist, style, subject
 */
export async function chicago_artwork(args: Record<string, unknown>): Promise<ToolResult> {
  const query = typeof args.query === 'string' ? args.query.trim() : 'impressionism'

  try {
    const fields = 'id,title,artist_display,date_display,medium_display,image_id,department_title,place_of_origin,dimensions'
    const searchUrl = `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(query)}&fields=${fields}&limit=10`
    const searchRes = await fetch(searchUrl, {
      headers: { 'AIC-User-Agent': '7Across Educational App (contact@7across.app)' },
    })
    if (!searchRes.ok) throw new Error(`Chicago search failed: ${searchRes.status}`)

    const searchData = await searchRes.json() as {
      data: Array<{
        id: number
        title: string
        artist_display: string
        date_display: string
        medium_display: string
        image_id: string | null
        department_title: string
        place_of_origin: string
        dimensions: string
      }>
    }

    // Find first result with an image
    const artwork = searchData.data.find(a => !!a.image_id)
    if (!artwork?.image_id) {
      return {
        variables: { artError: `No artworks with images found for "${query}"` },
        blocks: [{ type: 'info_card', title: 'No Results', body: `Try a different search term.`, variant: 'warning' }],
      }
    }

    // IIIF image URL — 843px wide
    const imageUrl = `https://www.artic.edu/iiif/2/${artwork.image_id}/full/843,/0/default.jpg`

    // Parse aspect ratio from dimensions string if possible ("24 × 32 in." etc.)
    let aspectRatio = 1.35
    const dimMatch = artwork.dimensions?.match(/([\d.]+)\s*[×x]\s*([\d.]+)/)
    if (dimMatch) {
      const w = parseFloat(dimMatch[1])
      const h = parseFloat(dimMatch[2])
      if (w > 0 && h > 0) aspectRatio = w / h
    }

    const scene = galleryScene(imageUrl, aspectRatio)

    return {
      variables: {
        artTitle:      artwork.title,
        artArtist:     artwork.artist_display,
        artYear:       artwork.date_display,
        artMedium:     artwork.medium_display,
        artDepartment: artwork.department_title,
        artOrigin:     artwork.place_of_origin,
        artImageUrl:   imageUrl,
        artMuseum:     'Art Institute of Chicago',
      },
      blocks: [
        {
          type: 'info_card',
          title: artwork.title || 'Untitled',
          body: [artwork.artist_display, artwork.date_display, artwork.medium_display, artwork.place_of_origin].filter(Boolean).join(' · '),
          variant: 'accent',
        },
        { type: 'three_scene', scene, label: 'Art Institute of Chicago' },
      ],
    }
  } catch (err) {
    return {
      variables: { artError: String(err) },
      blocks: [{ type: 'info_card', title: 'Chicago API Error', body: String(err), variant: 'error' }],
    }
  }
}
