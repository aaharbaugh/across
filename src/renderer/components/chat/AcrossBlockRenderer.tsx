import type { BlockDefinition } from '@shared/across/types'
import { Chessboard } from 'react-chessboard'
import { useRef, useEffect, useState } from 'react'
import { ThreeSceneRenderer } from '@/components/simulations/ThreeSceneRenderer'

// ─── Character color palette ───────────────────────────────────────────────────
// Consistent colors per speaker — derived from name if no explicit color given

const SPEAKER_PALETTE = [
  '#b45309', // amber-700  (warm, authoritative)
  '#0369a1', // sky-700    (cool, intellectual)
  '#6d28d9', // violet-700 (mysterious)
  '#065f46', // emerald-800 (earthy, grounded)
  '#9d174d', // pink-800   (dramatic)
  '#1e40af', // blue-800   (classic)
  '#92400e', // orange-800 (fiery)
  '#3730a3', // indigo-800 (regal)
]

function speakerColor(name: string, override?: string): string {
  if (override) return override
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0
  return SPEAKER_PALETTE[Math.abs(hash) % SPEAKER_PALETTE.length]
}

// ─── Individual block renderers ────────────────────────────────────────────────

function SceneHeaderBlock({ block }: { block: Extract<BlockDefinition, { type: 'scene_header' }> }) {
  return (
    <div style={{
      margin: '4px -16px 16px -16px',
      padding: '20px 20px 16px',
      background: 'var(--enc-scene-bg, linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%))',
      borderRadius: '12px 12px 4px 4px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Accent line using theme accent color */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 2,
        background: 'linear-gradient(90deg, var(--enc-accent, #6366f1), transparent, var(--enc-accent, #6366f1))',
        opacity: 0.8,
      }} />
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--enc-accent, #6366f1)', marginBottom: 6 }}>
        {block.year}
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--enc-scene-text, white)', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
        {block.location}
      </div>
      {block.subtitle && (
        <div style={{ fontSize: 11, color: 'color-mix(in srgb, var(--enc-scene-text, white) 60%, transparent)', marginTop: 5, letterSpacing: '0.04em' }}>
          {block.subtitle}
        </div>
      )}
    </div>
  )
}

function TextBlock({ block }: { block: Extract<BlockDefinition, { type: 'text' }> }) {
  // Minimal markdown: bold, italic, inline code
  const html = (block.content ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code style="background:#f3f4f6;padding:1px 4px;border-radius:3px;font-family:monospace">$1</code>')
    .replace(/\n/g, '<br/>')
  return (
    <div
      style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--enc-text, #111827)', marginBottom: 4 }}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: controlled markdown render
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

function CharacterBlock({ block }: { block: Extract<BlockDefinition, { type: 'character' }> }) {
  const color = speakerColor(block.name)
  const initials = block.name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('')
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' }}>
      <div style={{
        width: 56, height: 56, borderRadius: '50%',
        background: color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 20, fontWeight: 800, overflow: 'hidden', flexShrink: 0,
        border: `2px solid ${color}`,
        color: 'white',
        letterSpacing: '-0.02em',
      }}>
        {initials || '?'}
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{block.name}</div>
        {block.title && <div style={{ fontSize: 12, color: '#6b7280' }}>{block.title}</div>}
      </div>
    </div>
  )
}

function ImageBlock({ block }: { block: Extract<BlockDefinition, { type: 'image' }> }) {
  if (!block.imageData) return null
  return (
    <div style={{ margin: '0 -16px', position: 'relative' }}>
      <img
        src={block.imageData}
        alt={block.caption ?? ''}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      />
      {/* Fade bottom edge into page background so text flows seamlessly below */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: 80,
        background: 'linear-gradient(to bottom, transparent, #f9fafb)',
      }} />
      {block.caption && (
        <div style={{
          position: 'absolute', bottom: 10, left: 16, right: 16,
          fontSize: 10, color: 'rgba(255,255,255,0.8)', fontStyle: 'italic',
          textShadow: '0 1px 3px rgba(0,0,0,0.6)',
        }}>
          {block.caption}
        </div>
      )}
    </div>
  )
}

function ChessBoardBlock({ block }: { block: Extract<BlockDefinition, { type: 'chess_board' }> }) {
  const fen = block.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  return (
    <div style={{ margin: '8px 0' }}>
      <div style={{ width: 240, borderRadius: 4, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.3)' }}>
        <Chessboard
          position={fen}
          arePiecesDraggable={false}
          customBoardStyle={{ borderRadius: 4 }}
          customDarkSquareStyle={{ backgroundColor: '#4a4a8a' }}
          customLightSquareStyle={{ backgroundColor: '#d4d4f0' }}
        />
      </div>
      {block.caption && (
        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>{block.caption}</div>
      )}
    </div>
  )
}

function ChoiceBlock({
  block,
  onChoice,
}: {
  block: Extract<BlockDefinition, { type: 'choice' }>
  onChoice?: (variableName: string, value: string, label: string) => void
}) {
  const active = !!onChoice
  const options = Array.isArray(block.options) ? block.options : []
  return (
    <div style={{ margin: '8px 0' }}>
      {block.prompt && (
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: active ? '#374151' : '#9ca3af' }}>
          {block.prompt}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {options.map((opt) => (
          <button
            key={opt.value}
            disabled={!active}
            onClick={() => onChoice?.(block.variableName, opt.value, opt.label)}
            style={{
              textAlign: 'left', padding: '8px 14px', borderRadius: 6, fontSize: 13,
              cursor: active ? 'pointer' : 'default',
              border: `1px solid ${active ? 'var(--enc-border, #d1d5db)' : '#e5e7eb'}`,
              background: active ? 'var(--enc-surface, white)' : '#f9fafb',
              color: active ? 'var(--enc-text, #111827)' : '#9ca3af',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => { if (active) (e.currentTarget as HTMLButtonElement).style.background = 'var(--enc-accent-soft, #f0f9ff)' }}
            onMouseLeave={(e) => { if (active) (e.currentTarget as HTMLButtonElement).style.background = 'var(--enc-surface, white)' }}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const INFO_CARD_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  accent:  { bg: '#eff6ff', border: '#3b82f6', text: '#1d4ed8' },
  success: { bg: '#f0fdf4', border: '#22c55e', text: '#15803d' },
  warning: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e' },
  error:   { bg: '#fef2f2', border: '#ef4444', text: '#991b1b' },
}

function InfoCardBlock({ block }: { block: Extract<BlockDefinition, { type: 'info_card' }> }) {
  const variant = block.variant ?? 'accent'
  const colors = INFO_CARD_COLORS[variant] ?? INFO_CARD_COLORS.accent
  return (
    <div style={{
      background: colors.bg, border: `1px solid ${colors.border}`, borderLeft: `4px solid ${colors.border}`,
      borderRadius: 6, padding: '10px 14px', margin: '8px 0',
    }}>
      <div style={{ fontWeight: 700, fontSize: 13, color: colors.text, marginBottom: 4 }}>{block.title}</div>
      <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.5 }}>{block.body}</div>
    </div>
  )
}

function ProgressBlock({ block }: { block: Extract<BlockDefinition, { type: 'progress' }> }) {
  const pct = Math.min(100, Math.max(0, (block.current / block.max) * 100))
  return (
    <div style={{ margin: '8px 0' }}>
      {block.label && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6b7280', marginBottom: 4 }}>
          <span>{block.label}</span>
          <span>{block.current} / {block.max}</span>
        </div>
      )}
      <div style={{ height: 8, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${pct}%`, borderRadius: 4,
          background: 'linear-gradient(90deg, #0ea5e9, #6366f1)',
          transition: 'width 0.4s ease',
        }} />
      </div>
    </div>
  )
}

function DividerBlock() {
  return <hr style={{ border: 'none', borderTop: '1px solid #e5e7eb', margin: '8px 0' }} />
}

function DialogueBlock({ block }: { block: Extract<BlockDefinition, { type: 'dialogue' }> }) {
  const color = speakerColor(block.speaker ?? '?', block.color)
  // Escape HTML then apply light markdown (bold/italic only — no code in dialogue)
  const html = (block.text ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br/>')
  return (
    <div style={{
      margin: '10px 0',
      paddingLeft: 12,
      borderLeft: `3px solid ${color}`,
    }}>
      <div style={{
        fontSize: 10, fontWeight: 700, letterSpacing: '0.08em',
        textTransform: 'uppercase', color, marginBottom: 4,
      }}>
        {block.speaker}
      </div>
      <div
        style={{
          fontSize: 14, lineHeight: 1.65, color: 'var(--enc-text, #1f2937)',
          fontStyle: 'italic',
        }}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: controlled render
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  )
}

// ─── Three.js scene ───────────────────────────────────────────────────────────

function ArtworkBlock({ block }: { block: Extract<BlockDefinition, { type: 'artwork' }> }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div style={{ margin: '12px 0' }}>
      <div
        style={{
          position: 'relative',
          display: expanded ? 'block' : 'inline-block',
          width: expanded ? '100%' : 'auto',
          maxWidth: expanded ? '100%' : 320,
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(e => !e)}
      >
        <img
          src={block.url}
          alt={block.title ?? 'Artwork'}
          style={{
            display: 'block',
            width: '100%',
            maxHeight: expanded ? 'none' : 280,
            objectFit: expanded ? 'contain' : 'cover',
            borderRadius: 6,
            boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
          }}
        />
        <div style={{
          position: 'absolute', top: 8, right: 8,
          background: 'rgba(0,0,0,0.5)', borderRadius: 4,
          padding: '2px 7px', fontSize: 11, color: 'white',
        }}>
          {expanded ? '↙ collapse' : '↗ expand'}
        </div>
      </div>
      {(block.title || block.artist || block.year) && (
        <div style={{ marginTop: 6, fontSize: 11, color: '#6b7280' }}>
          {[block.title, block.artist, block.year, block.museum].filter(Boolean).join(' · ')}
        </div>
      )}
    </div>
  )
}

function ThreeSceneBlock({ block }: { block: Extract<BlockDefinition, { type: 'three_scene' }> }) {
  const [theatre, setTheatre] = useState(false)

  // Lock body scroll while in theatre mode
  useEffect(() => {
    if (theatre) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [theatre])

  return (
    <div style={{ margin: '12px 0' }}>
      {/* Inline (normal) view */}
      {!theatre && (
        <div style={{ position: 'relative' }}>
          {block.label && (
            <div style={{ fontSize: 10, fontWeight: 700, color: '#6366f1', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
              {block.label}
            </div>
          )}
          <div style={{ borderRadius: 10, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.25)' }}>
            <ThreeSceneRenderer scene={block.scene} height={300} />
          </div>
          <button
            onClick={() => setTheatre(true)}
            style={{
              position: 'absolute', top: block.label ? 32 : 10, right: 10,
              background: 'rgba(0,0,0,0.45)', border: 'none', borderRadius: 5,
              color: 'white', fontSize: 11, padding: '4px 10px', cursor: 'pointer',
              backdropFilter: 'blur(4px)',
            }}
          >
            ⛶ theatre
          </button>
        </div>
      )}

      {/* Theatre overlay — position:fixed, covers the entire viewport */}
      {theatre && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: '#000',
          display: 'flex', flexDirection: 'column',
        }}>
          {block.label && (
            <div style={{
              fontSize: 10, fontWeight: 700, color: '#6366f1',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              padding: '10px 16px 4px',
            }}>
              {block.label}
            </div>
          )}
          <div style={{ flex: 1, position: 'relative' }}>
            <ThreeSceneRenderer scene={block.scene} height={window.innerHeight} />
            <button
              onClick={() => setTheatre(false)}
              style={{
                position: 'absolute', top: 12, right: 12,
                background: 'rgba(0,0,0,0.55)', border: 'none', borderRadius: 5,
                color: 'white', fontSize: 11, padding: '5px 12px', cursor: 'pointer',
                backdropFilter: 'blur(6px)', zIndex: 10,
              }}
            >
              ↙ exit theatre
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Planet card ──────────────────────────────────────────────────────────────

function PlanetCardBlock({ block }: { block: Extract<BlockDefinition, { type: 'planet_card' }> }) {
  // Planet circle radius: Earth = 24px, scaled logarithmically, capped 8–52px
  const radius = Math.round(Math.max(8, Math.min(52, 24 * Math.pow(block.sizeVsEarth, 0.45))))

  const stat = (label: string, value: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #f3f4f6' }}>
      <span style={{ fontSize: 11, color: '#6b7280' }}>{label}</span>
      <span style={{ fontSize: 11, fontWeight: 600, color: '#111827' }}>{value}</span>
    </div>
  )

  return (
    <div style={{
      margin: '10px 0', borderRadius: 10, overflow: 'hidden',
      border: '1px solid #e5e7eb', background: 'white',
      boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    }}>
      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
        padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14,
      }}>
        {/* Planet circle */}
        <div style={{
          width: radius * 2, height: radius * 2, borderRadius: '50%',
          background: block.color,
          boxShadow: `0 0 ${radius}px ${block.color}88`,
          flexShrink: 0,
        }} />
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'white', letterSpacing: '-0.01em' }}>
            {block.name}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 3, lineHeight: 1.4 }}>
            {block.sizeVsEarth === 1 ? 'Reference planet' : `${block.sizeVsEarth}× Earth's diameter`}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div style={{ padding: '10px 14px' }}>
        {stat('Distance from Sun', `${block.distanceAU} AU`)}
        {stat('Orbital period', block.orbitalPeriodYears >= 1
          ? `${block.orbitalPeriodYears} Earth years`
          : `${Math.round(block.orbitalPeriodYears * 365)} Earth days`)}
        {stat('Diameter', `${block.diameterKm.toLocaleString()} km`)}
        {stat('Moons', String(block.moons))}
        {stat('Surface gravity', `${block.gravityRelative}g`)}
      </div>

      {/* Description */}
      <div style={{ padding: '0 14px 12px', fontSize: 12, color: '#4b5563', lineHeight: 1.55 }}>
        {block.description}
      </div>
    </div>
  )
}

// ─── Planet compare ───────────────────────────────────────────────────────────

function PlanetCompareBlock({ block }: { block: Extract<BlockDefinition, { type: 'planet_compare' }> }) {
  const { planet1: p1, planet2: p2 } = block

  const maxSize = Math.max(p1.sizeVsEarth, p2.sizeVsEarth)
  const r1 = Math.round(Math.max(8, Math.min(44, 44 * Math.pow(p1.sizeVsEarth / maxSize, 0.5))))
  const r2 = Math.round(Math.max(8, Math.min(44, 44 * Math.pow(p2.sizeVsEarth / maxSize, 0.5))))

  const statRow = (label: string, v1: string, v2: string, highlight?: boolean) => (
    <div style={{
      display: 'grid', gridTemplateColumns: '1fr auto 1fr',
      alignItems: 'center', padding: '4px 0',
      borderBottom: '1px solid #f3f4f6',
      background: highlight ? '#fefce8' : 'transparent',
    }}>
      <span style={{ fontSize: 11, fontWeight: 600, color: '#111827', textAlign: 'right', paddingRight: 8 }}>{v1}</span>
      <span style={{ fontSize: 10, color: '#9ca3af', textAlign: 'center', minWidth: 80, padding: '0 4px' }}>{label}</span>
      <span style={{ fontSize: 11, fontWeight: 600, color: '#111827', paddingLeft: 8 }}>{v2}</span>
    </div>
  )

  const fmt = (p: typeof p1) => ({
    dist: `${p.distanceAU} AU`,
    period: p.orbitalPeriodYears >= 1 ? `${p.orbitalPeriodYears} yr` : `${Math.round(p.orbitalPeriodYears * 365)} days`,
    diam: `${p.diameterKm.toLocaleString()} km`,
    moons: String(p.moons),
    grav: `${p.gravityRelative}g`,
  })
  const f1 = fmt(p1)
  const f2 = fmt(p2)

  return (
    <div style={{ margin: '10px 0', borderRadius: 10, overflow: 'hidden', border: '1px solid #e5e7eb', background: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
      {/* Header: both planets side by side */}
      <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', padding: '14px 16px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8 }}>
        {/* Planet 1 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: r1 * 2, height: r1 * 2, borderRadius: '50%', background: p1.color, boxShadow: `0 0 ${r1}px ${p1.color}88`, flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'white' }}>{p1.name}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>{p1.sizeVsEarth === 1 ? 'Reference' : `${p1.sizeVsEarth}× Earth`}</div>
          </div>
        </div>
        {/* VS */}
        <div style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', letterSpacing: '0.1em', textAlign: 'center' }}>VS</div>
        {/* Planet 2 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexDirection: 'row-reverse' }}>
          <div style={{ width: r2 * 2, height: r2 * 2, borderRadius: '50%', background: p2.color, boxShadow: `0 0 ${r2}px ${p2.color}88`, flexShrink: 0 }} />
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'white' }}>{p2.name}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>{p2.sizeVsEarth === 1 ? 'Reference' : `${p2.sizeVsEarth}× Earth`}</div>
          </div>
        </div>
      </div>

      {/* Stat rows */}
      <div style={{ padding: '8px 14px' }}>
        {statRow('Distance from Sun', f1.dist, f2.dist)}
        {statRow('Orbital period', f1.period, f2.period)}
        {statRow('Diameter', f1.diam, f2.diam)}
        {statRow('Moons', f1.moons, f2.moons)}
        {statRow('Surface gravity', f1.grav, f2.grav)}
      </div>

      {/* Ratios summary */}
      <div style={{ margin: '0 14px 12px', padding: '8px 10px', background: '#f0f9ff', borderRadius: 6, fontSize: 11, color: '#0369a1', fontWeight: 600 }}>
        {p2.name} is {block.sizeFactor}× the size · {block.gravityFactor}× the gravity · {block.distanceFactor}× farther from the Sun
      </div>

      {/* Descriptions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0, borderTop: '1px solid #f3f4f6' }}>
        <div style={{ padding: '10px 14px', fontSize: 11, color: '#4b5563', lineHeight: 1.5, borderRight: '1px solid #f3f4f6' }}>{p1.description}</div>
        <div style={{ padding: '10px 14px', fontSize: 11, color: '#4b5563', lineHeight: 1.5 }}>{p2.description}</div>
      </div>
    </div>
  )
}

// ─── Math plot ────────────────────────────────────────────────────────────────

function MathPlotBlock({ block }: { block: Extract<BlockDefinition, { type: 'math_plot' }> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const W = 300, H = 180
  const PAD = { top: 24, right: 16, bottom: 28, left: 40 }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // ── Evaluate points ──────────────────────────────────────────────────────
    const N = 400
    const { xMin, xMax } = block
    const dx = (xMax - xMin) / N
    const points: Array<{ x: number; y: number }> = []

    // Build evaluator inline (same logic as tools/math.ts)
    let fn: (x: number) => number
    try {
      const processed = block.expression
        .replace(/\^/g, '**')
        .replace(/\bsin\b/g,   'M.sin').replace(/\bcos\b/g,   'M.cos').replace(/\btan\b/g, 'M.tan')
        .replace(/\basin\b/g,  'M.asin').replace(/\bacos\b/g,  'M.acos').replace(/\batan\b/g, 'M.atan')
        .replace(/\bsqrt\b/g,  'M.sqrt').replace(/\babs\b/g,   'M.abs').replace(/\bln\b/g, 'M.log')
        .replace(/\blog10\b/g, 'M.log10').replace(/\blog2\b/g, 'M.log2').replace(/\blog\b/g, 'M.log')
        .replace(/\bexp\b/g,   'M.exp').replace(/\bfloor\b/g,  'M.floor').replace(/\bceil\b/g, 'M.ceil')
        .replace(/\bround\b/g, 'M.round').replace(/\bsign\b/g, 'M.sign')
        .replace(/\bPI\b/g, 'M.PI').replace(/\bpi\b/g, 'M.PI').replace(/\be\b/g, 'M.E')
      // biome-ignore lint/security/noGlobalEval: sandboxed math rendering
      const raw = new Function('M', 'x', `"use strict"; return (${processed})`) as (m: typeof Math, x: number) => unknown
      fn = (x: number) => { try { const r = raw(Math, x); return typeof r === 'number' ? r : Number.NaN } catch { return Number.NaN } }
    } catch {
      ctx.fillStyle = '#9ca3af'
      ctx.font = '11px sans-serif'
      ctx.fillText('Could not render expression', 10, H / 2)
      return
    }

    for (let i = 0; i <= N; i++) {
      const x = xMin + i * dx
      points.push({ x, y: fn(x) })
    }

    const finite = points.filter(p => Number.isFinite(p.y))
    if (finite.length === 0) return

    // ── Y range ──────────────────────────────────────────────────────────────
    const yVals = finite.map(p => p.y)
    let yMin = block.yMin ?? Math.min(...yVals)
    let yMax = block.yMax ?? Math.max(...yVals)
    if (yMin === yMax) { yMin -= 1; yMax += 1 }
    // add 10% padding
    const yPad = (yMax - yMin) * 0.1
    yMin -= yPad; yMax += yPad

    // ── Map to canvas ─────────────────────────────────────────────────────────
    const plotW = W - PAD.left - PAD.right
    const plotH = H - PAD.top - PAD.bottom

    const toCanvasX = (x: number) => PAD.left + ((x - xMin) / (xMax - xMin)) * plotW
    const toCanvasY = (y: number) => PAD.top + (1 - (y - yMin) / (yMax - yMin)) * plotH

    ctx.clearRect(0, 0, W, H)

    // ── Grid ─────────────────────────────────────────────────────────────────
    ctx.strokeStyle = '#f3f4f6'
    ctx.lineWidth = 1
    const xSteps = 5, ySteps = 4
    for (let i = 0; i <= xSteps; i++) {
      const cx = toCanvasX(xMin + (i / xSteps) * (xMax - xMin))
      ctx.beginPath(); ctx.moveTo(cx, PAD.top); ctx.lineTo(cx, PAD.top + plotH); ctx.stroke()
    }
    for (let i = 0; i <= ySteps; i++) {
      const cy = toCanvasY(yMin + (i / ySteps) * (yMax - yMin))
      ctx.beginPath(); ctx.moveTo(PAD.left, cy); ctx.lineTo(PAD.left + plotW, cy); ctx.stroke()
    }

    // ── Axes ─────────────────────────────────────────────────────────────────
    ctx.strokeStyle = '#d1d5db'
    ctx.lineWidth = 1.5

    // X axis (y=0 if visible)
    if (yMin <= 0 && yMax >= 0) {
      const y0 = toCanvasY(0)
      ctx.beginPath(); ctx.moveTo(PAD.left, y0); ctx.lineTo(PAD.left + plotW, y0); ctx.stroke()
    }
    // Y axis (x=0 if visible)
    if (xMin <= 0 && xMax >= 0) {
      const x0 = toCanvasX(0)
      ctx.beginPath(); ctx.moveTo(x0, PAD.top); ctx.lineTo(x0, PAD.top + plotH); ctx.stroke()
    }

    // ── Axis labels ───────────────────────────────────────────────────────────
    ctx.fillStyle = '#9ca3af'
    ctx.font = '9px sans-serif'
    ctx.textAlign = 'center'
    // X labels
    for (let i = 0; i <= xSteps; i++) {
      const xVal = xMin + (i / xSteps) * (xMax - xMin)
      const cx = toCanvasX(xVal)
      ctx.fillText(+xVal.toFixed(1) + '', cx, PAD.top + plotH + 10)
    }
    // Y labels
    ctx.textAlign = 'right'
    for (let i = 0; i <= ySteps; i++) {
      const yVal = yMin + (i / ySteps) * (yMax - yMin)
      const cy = toCanvasY(yVal)
      ctx.fillText(+yVal.toFixed(1) + '', PAD.left - 4, cy + 3)
    }

    // ── Curve ─────────────────────────────────────────────────────────────────
    ctx.strokeStyle = '#6366f1'
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.beginPath()
    let penDown = false
    for (const p of points) {
      if (!Number.isFinite(p.y) || p.y < yMin - (yMax - yMin) || p.y > yMax + (yMax - yMin)) {
        penDown = false
        continue
      }
      const cx = toCanvasX(p.x)
      const cy = toCanvasY(p.y)
      if (!penDown) { ctx.moveTo(cx, cy); penDown = true }
      else ctx.lineTo(cx, cy)
    }
    ctx.stroke()

    // ── Marked points ─────────────────────────────────────────────────────────
    if (block.markX) {
      ctx.fillStyle = '#ec4899'
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 1.5
      ctx.font = '9px sans-serif'
      ctx.textAlign = 'center'
      for (const mx of block.markX) {
        const my = fn(mx)
        if (!Number.isFinite(my) || my < yMin || my > yMax) continue
        const cx = toCanvasX(mx)
        const cy = toCanvasY(my)
        ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2)
        ctx.fill(); ctx.stroke()
        ctx.fillStyle = '#374151'
        ctx.fillText(`(${+mx.toFixed(2)}, ${+my.toFixed(2)})`, cx, cy - 8)
        ctx.fillStyle = '#ec4899'
      }
    }
  }, [block])

  return (
    <div style={{ margin: '10px 0' }}>
      {block.label && (
        <div style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 4 }}>
          {block.label}
        </div>
      )}
      <div style={{
        display: 'inline-block',
        background: 'white', borderRadius: 8,
        border: '1px solid #e5e7eb',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        overflow: 'hidden',
        padding: '8px',
      }}>
        <canvas ref={canvasRef} width={W} height={H} style={{ display: 'block' }} />
        <div style={{ fontSize: 10, color: '#9ca3af', textAlign: 'center', marginTop: 2, fontFamily: 'monospace' }}>
          y = {block.expression}
        </div>
      </div>
    </div>
  )
}

// ─── Block classification ──────────────────────────────────────────────────────
// "Tool result" blocks come from tool calls and should be rendered as a side
// panel at the end of the message rather than inline with narrative content.

const TOOL_BLOCK_TYPES = new Set([
  'info_card', 'three_scene', 'artwork',
  'planet_card', 'planet_compare', 'math_plot', 'chess_board',
])

// ─── Main renderer ─────────────────────────────────────────────────────────────

export interface AcrossBlockRendererProps {
  blocks: BlockDefinition[]
  onChoice?: (variableName: string, value: string, label: string) => void
}

function renderBlock(block: BlockDefinition, i: number, onChoice?: (v: string, val: string, label: string) => void) {
  switch (block.type) {
    case 'scene_header': return <SceneHeaderBlock key={i} block={block} />
    case 'text':         return <TextBlock key={i} block={block} />
    case 'character':    return <CharacterBlock key={i} block={block} />
    case 'image':        return <ImageBlock key={i} block={block} />
    case 'chess_board':  return <ChessBoardBlock key={i} block={block} />
    case 'choice':       return <ChoiceBlock key={i} block={block} onChoice={onChoice} />
    case 'info_card':    return <InfoCardBlock key={i} block={block} />
    case 'progress':     return <ProgressBlock key={i} block={block} />
    case 'divider':      return <DividerBlock key={i} />
    case 'dialogue':     return <DialogueBlock key={i} block={block} />
    case 'chess_game':   return null
    case 'artwork':      return <ArtworkBlock key={i} block={block} />
    case 'three_scene':  return <ThreeSceneBlock key={i} block={block} />
    case 'planet_card':  return <PlanetCardBlock key={i} block={block} />
    case 'planet_compare': return <PlanetCompareBlock key={i} block={block} />
    case 'math_plot':    return <MathPlotBlock key={i} block={block} />
    default:             return null
  }
}

export function AcrossBlockRenderer({ blocks, onChoice }: AcrossBlockRendererProps) {
  // Hoist image blocks to top as cinematic hero banners
  const imageBlocks = blocks.filter(b => b.type === 'image') as Extract<BlockDefinition, { type: 'image' }>[]
  const nonImage = blocks.filter(b => b.type !== 'image')

  // Narrative blocks flow normally; tool results appear below with a subtle divider
  const narrativeBlocks = nonImage.filter(b => !TOOL_BLOCK_TYPES.has(b.type))
  const toolBlocks = nonImage.filter(b => TOOL_BLOCK_TYPES.has(b.type))

  return (
    <div style={{ margin: '4px 0' }}>
      {/* Cinematic hero images */}
      {imageBlocks.map((block, i) => <ImageBlock key={`img-${i}`} block={block} />)}

      {/* Narrative content */}
      {narrativeBlocks.map((block, i) => renderBlock(block, i, onChoice))}

      {/* Tool results — full-width, visually distinct, below narrative */}
      {toolBlocks.length > 0 && (
        <div style={{
          marginTop: 12,
          paddingTop: 10,
          borderTop: '1px solid #e5e7eb',
        }}>
          {toolBlocks.map((block, i) => renderBlock(block, i, onChoice))}
        </div>
      )}
    </div>
  )
}
