import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getModel } from '@shared/models'
import { createModelDependencies } from '@/adapters'
import { settingsStore } from '@/stores/settingsStore'
import { SessionSettingsSchema } from '@shared/types'
import { lastUsedModelStore } from '@/stores/lastUsedModelStore'
import { graphsApi } from '@/across/api'
import type { Graph, EncounterTheme } from '@shared/across/types'
import { StageGridEditor, COLUMNS, defaultGridNodeData, type GridNode } from './StageGridEditor'
import { serializeGridToGraph, deserializeGraphToGrid } from './stageGridSerializer'
import { NODE_COLORS, NODE_LABELS } from './NodeTypes'
import { toolRegistry, lookupTool } from '@/across/tools/registry'

// ─── Tool default args ─────────────────────────────────────────────────────────

const TOOL_DEFAULTS: Record<string, Record<string, unknown>> = {
  // Chess
  lichess_daily_puzzle:    {},
  lichess_puzzle_by_theme: { theme: 'fork', difficulty: 'normal' },
  lichess_cloud_eval:      { fen: '{{puzzleFen}}' },
  // Astronomy
  astronomy_planet:        { planet: 'mars' },
  astronomy_compare:       { planet1: 'earth', planet2: 'jupiter' },
  // Math
  math_plot:               { expression: 'sin(x)', xMin: -10, xMax: 10 },
  math_evaluate:           { expression: 'x^2', values: [0, 1, 2, 3] },
  // Science 3D
  pdb_molecule:            { pdbId: '1CRN' },
  pubchem_molecule:        { molecule: 'caffeine' },
  usgs_earthquakes:        { period: 'week', minMagnitude: 5 },
  nasa_horizons_planet:    { planet: 'all', showOrbits: true },
  // Art
  met_artwork:             { query: 'impressionism', department: '' },
  chicago_artwork:         { query: 'monet' },
}

const TOOL_NAMES = Object.keys(toolRegistry)

// Friendly labels and category grouping for the tool picker dropdown
const TOOL_CATEGORIES: { label: string; tools: { value: string; label: string }[] }[] = [
  {
    label: 'Art',
    tools: [
      { value: 'met_artwork',     label: 'Met Museum — Search artwork' },
      { value: 'chicago_artwork', label: 'Chicago Art Institute — Search artwork' },
    ],
  },
  {
    label: 'Astronomy',
    tools: [
      { value: 'astronomy_planet',        label: 'Planet facts' },
      { value: 'astronomy_compare',       label: 'Compare two planets' },
      { value: 'nasa_horizons_planet',    label: 'NASA Horizons — Solar system 3D' },
    ],
  },
  {
    label: 'Science',
    tools: [
      { value: 'pubchem_molecule', label: 'PubChem — 3D molecule viewer' },
      { value: 'pdb_molecule',     label: 'PDB — Protein structure viewer' },
      { value: 'usgs_earthquakes', label: 'USGS — Recent earthquakes' },
    ],
  },
  {
    label: 'Math',
    tools: [
      { value: 'math_plot',     label: 'Plot a function' },
      { value: 'math_evaluate', label: 'Evaluate expression at values' },
    ],
  },
  {
    label: 'Chess',
    tools: [
      { value: 'lichess_daily_puzzle',    label: 'Lichess — Daily puzzle' },
      { value: 'lichess_puzzle_by_theme', label: 'Lichess — Puzzle by theme' },
      { value: 'lichess_cloud_eval',      label: 'Lichess — Cloud evaluation' },
    ],
  },
]

// Flat label lookup for display elsewhere
const TOOL_LABEL: Record<string, string> = Object.fromEntries(
  TOOL_CATEGORIES.flatMap(c => c.tools.map(t => [t.value, t.label]))
)

// ─── Per-tool structured arg editors ──────────────────────────────────────────

const PLANETS = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'sun']
const LICHESS_THEMES = ['fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'mateIn1', 'mateIn2', 'sacrifice', 'endgame', 'opening', 'middlegame', 'crushing', 'hangingPiece']
const MET_DEPARTMENTS = ['', 'American Decorative Arts', 'American Paintings and Sculpture', 'Ancient Near Eastern Art', 'Arms and Armor', 'Arts of Africa, Oceania, and the Americas', 'Asian Art', 'Costume Institute', 'Drawings and Prints', 'Egyptian Art', 'European Paintings', 'European Sculpture and Decorative Arts', 'Greek and Roman Art', 'Islamic Art', 'Medieval Art', 'Modern and Contemporary Art', 'Musical Instruments', 'Photographs', 'The American Wing']

const PUBCHEM_MOLECULES = [
  { value: 'caffeine',        label: 'Caffeine' },
  { value: 'aspirin',         label: 'Aspirin' },
  { value: 'glucose',         label: 'Glucose' },
  { value: 'ethanol',         label: 'Ethanol (alcohol)' },
  { value: 'water',           label: 'Water (H₂O)' },
  { value: 'carbon dioxide',  label: 'Carbon Dioxide (CO₂)' },
  { value: 'acetone',         label: 'Acetone' },
  { value: 'benzene',         label: 'Benzene' },
  { value: 'penicillin',      label: 'Penicillin' },
  { value: 'dopamine',        label: 'Dopamine' },
  { value: 'serotonin',       label: 'Serotonin' },
  { value: 'cholesterol',     label: 'Cholesterol' },
  { value: 'ascorbic acid',   label: 'Vitamin C (Ascorbic Acid)' },
  { value: 'testosterone',    label: 'Testosterone' },
  { value: 'ATP',             label: 'ATP (adenosine triphosphate)' },
  { value: 'DNA',             label: 'DNA (deoxyadenosine)' },
  { value: 'sucrose',         label: 'Sucrose (table sugar)' },
  { value: 'fructose',        label: 'Fructose' },
  { value: 'methane',         label: 'Methane (CH₄)' },
  { value: 'sodium chloride', label: 'Sodium Chloride (table salt)' },
  { value: 'ibuprofen',       label: 'Ibuprofen' },
  { value: 'melatonin',       label: 'Melatonin' },
  { value: 'nicotine',        label: 'Nicotine' },
  { value: 'morphine',        label: 'Morphine' },
  { value: 'thc',             label: 'THC (cannabis)' },
  { value: '__custom__',      label: '— Custom name…' },
]

const PDB_MOLECULES = [
  { value: '1CRN', label: '1CRN — Crambin (small seed protein)' },
  { value: '1BNA', label: '1BNA — B-DNA double helix' },
  { value: '4HHB', label: '4HHB — Hemoglobin (oxygen transport)' },
  { value: '1MBN', label: '1MBN — Myoglobin (muscle oxygen storage)' },
  { value: '2BGH', label: '2BGH — Insulin dimer' },
  { value: '1GFL', label: '1GFL — Green fluorescent protein (GFP)' },
  { value: '1TIM', label: '1TIM — Triosephosphate isomerase' },
  { value: '1AON', label: '1AON — GroEL chaperonin' },
  { value: '3HHR', label: '3HHR — Human growth hormone' },
  { value: '1HSG', label: '1HSG — HIV-1 protease' },
  { value: '6LU7', label: '6LU7 — SARS-CoV-2 main protease' },
  { value: '__custom__', label: '— Custom PDB ID…' },
]

const MATH_PRESETS = [
  { value: '',                          label: '— Pick a preset…' },
  { value: 'sin(x)',                    label: 'sin(x) — Sine wave' },
  { value: 'cos(x)',                    label: 'cos(x) — Cosine wave' },
  { value: 'x^2',                       label: 'x² — Parabola' },
  { value: 'x^3 - 3*x',                label: 'x³ − 3x — Cubic' },
  { value: '1/x',                       label: '1/x — Hyperbola' },
  { value: 'sqrt(x)',                   label: '√x — Square root' },
  { value: 'abs(x)',                    label: '|x| — Absolute value' },
  { value: 'e^x',                       label: 'eˣ — Exponential growth' },
  { value: 'log(x)',                    label: 'log(x) — Natural log' },
  { value: 'sin(x)/x',                 label: 'sin(x)/x — Sinc function' },
  { value: 'x^2 - 4*x + 3',            label: 'x² − 4x + 3 — Quadratic' },
  { value: '2*x + 1',                  label: '2x + 1 — Linear' },
]

function ToolArgsPanel({
  toolName,
  args,
  onChange,
}: {
  toolName: string
  args: Record<string, unknown>
  onChange: (patch: Record<string, unknown>) => void
}) {
  const s = inputStyle

  function field(label: string, key: string, placeholder?: string) {
    return (
      <div key={key}>
        <label style={labelStyle}>{label}</label>
        <input
          value={(args[key] as string) ?? ''}
          onChange={(e) => onChange({ ...args, [key]: e.target.value })}
          style={s}
          placeholder={placeholder}
        />
      </div>
    )
  }

  function numField(label: string, key: string) {
    return (
      <div key={key}>
        <label style={labelStyle}>{label}</label>
        <input
          type="number"
          value={(args[key] as number) ?? ''}
          onChange={(e) => onChange({ ...args, [key]: parseFloat(e.target.value) })}
          style={s}
        />
      </div>
    )
  }

  function dropdown(label: string, key: string, options: { value: string; label: string }[]) {
    return (
      <div key={key}>
        <label style={labelStyle}>{label}</label>
        <select
          value={(args[key] as string) ?? ''}
          onChange={(e) => onChange({ ...args, [key]: e.target.value })}
          style={{ ...s, cursor: 'pointer' }}
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    )
  }

  switch (toolName) {
    case 'lichess_daily_puzzle':
      return <p style={{ fontSize: 11, color: '#6b7280', margin: 0 }}>No arguments — fetches today's puzzle automatically.</p>

    case 'lichess_puzzle_by_theme':
      return <>
        {dropdown('Theme', 'theme', LICHESS_THEMES.map((t) => ({ value: t, label: t })))}
        {dropdown('Difficulty', 'difficulty', [
          { value: 'easiest', label: 'Easiest' },
          { value: 'easier', label: 'Easier' },
          { value: 'normal', label: 'Normal' },
          { value: 'harder', label: 'Harder' },
          { value: 'hardest', label: 'Hardest' },
        ])}
      </>

    case 'lichess_cloud_eval':
      return <>{field('FEN', 'fen', '{{puzzleFen}} or a FEN string')}</>

    case 'astronomy_planet':
      return <>{dropdown('Planet', 'planet', PLANETS.map((p) => ({ value: p, label: p.charAt(0).toUpperCase() + p.slice(1) })))}</>

    case 'astronomy_compare':
      return <>
        {dropdown('Planet 1', 'planet1', PLANETS.map((p) => ({ value: p, label: p.charAt(0).toUpperCase() + p.slice(1) })))}
        {dropdown('Planet 2', 'planet2', PLANETS.map((p) => ({ value: p, label: p.charAt(0).toUpperCase() + p.slice(1) })))}
      </>

    case 'math_plot': {
      const preset = MATH_PRESETS.find(p => p.value === args.expression) ? args.expression as string : ''
      return <>
        <div>
          <label style={labelStyle}>Preset expression</label>
          <select
            value={preset}
            onChange={(e) => {
              if (e.target.value) onChange({ ...args, expression: e.target.value })
            }}
            style={{ ...s, cursor: 'pointer' }}
          >
            {MATH_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>
        {field('Expression', 'expression', 'e.g. sin(x), x^2 - 3*x + 2')}
        {numField('X Min', 'xMin')}
        {numField('X Max', 'xMax')}
        {field('Label (optional)', 'label', 'Chart title')}
      </>
    }

    case 'math_evaluate':
      return <>
        {field('Expression', 'expression', 'e.g. x^2')}
        <div>
          <label style={labelStyle}>X Values (comma-separated)</label>
          <input
            value={Array.isArray(args.values) ? (args.values as number[]).join(', ') : ''}
            onChange={(e) => {
              const vals = e.target.value.split(',').map((v) => parseFloat(v.trim())).filter((v) => !isNaN(v))
              onChange({ ...args, values: vals })
            }}
            style={s}
            placeholder="0, 1, 2, 3, 4"
          />
        </div>
      </>

    case 'pdb_molecule': {
      const pdbVal = (args.pdbId as string) ?? ''
      const isCustomPdb = pdbVal !== '' && !PDB_MOLECULES.find(m => m.value === pdbVal && m.value !== '__custom__')
      return <>
        <div>
          <label style={labelStyle}>Structure</label>
          <select
            value={isCustomPdb ? '__custom__' : pdbVal}
            onChange={(e) => {
              if (e.target.value !== '__custom__') onChange({ ...args, pdbId: e.target.value })
              else onChange({ ...args, pdbId: '' })
            }}
            style={{ ...s, cursor: 'pointer' }}
          >
            <option value="">— select a structure —</option>
            {PDB_MOLECULES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        {(isCustomPdb || pdbVal === '') && (
          <div>
            <label style={labelStyle}>Custom PDB ID</label>
            <input value={pdbVal} onChange={(e) => onChange({ ...args, pdbId: e.target.value })} style={s} placeholder="e.g. 1CRN" />
          </div>
        )}
      </>
    }

    case 'pubchem_molecule': {
      const molVal = (args.molecule as string) ?? ''
      const knownMol = PUBCHEM_MOLECULES.find(m => m.value === molVal && m.value !== '__custom__')
      const isCustomMol = molVal !== '' && !knownMol
      return <>
        <div>
          <label style={labelStyle}>Molecule</label>
          <select
            value={isCustomMol ? '__custom__' : molVal}
            onChange={(e) => {
              if (e.target.value !== '__custom__') onChange({ ...args, molecule: e.target.value })
              else onChange({ ...args, molecule: '' })
            }}
            style={{ ...s, cursor: 'pointer' }}
          >
            <option value="">— select a molecule —</option>
            {PUBCHEM_MOLECULES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        {(isCustomMol || molVal === '') && (
          <div>
            <label style={labelStyle}>Custom molecule name</label>
            <input value={molVal} onChange={(e) => onChange({ ...args, molecule: e.target.value })} style={s} placeholder="e.g. melatonin" />
          </div>
        )}
      </>
    }

    case 'usgs_earthquakes':
      return <>
        {dropdown('Time Period', 'period', [
          { value: 'day', label: 'Past Day' },
          { value: 'week', label: 'Past Week' },
          { value: 'month', label: 'Past Month' },
        ])}
        {numField('Min Magnitude', 'minMagnitude')}
      </>

    case 'nasa_horizons_planet':
      return <>
        {dropdown('Planet', 'planet', [
          { value: 'all', label: 'Full Solar System' },
          ...PLANETS.map((p) => ({ value: p, label: p.charAt(0).toUpperCase() + p.slice(1) })),
        ])}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <input
            id="showOrbits"
            type="checkbox"
            checked={(args.showOrbits as boolean) ?? true}
            onChange={(e) => onChange({ ...args, showOrbits: e.target.checked })}
          />
          <label htmlFor="showOrbits" style={{ fontSize: 12, color: '#374151' }}>Show orbit paths</label>
        </div>
      </>

    case 'met_artwork':
      return <>
        {field('Search Query', 'query', 'e.g. impressionism, portrait, landscape')}
        {dropdown('Department (optional)', 'department', MET_DEPARTMENTS.map((d) => ({ value: d, label: d || '— Any department —' })))}
      </>

    case 'chicago_artwork':
      return <>{field('Search Query', 'query', 'e.g. monet, abstract, ancient')}</>

    default:
      // Fallback JSON editor for unknown tools
      return (
        <div>
          <label style={labelStyle}>Tool Args (JSON)</label>
          <textarea
            value={JSON.stringify(args, null, 2)}
            onChange={(e) => {
              try { onChange(JSON.parse(e.target.value)) } catch { /* ignore */ }
            }}
            rows={4}
            style={{ ...s, resize: 'vertical', fontFamily: 'monospace', fontSize: 11 }}
          />
        </div>
      )
  }
}

function ToolPreviewPanel({ toolName, args }: { toolName: string; args: Record<string, unknown> }) {
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle')
  const [result, setResult] = useState<import('@/across/tools/types').ToolResult | null>(null)
  const [error, setError] = useState('')

  const handleRun = async () => {
    const handler = lookupTool(toolName)
    if (!handler) { setError('Tool not found in registry'); setState('error'); return }
    setState('running')
    setError('')
    setResult(null)
    try {
      const r = await handler(args)
      setResult(r)
      setState('done')
    } catch (err) {
      setError(String(err))
      setState('error')
    }
  }

  return (
    <div style={{ marginTop: 8 }}>
      <button
        onClick={handleRun}
        disabled={!toolName || state === 'running'}
        style={{
          width: '100%', padding: '6px 0', fontSize: 12, fontWeight: 600,
          background: state === 'running' ? '#e5e7eb' : '#6366f1',
          color: state === 'running' ? '#9ca3af' : 'white',
          border: 'none', borderRadius: 6, cursor: toolName && state !== 'running' ? 'pointer' : 'not-allowed',
        }}
      >
        {state === 'running' ? '⏳ Running…' : '▶ Test Tool'}
      </button>

      {state === 'error' && (
        <div style={{ marginTop: 6, padding: '6px 8px', background: '#fef2f2', borderRadius: 4, fontSize: 11, color: '#dc2626' }}>
          {error}
        </div>
      )}

      {state === 'done' && result && (
        <div style={{ marginTop: 6, padding: '6px 8px', background: '#f0fdf4', borderRadius: 4, fontSize: 11, color: '#166534' }}>
          ✓ {TOOL_LABEL[toolName] ?? toolName} — {result.blocks?.length ?? 0} block(s) · {Object.keys(result.variables ?? {}).length} var(s): {Object.keys(result.variables ?? {}).join(', ')}
        </div>
      )}
    </div>
  )
}

// ─── Shared image generation helper ───────────────────────────────────────────

async function generateImageForPrompt(prompt: string): Promise<string | null> {
  const globalSettings = settingsStore.getState().getSettings()
  const dependencies   = await createModelDependencies()
  const pictureModel   = lastUsedModelStore.getState().picture
  const useStored      = pictureModel && pictureModel.provider !== 'chatbox-ai'
  const provider       = useStored ? pictureModel!.provider : 'openai'
  const modelId        = useStored ? pictureModel!.modelId  : 'dall-e-3'
  if (!useStored) {
    const openaiKey = globalSettings.providers?.['openai']?.apiKey
    if (!openaiKey) return null
  }
  const sessionSettings = SessionSettingsSchema.parse({ ...globalSettings, provider, modelId })
  const model = getModel(sessionSettings, globalSettings, { uuid: '' }, dependencies)
  if (!model?.paint) return null
  const results = await model.paint({ prompt, num: 1, aspectRatio: '2:3' })
  return results[0] ?? null
}

// ─── Types ─────────────────────────────────────────────────────────────────────

interface GraphSummary {
  id: string
  name: string
  characterId: string
  updatedAt: string
}

// ─── ImageNodePanel ────────────────────────────────────────────────────────────

function ImageNodePanel({
  d,
  updateData,
}: {
  d: Record<string, unknown>
  updateData: (patch: Record<string, unknown>) => void
}) {
  const [generating, setGenerating] = useState(false)
  const [error, setError]           = useState('')

  const handleGenerate = async () => {
    const prompt = (d.prompt as string ?? '').trim()
    if (!prompt) { setError('Add a prompt first'); return }
    setGenerating(true)
    setError('')
    try {
      const imageData = await generateImageForPrompt(prompt)
      if (imageData) updateData({ imageData })
      else setError('No image model configured. Add an OpenAI API key in Settings → Providers → OpenAI.')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setGenerating(false)
    }
  }

  const imageData = (d.imageData as string) || ''
  const prompt    = (d.prompt as string) || ''

  return (
    <>
      <div>
        <label style={labelStyle}>Prompt</label>
        <textarea
          value={prompt}
          onChange={(e) => updateData({ prompt: e.target.value })}
          rows={4}
          style={{ ...inputStyle, resize: 'vertical', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}
          placeholder="A candlelit chessboard in a dimly lit café, 1950s Paris, cinematic…"
        />
      </div>
      <button
        onClick={handleGenerate}
        disabled={generating || !prompt.trim()}
        style={{
          background: generating ? '#d1d5db' : '#f97316',
          color: 'white', border: 'none', borderRadius: 5,
          padding: '6px 0', fontSize: 12, fontWeight: 600,
          cursor: generating || !prompt.trim() ? 'not-allowed' : 'pointer',
          width: '100%',
        }}
      >
        {generating ? 'Generating…' : '🖼 Generate Image'}
      </button>
      {error && <div style={{ fontSize: 11, color: '#ef4444' }}>{error}</div>}
      {imageData && (
        <div style={{ width: '100%', aspectRatio: '2/3', borderRadius: 8, overflow: 'hidden', boxShadow: '0 2px 12px rgba(0,0,0,0.15)' }}>
          <img src={imageData} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </div>
      )}
    </>
  )
}

// ─── SimulationNodePanel ──────────────────────────────────────────────────────

const SIM_CONFIG_PROMPT = `You are configuring a projectile physics simulation for an educational lesson.
Given a description of the scenario, return ONLY a valid JSON object with this exact shape (no extra fields):
{
  "gravity": <number, m/s²>,
  "planetName": "<string>",
  "targetX": <number, target distance in metres>,
  "targetTolerance": <number, acceptable error in metres, typically 5–30>,
  "maxVelocity": <number, slider max in m/s, typically 40–120>,
  "narrative": "<one sentence shown to student above the sim>",
  "hint": "<optional one-sentence physics hint, or empty string>",
  "controls": {
    "angle":    { "min": 5, "max": 85, "default": 45, "label": "<e.g. Launch angle (°)>" },
    "velocity": { "min": 10, "max": <maxVelocity>, "default": <sensible starting value>, "label": "<e.g. Initial speed (m/s)>" }
  }
}

Gravity reference: Earth 9.81, Moon 1.62, Mars 3.72, Jupiter 24.79, Venus 8.87, Mercury 3.7.
Make the targetX achievable but require the student to think about angle/velocity trade-offs.`

function SimulationNodePanel({
  d,
  updateData,
}: {
  d: Record<string, unknown>
  updateData: (patch: Record<string, unknown>) => void
}) {
  const [generating, setGenerating] = useState(false)
  const [error, setError]           = useState('')

  const handleGenerate = async () => {
    const description = (d.description as string ?? '').trim()
    if (!description) { setError('Add a description first'); return }
    setGenerating(true)
    setError('')
    try {
      const globalSettings  = settingsStore.getState().getSettings()
      const sessionSettings = SessionSettingsSchema.parse({
        ...globalSettings,
        provider: globalSettings.defaultChatModel?.provider,
        modelId:  globalSettings.defaultChatModel?.model,
      })
      const dependencies = await createModelDependencies()
      const model = getModel(sessionSettings, globalSettings, { uuid: '' }, dependencies)
      if (!model) throw new Error('No AI model configured.')

      const result = await model.chat(
        [
          { role: 'system' as const, content: SIM_CONFIG_PROMPT },
          { role: 'user' as const, content: description },
        ],
        {}
      )
      const raw = result.contentParts
        .filter((p) => p.type === 'text')
        .map((p) => ('text' in p ? (p.text as string) : ''))
        .join('')
        .trim()
      const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
      const parsed = JSON.parse(stripped)
      updateData({ simConfig: parsed })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setGenerating(false)
    }
  }

  const cfg = d.simConfig as Record<string, unknown> | undefined
  const hasConfig = cfg && Object.keys(cfg).length > 0

  return (
    <>
      <div>
        <label style={labelStyle}>Simulation Type</label>
        <select
          value={(d.simType as string) ?? 'projectile'}
          onChange={(e) => updateData({ simType: e.target.value })}
          style={{ ...inputStyle, cursor: 'pointer' }}
        >
          <option value="projectile">Projectile Motion</option>
        </select>
      </div>
      <div>
        <label style={labelStyle}>Description</label>
        <textarea
          value={(d.description as string) ?? ''}
          onChange={(e) => updateData({ description: e.target.value })}
          rows={3}
          style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
          placeholder="e.g. Mars gravity, student launches a probe to hit a crater 600m away"
        />
      </div>
      <button
        onClick={handleGenerate}
        disabled={generating || !(d.description as string)?.trim()}
        style={{
          background: generating ? '#d1d5db' : '#8b5cf6',
          color: 'white', border: 'none', borderRadius: 5,
          padding: '6px 0', fontSize: 12, fontWeight: 600,
          cursor: generating || !(d.description as string)?.trim() ? 'not-allowed' : 'pointer',
          width: '100%',
        }}
      >
        {generating ? 'Generating…' : '⚗️ Generate Sim Config'}
      </button>
      {error && <div style={{ fontSize: 11, color: '#ef4444' }}>{error}</div>}
      {hasConfig && (
        <div>
          <label style={labelStyle}>Generated Config</label>
          <pre style={{
            fontSize: 10, background: '#f8fafc', border: '1px solid #e5e7eb',
            borderRadius: 5, padding: 8, overflowX: 'auto', whiteSpace: 'pre-wrap',
            wordBreak: 'break-all', color: '#374151', maxHeight: 180, overflowY: 'auto',
          }}>
            {JSON.stringify(cfg, null, 2)}
          </pre>
          <button
            onClick={() => updateData({ simConfig: {} })}
            style={{ fontSize: 10, color: '#9ca3af', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0' }}
          >
            ✕ Clear config
          </button>
        </div>
      )}
    </>
  )
}

// ─── PropertiesPanel ──────────────────────────────────────────────────────────

function PropertiesPanel({
  node,
  rowCount,
  onChange,
}: {
  node: GridNode
  rowCount: number
  onChange: (updated: GridNode) => void
}) {
  const d = node.data

  const update = (patch: Partial<GridNode>) => onChange({ ...node, ...patch })
  const updateData = (patch: Record<string, unknown>) =>
    onChange({ ...node, data: { ...node.data, ...patch } })

  const color = NODE_COLORS[node.type] ?? '#6b7280'

  return (
    <div
      style={{
        width: 'clamp(220px, 22%, 300px)',
        background: 'white',
        borderLeft: '1px solid #e5e7eb',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        overflowY: 'auto',
      }}
    >
      {/* Header */}
      <div
        style={{
          background: color,
          color: 'white',
          padding: '8px 12px',
          fontSize: 11,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          flexShrink: 0,
        }}
      >
        {NODE_LABELS[node.type] ?? node.type}
      </div>

      <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* Position */}
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Turn</label>
            <select
              value={node.row}
              onChange={(e) => update({ row: Number(e.target.value) })}
              style={inputStyle}
            >
              {Array.from({ length: rowCount }, (_, i) => (
                <option key={i} value={i}>Turn {i + 1}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Column</label>
            <div style={{ ...inputStyle, background: '#f9fafb', color: '#6b7280', display: 'flex', alignItems: 'center', gap: 4 }}>
              {COLUMNS[node.col]?.icon} {COLUMNS[node.col]?.label}
            </div>
          </div>
        </div>

        {/* Row span */}
        <div>
          <label style={labelStyle}>Row Span</label>
          <input
            type="number"
            min={1}
            max={rowCount - node.row}
            value={node.rowSpan}
            onChange={(e) => update({ rowSpan: Math.max(1, Math.min(rowCount - node.row, Number(e.target.value))) })}
            style={inputStyle}
          />
        </div>

        {/* Type-specific fields */}
        {node.type === 'scene' && (
          <>
            <div>
              <label style={labelStyle}>Location Name</label>
              <input
                value={(d.location as string) ?? ''}
                onChange={(e) => updateData({ location: e.target.value })}
                style={inputStyle}
                placeholder="e.g. Reykjavík, Iceland"
              />
            </div>
            <div>
              <label style={labelStyle}>Year / Period</label>
              <input
                value={(d.year as string) ?? ''}
                onChange={(e) => updateData({ year: e.target.value })}
                style={inputStyle}
                placeholder="e.g. 1972"
              />
            </div>
            <div>
              <label style={labelStyle}>Atmosphere</label>
              <textarea
                value={(d.atmosphere as string) ?? ''}
                onChange={(e) => updateData({ atmosphere: e.target.value })}
                rows={2}
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}
                placeholder="2-3 sensory details…"
              />
            </div>
            <div>
              <label style={labelStyle}>Narrator Prompt</label>
              <textarea
                value={(d.prompt as string) ?? ''}
                onChange={(e) => updateData({ prompt: e.target.value })}
                rows={5}
                style={{ ...inputStyle, resize: 'vertical', minHeight: 80, fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}
                placeholder="Scene prompt for the narrator AI…"
              />
            </div>
          </>
        )}

        {node.type === 'gate' && (
          <>
            <div>
              <label style={labelStyle}>Rubric</label>
              <textarea
                value={(d.rubric as string) ?? ''}
                onChange={(e) => updateData({ rubric: e.target.value })}
                rows={3}
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}
                placeholder="What must the student demonstrate?"
              />
            </div>
            <div>
              <label style={labelStyle}>Pass Condition</label>
              <input
                value={(d.passCondition as string) ?? ''}
                onChange={(e) => updateData({ passCondition: e.target.value })}
                style={inputStyle}
                placeholder="e.g. variables.eval_accuracy > 0.7"
              />
            </div>
            <div>
              <label style={labelStyle}>Max Attempts</label>
              <input
                type="number"
                min={1}
                value={(d.maxAttempts as number) ?? 3}
                onChange={(e) => updateData({ maxAttempts: Number(e.target.value) })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Concept Tag</label>
              <input
                value={(d.conceptTag as string) ?? ''}
                onChange={(e) => updateData({ conceptTag: e.target.value })}
                style={inputStyle}
                placeholder="Concept marked on pass (optional)"
              />
            </div>
            <div>
              <label style={labelStyle}>PASS → Stage</label>
              <select
                value={node.passRow ?? ''}
                onChange={(e) => update({ passRow: e.target.value === '' ? undefined : Number(e.target.value) })}
                style={inputStyle}
              >
                <option value="">Auto (next stage)</option>
                {Array.from({ length: rowCount }, (_, i) => (
                  <option key={i} value={i}>Stage {i + 1}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>FAIL → Stage</label>
              <select
                value={node.failRow ?? ''}
                onChange={(e) => update({ failRow: e.target.value === '' ? undefined : Number(e.target.value) })}
                style={inputStyle}
              >
                <option value="">Auto (next stage)</option>
                {Array.from({ length: rowCount }, (_, i) => (
                  <option key={i} value={i}>Stage {i + 1}</option>
                ))}
              </select>
            </div>
          </>
        )}

        {node.type === 'xp' && (
          <div>
            <label style={labelStyle}>Concept</label>
            <input
              value={(d.concept as string) ?? ''}
              onChange={(e) => updateData({ concept: e.target.value })}
              style={inputStyle}
              placeholder="e.g. the knight fork tactic"
            />
          </div>
        )}

        {node.type === 'tool_call' && (
          <>
            <div>
              <label style={labelStyle}>Tool</label>
              <select
                value={(d.toolName as string) ?? ''}
                onChange={(e) => {
                  const name = e.target.value
                  const defaults = TOOL_DEFAULTS[name] ?? {}
                  updateData({ toolName: name, toolArgs: defaults })
                }}
                style={{ ...inputStyle, cursor: 'pointer' }}
              >
                <option value="" disabled>— select a tool —</option>
                {TOOL_CATEGORIES.map((cat) => (
                  <optgroup key={cat.label} label={cat.label}>
                    {cat.tools.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <ToolArgsPanel
              toolName={(d.toolName as string) ?? ''}
              args={(d.toolArgs as Record<string, unknown>) ?? {}}
              onChange={(newArgs) => updateData({ toolArgs: newArgs })}
            />
            <ToolPreviewPanel
              toolName={(d.toolName as string) ?? ''}
              args={(d.toolArgs as Record<string, unknown>) ?? {}}
            />
          </>
        )}

        {node.type === 'image' && (
          <ImageNodePanel d={d} updateData={updateData} />
        )}

        {node.type === 'chess_game' && (
          <>
            <div>
              <label style={labelStyle}>FEN (empty = starting position)</label>
              <input
                value={(d.fen as string) ?? ''}
                onChange={(e) => updateData({ fen: e.target.value })}
                style={inputStyle}
                placeholder="FEN string or leave blank"
              />
            </div>
            <div>
              <label style={labelStyle}>Caption</label>
              <input
                value={(d.caption as string) ?? ''}
                onChange={(e) => updateData({ caption: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Player Color</label>
              <select
                value={(d.playerColor as string) ?? 'w'}
                onChange={(e) => updateData({ playerColor: e.target.value })}
                style={inputStyle}
              >
                <option value="w">White</option>
                <option value="b">Black</option>
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                id="analyzeOnMove"
                type="checkbox"
                checked={(d.analyzeOnMove as boolean) ?? false}
                onChange={(e) => updateData({ analyzeOnMove: e.target.checked })}
              />
              <label htmlFor="analyzeOnMove" style={{ fontSize: 12, color: '#374151' }}>
                Analyze on move
              </label>
            </div>
          </>
        )}

        {node.type === 'simulation' && (
          <SimulationNodePanel d={d} updateData={updateData} />
        )}

        {node.type === 'location' && (
          <>
            <div>
              <label style={labelStyle}>Name</label>
              <input
                value={(d.name as string) ?? ''}
                onChange={(e) => updateData({ name: e.target.value })}
                style={inputStyle}
                placeholder="e.g. Reykjavík"
              />
            </div>
            <div>
              <label style={labelStyle}>Year / Period (optional)</label>
              <input
                value={(d.year as string) ?? ''}
                onChange={(e) => updateData({ year: e.target.value })}
                style={inputStyle}
                placeholder="e.g. 1972"
              />
            </div>
            <div>
              <label style={labelStyle}>Atmosphere</label>
              <textarea
                value={(d.atmosphere as string) ?? ''}
                onChange={(e) => updateData({ atmosphere: e.target.value })}
                rows={3}
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}
                placeholder="2-3 sensory details…"
              />
            </div>
          </>
        )}

        {node.type === 'character' && (
          <>
            <div>
              <label style={labelStyle}>Name</label>
              <input
                value={(d.name as string) ?? ''}
                onChange={(e) => updateData({ name: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Role</label>
              <select
                value={(d.role as string) ?? 'mentor'}
                onChange={(e) => updateData({ role: e.target.value })}
                style={inputStyle}
              >
                <option value="mentor">Mentor</option>
                <option value="antagonist">Antagonist</option>
                <option value="peer">Peer</option>
                <option value="witness">Witness</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Voice / Style</label>
              <input
                value={(d.voice as string) ?? ''}
                onChange={(e) => updateData({ voice: e.target.value })}
                style={inputStyle}
                placeholder="e.g. sardonic, measured"
              />
            </div>
            <div>
              <label style={labelStyle}>Agenda (optional)</label>
              <input
                value={(d.agenda as string) ?? ''}
                onChange={(e) => updateData({ agenda: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Mood</label>
              <select
                value={(d.mood as string) ?? 'neutral'}
                onChange={(e) => updateData({ mood: e.target.value })}
                style={inputStyle}
              >
                <option value="neutral">Neutral</option>
                <option value="impatient">Impatient</option>
                <option value="impressed">Impressed</option>
                <option value="curious">Curious</option>
                <option value="skeptical">Skeptical</option>
              </select>
            </div>
          </>
        )}

        {node.type === 'npc_dialogue' && (
          <>
            <div>
              <label style={labelStyle}>Character</label>
              <input
                value={(d.character as string) ?? ''}
                onChange={(e) => updateData({ character: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Style</label>
              <select
                value={(d.style as string) ?? 'socratic'}
                onChange={(e) => updateData({ style: e.target.value })}
                style={inputStyle}
              >
                <option value="socratic">Socratic</option>
                <option value="demonstration">Demonstration</option>
                <option value="challenge">Challenge</option>
                <option value="story">Story</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Prompt</label>
              <textarea
                value={(d.prompt as string) ?? ''}
                onChange={(e) => updateData({ prompt: e.target.value })}
                rows={4}
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}
                placeholder="What the character wants to convey…"
              />
            </div>
          </>
        )}

      </div>
    </div>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 10,
  fontWeight: 700,
  color: '#6b7280',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  marginBottom: 4,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid #e5e7eb',
  borderRadius: 4,
  padding: '4px 8px',
  fontSize: 12,
  outline: 'none',
  background: 'white',
  color: '#111827',
}

// ─── GraphEditorPage ──────────────────────────────────────────────────────────

export function GraphEditorPage() {
  const navigate = useNavigate()

  // ── Grid state ─────────────────────────────────────────────────────────────

  const [gridNodes, setGridNodes] = useState<GridNode[]>([])
  const [rowCount, setRowCount] = useState(3)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // ── Graph metadata ─────────────────────────────────────────────────────────

  const [graphId, setGraphId]         = useState<string | undefined>(undefined)
  const [graphName, setGraphName]     = useState('Untitled Graph')
  const [characterId, setCharacterId] = useState('')
  const [narratorContext, setNarratorContext] = useState('')

  // ── UI state ───────────────────────────────────────────────────────────────

  const [status, setStatus]       = useState('')
  const [isDirty, setIsDirty]     = useState(false)
  const [showList, setShowList]   = useState(false)
  const [savedGraphs, setSavedGraphs] = useState<GraphSummary[]>([])
  const [isLegacy, setIsLegacy]   = useState(false)

  const fileMenuRef  = useRef<HTMLDivElement>(null)
  const [showFileMenu, setShowFileMenu] = useState(false)

  // ── Theme ─────────────────────────────────────────────────────────────────

  const [theme, setTheme]           = useState<EncounterTheme | null>(null)
  const [showTheme, setShowTheme]   = useState(false)
  const [genTheme, setGenTheme]     = useState(false)

  // ── AI generator ───────────────────────────────────────────────────────────

  const [showGenerator, setShowGenerator] = useState(false)
  const [genPrompt, setGenPrompt]         = useState('')
  const [generating, setGenerating]       = useState(false)
  const [genHistory, setGenHistory]       = useState<Array<{ prompt: string; result: string }>>([])
  const genInputRef   = useRef<HTMLTextAreaElement>(null)
  const genHistoryRef = useRef<HTMLDivElement>(null)

  // ── AI graph generator ─────────────────────────────────────────────────────

  const handleGenerate = useCallback(async () => {
    if (!genPrompt.trim() || generating || genTheme) return
    setGenerating(true)
    setStatus('Thinking…')

    try {
      const globalSettings = settingsStore.getState().getSettings()
      const sessionSettings = SessionSettingsSchema.parse({
        ...globalSettings,
        provider: globalSettings.defaultChatModel?.provider,
        modelId: globalSettings.defaultChatModel?.model,
      })
      const dependencies = await createModelDependencies()
      const model = getModel(sessionSettings, globalSettings, { uuid: '' }, dependencies)
      if (!model) throw new Error('No AI model configured. Add an API key in Settings.')

      const colDesc = COLUMNS.map((c, i) =>
        `  col ${i} "${c.label}" (${c.id}) — ${c.description} — allowed types: [${c.types.join(', ')}]`
      ).join('\n')

      const systemPrompt = `You are a lesson graph designer for an immersive educational RPG platform.
The student experiences lessons as a narrative — a time-travel adventure with real historical figures.
Return ONLY a valid JSON object. No markdown fences. No extra text.

━━━ GRID STRUCTURE ━━━

The lesson is laid out as a CSS grid with turns (rows) and semantic columns.
Each node occupies one cell (row, col) and can span multiple rows with rowSpan.

Columns (0-indexed):
${colDesc}

Each node:
{
  "id": "n_unique",
  "type": "scene | gate | tool_call | chess_game | image | location | character | npc_dialogue",
  "row": 0,        // 0-indexed turn row
  "col": 0,        // 0-indexed column (must match allowed types above)
  "rowSpan": 1,    // how many turns this card spans (1 = single turn)
  "data": { ... }  // type-specific fields (see below)
}

━━━ NODE DATA FIELDS ━━━

scene       — { "location": "City, Country", "year": "1972", "atmosphere": "2-3 sensory details", "prompt": "Rich narrative prompt: setting, character, challenge, tension. 3-5 sentences." }
              location/year/atmosphere are optional but inject variables used in the prompt. Always fill them in.
character   — { "name": "Full Name", "role": "mentor|antagonist|peer|witness", "voice": "sardonic, measured…", "agenda": "optional", "mood": "neutral|impatient|impressed|curious|skeptical" }
npc_dialogue— { "character": "Name", "style": "socratic|demonstration|challenge|story", "prompt": "What the character conveys…" }
chess_game  — { "fen": "", "caption": "Instruction above board", "playerColor": "w", "analyzeOnMove": true }
image       — { "prompt": "Describe the image to generate (atmospheric, painterly)", "imageData": "" }
gate        — { "rubric": "What student must demonstrate", "passCondition": "variables.eval_accuracy > 0.7", "maxAttempts": 3, "conceptTag": "concept name granted as XP on pass" }
             passRow / failRow (optional): turn row numbers to jump to on pass/fail (omit for sequential)
             conceptTag doubles as XP — always set it on gate nodes to mark what the student learned.
tool_call   — { "toolName": "<tool>", "toolArgs": { ... } }
  Available tools and their args:
  Chess:
    lichess_daily_puzzle    — toolArgs: {}
    lichess_puzzle_by_theme — toolArgs: { "theme": "fork|pin|skewer|mateIn1|mateIn2|sacrifice|endgame|opening", "difficulty": "easiest|easier|normal|harder|hardest" }
    lichess_cloud_eval      — toolArgs: { "fen": "{{puzzleFen}}" }
  Astronomy:
    astronomy_planet        — toolArgs: { "planet": "mercury|venus|earth|mars|jupiter|saturn|uranus|neptune|pluto" }
    astronomy_compare       — toolArgs: { "planet1": "earth", "planet2": "jupiter" }
  Math:
    math_plot               — toolArgs: { "expression": "sin(x)", "xMin": -10, "xMax": 10, "label": "optional title" }
    math_evaluate           — toolArgs: { "expression": "x^2", "values": [0, 1, 2, 3] }
  Science 3D (rendered as interactive Three.js):
    pdb_molecule            — toolArgs: { "pdbId": "1CRN" }  (any RCSB PDB ID)
    pubchem_molecule        — toolArgs: { "molecule": "caffeine" }  (any molecule name)
    usgs_earthquakes        — toolArgs: { "period": "day|week|month", "minMagnitude": 5 }
    nasa_horizons_planet    — toolArgs: { "planet": "all|mercury|venus|earth|mars|jupiter|saturn|uranus|neptune", "showOrbits": true }
  Art (rendered as 3D gallery):
    met_artwork             — toolArgs: { "query": "impressionism", "department": "European Paintings" }
    chicago_artwork         — toolArgs: { "query": "monet" }
  Use tool_call when the lesson benefits from live data, 3D visualizations, or interactive content.
simulation  — { "simType": "projectile", "description": "natural language scenario e.g. Mars gravity, hit crater 600m away", "simConfig": {} }
              Note: simConfig is generated at design time — leave it as {} in generated graphs.
end         — {}

━━━ LAYOUT RULES ━━━

- Start from row 0. Each new "scene" in the lesson is a new turn row.
- Put scene cards in col 0 (World) — they carry the location + narrator prompt. Span multiple rows if the setting persists.
- Put character cards in col 1 (Characters). Span multiple rows if the character is present across turns.
- Put npc_dialogue in col 2 (Story).
- Put image cards in col 3 (Image) — atmosphere/illustration images that display during a turn.
- Put gate (challenge/assessment) in col 4 (Challenge).
- Put tool_call and chess_game in col 5 (Milestone). XP is set via conceptTag on gate nodes — no separate xp node needed.
- A gate node can set passRow/failRow to jump to specific turns. Omit for auto (next turn).
- Use rowSpan > 1 for world/character cards that persist across multiple turns.
- Generate at least 2-3 turns with a scene+gate cycle before the end node.

━━━ EXAMPLE (2-turn lesson about Van Gogh's use of color) ━━━

{
  "graphName": "Van Gogh and the Power of Color",
  "nodes": [
    { "id": "n_sc1",   "type": "scene",       "row": 0, "col": 0, "rowSpan": 2, "data": { "location": "Arles, France", "year": "1888", "atmosphere": "Blazing summer heat, sunflower fields, the smell of linseed oil.", "prompt": "Van Gogh holds up a canvas smeared with yellow so intense it seems to vibrate. He turns to you. 'Color is not decoration,' he says. 'It is emotion made visible. Tell me — what does this yellow make you feel?'" } },
    { "id": "n_char1", "type": "character",   "row": 0, "col": 1, "rowSpan": 2, "data": { "name": "Vincent van Gogh", "role": "mentor", "voice": "passionate, raw, desperate to be understood", "mood": "intense" } },
    { "id": "n_img1",  "type": "image",       "row": 0, "col": 3, "rowSpan": 1, "data": { "prompt": "Vincent van Gogh painting in a sunflower field in Arles, France, 1888, dramatic golden light", "imageData": "" } },
    { "id": "n_tool1", "type": "tool_call",   "row": 0, "col": 5, "rowSpan": 1, "data": { "toolName": "met_artwork", "toolArgs": { "query": "van gogh sunflowers", "department": "European Paintings" } } },
    { "id": "n_gate1", "type": "gate",        "row": 0, "col": 4, "rowSpan": 1, "data": { "rubric": "Student explains how Van Gogh used color to express emotion, not just depict reality.", "passCondition": "variables.eval_accuracy > 0.7", "maxAttempts": 3, "conceptTag": "color as emotion" } },
    { "id": "n_npc1",  "type": "npc_dialogue","row": 1, "col": 2, "rowSpan": 1, "data": { "character": "Vincent van Gogh", "style": "challenge", "prompt": "Now show me you understand. Look at the blue in Starry Night — why did I paint the sky that way?" } },
    { "id": "n_gate2", "type": "gate",        "row": 1, "col": 4, "rowSpan": 1, "data": { "rubric": "Student connects the swirling blue to Van Gogh's emotional or mental state.", "passCondition": "variables.eval_accuracy > 0.6", "maxAttempts": 2, "conceptTag": "expressionist intent" } }
  ]
}

━━━ RETURN FORMAT ━━━

{
  "graphName": "Name of the lesson",
  "nodes": [ /* full replacement list — omitted nodes are deleted */ ]
}

Rules:
- Every node's col must be in the allowed types list for that column
- gate failRow should point back to the scene row to retry; passRow to the next turn
- Omit passRow/failRow to use sequential (next populated turn) routing
- World/Character cards should span across the turns where they are active`

      const existing = gridNodes.map(({ id, type, row, col, rowSpan, data, passRow, failRow }) => {
        // Strip imageData (base64 DALL-E images can be 300-500 KB = hundreds of thousands of tokens).
        // The model only needs to know the prompt, not the generated pixel data.
        const strippedData = type === 'image'
          ? { ...data, imageData: data.imageData ? '[generated]' : '' }
          : data
        return { id, type, row, col, rowSpan, data: strippedData, ...(passRow !== undefined ? { passRow } : {}), ...(failRow !== undefined ? { failRow } : {}) }
      })
      const hasContent = existing.length > 0

      // Include only the last 2 user prompts for conversational context.
      // The full assistant JSON is NOT included — the current grid state already
      // reflects all previous generations, so re-sending it doubles the token count
      // and triggers 429 TPM limits on subsequent generations.
      const historyMessages = genHistory.slice(-2).map((h) => ({
        role: 'user' as const,
        content: `Previous request: ${h.prompt}`,
      }))

      const userMessage = [
        hasContent
          ? `Current grid (${rowCount} turns):\n${JSON.stringify(existing, null, 2)}`
          : 'Current grid: empty',
        '',
        `Request: ${genPrompt.trim()}`,
      ].join('\n')

      const messages = [
        ...(model.isSupportSystemMessage?.() !== false
          ? [{ role: 'system' as const, content: systemPrompt }]
          : [{ role: 'user' as const, content: systemPrompt + '\n\n---\n\n' }]),
        ...historyMessages,
        { role: 'user' as const, content: userMessage },
      ]

      const result = await model.chat(messages, {})
      const raw = result.contentParts
        .filter((p) => p.type === 'text')
        .map((p) => ('text' in p ? p.text : ''))
        .join('')
        .trim()

      const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
      const parsed = JSON.parse(stripped) as {
        graphName?: string
        nodes: Array<{
          id: string; type: string; row: number; col: number; rowSpan: number
          data: Record<string, unknown>; passRow?: number; failRow?: number
        }>
      }

      // Index existing image nodes by id so we can restore their generated images below
      const existingImageDataById = new Map(
        gridNodes
          .filter(n => n.type === 'image' && (n.data.imageData as string))
          .map(n => [n.id, n.data.imageData as string])
      )

      // Validate column types — drop nodes that don't fit their column
      const validated: GridNode[] = parsed.nodes
        .filter(n => {
          const col = COLUMNS[n.col]
          return col && col.types.includes(n.type)
        })
        .map(n => {
          const base = { ...defaultGridNodeData(n.type), ...n.data }
          // Restore existing imageData for nodes that kept the same id (model response
          // comes back with imageData: "" because we stripped the base64 from context)
          if (n.type === 'image') {
            const existing = existingImageDataById.get(n.id)
            if (existing) base.imageData = existing
            else delete base.imageData  // let auto-gen pick it up below
          }
          return {
            id: n.id,
            type: n.type,
            row: n.row,
            col: n.col,
            rowSpan: Math.max(1, n.rowSpan ?? 1),
            data: base,
            ...(n.passRow !== undefined ? { passRow: n.passRow } : {}),
            ...(n.failRow !== undefined ? { failRow: n.failRow } : {}),
          }
        })

      const newRowCount = Math.max(3, ...validated.map(n => n.row + n.rowSpan))

      setGridNodes(validated)
      setRowCount(newRowCount)
      if (parsed.graphName) setGraphName(parsed.graphName)
      setIsDirty(true)

      const historyEntry = { prompt: genPrompt.trim(), result: stripped }
      setGenHistory((h) => [...h, historyEntry])
      setGenPrompt('')
      setStatus(`Generated ${validated.length} node(s) across ${newRowCount} turns`)

      // Auto-generate images for all image nodes that have a prompt
      const imageNodes = validated.filter(
        n => n.type === 'image' && (n.data.prompt as string)?.trim() && !(n.data.imageData as string)
      )
      if (imageNodes.length > 0) {
        setStatus(`Generating ${imageNodes.length} image(s)…`)
        await Promise.allSettled(
          imageNodes.map(async (node) => {
            const imageData = await generateImageForPrompt((node.data.prompt as string).trim())
            if (imageData) {
              setGridNodes(prev => prev.map(n => n.id === node.id ? { ...n, data: { ...n.data, imageData } } : n))
              setIsDirty(true)
            }
          })
        )
        setStatus('Images generated')
      }

      setTimeout(() => {
        if (genHistoryRef.current) genHistoryRef.current.scrollTop = genHistoryRef.current.scrollHeight
      }, 50)
    } catch (err) {
      // Include response body if available (ApiError.responseBody has the OpenAI error detail)
      const msg = err instanceof Error ? err.message : String(err)
      const body = (err as { responseBody?: string }).responseBody
      const detail = body ? (() => { try { return (JSON.parse(body) as { error?: { message?: string } }).error?.message } catch { return body.slice(0, 200) } })() : null
      setStatus(`Error: ${msg}${detail ? ` — ${detail}` : ''}`)
    } finally {
      setGenerating(false)
    }
  }, [genPrompt, generating, genTheme, genHistory, gridNodes, rowCount])

  // ── Theme generator ────────────────────────────────────────────────────────

  const handleGenerateTheme = useCallback(async () => {
    if (genTheme || generating) return
    setGenTheme(true)
    try {
      const globalSettings = settingsStore.getState().getSettings()
      const sessionSettings = SessionSettingsSchema.parse({
        ...globalSettings,
        provider: globalSettings.defaultChatModel?.provider,
        modelId: globalSettings.defaultChatModel?.model,
      })
      const dependencies = await createModelDependencies()
      const model = getModel(sessionSettings, globalSettings, { uuid: '' }, dependencies)
      if (!model) throw new Error('No AI model configured.')

      const context = [
        graphName !== 'Untitled Graph' ? `Lesson: ${graphName}` : '',
        narratorContext ? `World context: ${narratorContext}` : '',
        gridNodes.filter(n => n.type === 'character').map(n => `Character: ${(n.data.name as string) ?? ''} (${(n.data.voice as string) ?? ''})`).join('\n'),
        gridNodes.filter(n => n.type === 'scene').slice(0, 2).map(n => `Scene: ${(n.data.location as string) ?? ''} ${(n.data.year as string) ?? ''}`).join('\n'),
      ].filter(Boolean).join('\n')

      const systemPrompt = `You are a visual theme designer for an immersive educational encounter.
Given a lesson description, return ONLY a valid JSON object matching this exact shape (no markdown, no extra text):
{
  "name": "Short evocative theme name",
  "bg": "#hex or CSS gradient (page background)",
  "surface": "#hex (card/panel surface color)",
  "text": "#hex (primary narrative text — must contrast with surface)",
  "textMuted": "#hex (secondary/muted text)",
  "accent": "#hex (primary accent — buttons, highlights)",
  "accentSoft": "#hex (soft tint of accent for chip backgrounds)",
  "border": "#hex (divider/border color)",
  "sceneBg": "CSS linear-gradient (scene header card background, dark/atmospheric)",
  "sceneText": "#hex (scene header text, must contrast with sceneBg)",
  "fontBody": "Web-safe CSS font-family string, e.g. 'Georgia, serif' or 'system-ui, sans-serif'"
}

Design rules:
- text must have 4.5:1 contrast ratio against surface (WCAG AA)
- sceneText must contrast against sceneBg
- accent should feel appropriate to the era/setting
- fontBody: serif fonts for historical/literary themes, sans-serif for science/modern
- Make it atmospheric and immersive — match the historical period and emotional tone`

      const result = await model.chat([
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: context || `Generic educational encounter theme` },
      ], {})
      const raw = result.contentParts.filter(p => p.type === 'text').map(p => ('text' in p ? p.text : '')).join('').trim()
      const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
      const parsed = JSON.parse(stripped) as EncounterTheme
      // Validate text contrast against surface — AI sometimes generates dark-on-dark.
      // Relative luminance: L = 0.2126R + 0.7152G + 0.0722B (sRGB linearised)
      const hexLum = (hex: string) => {
        const h = hex.replace('#', '')
        if (h.length !== 6) return 0.5
        const c = [0, 2, 4].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
      }
      const contrastRatio = (l1: number, l2: number) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
      const fixed = { ...parsed }
      if (parsed.surface?.startsWith('#') && parsed.text?.startsWith('#')) {
        const surfLum = hexLum(parsed.surface)
        const textLum = hexLum(parsed.text)
        if (contrastRatio(surfLum, textLum) < 4.5) {
          fixed.text = surfLum > 0.179 ? '#111827' : '#f0f0f0'
          fixed.textMuted = surfLum > 0.179 ? '#4b5563' : '#a0aec0'
        }
      }
      setTheme(fixed)
      setIsDirty(true)
      setStatus(`Theme "${fixed.name}" generated`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const body = (err as { responseBody?: string }).responseBody
      const detail = body ? (() => { try { return (JSON.parse(body) as { error?: { message?: string } }).error?.message } catch { return body.slice(0, 200) } })() : null
      setStatus(`Theme error: ${msg}${detail ? ` — ${detail}` : ''}`)
    } finally {
      setGenTheme(false)
    }
  }, [graphName, narratorContext, gridNodes, generating])

  // ── Grid change handler ────────────────────────────────────────────────────

  const handleGridChange = useCallback(
    (nodes: GridNode[], rows: number) => {
      setGridNodes(nodes)
      setRowCount(rows)
      setIsDirty(true)
    },
    []
  )

  // ── New ────────────────────────────────────────────────────────────────────

  const handleNew = useCallback(() => {
    if (isDirty && !window.confirm('You have unsaved changes. Start a new graph anyway?')) return
    setGridNodes([])
    setRowCount(3)
    setSelectedId(null)
    setGraphId(undefined)
    setGraphName('Untitled Graph')
    setCharacterId('')
    setNarratorContext('')
    setTheme(null)
    setIsDirty(false)
    setIsLegacy(false)
    setStatus('New graph created')
  }, [isDirty])

  // ── Save ───────────────────────────────────────────────────────────────────

  const handleSave = useCallback(async (): Promise<string | undefined> => {
    try {
      const newId = graphId ?? crypto.randomUUID()
      const graph = serializeGridToGraph(
        gridNodes, rowCount, COLUMNS.length, newId, characterId, narratorContext || undefined, theme ?? undefined
      )
      const flowJson = JSON.stringify({ gridNodes, rowCount, narratorContext, theme })
      const result = await graphsApi.save({
        id: graphId,
        name: graphName,
        characterId,
        graphJson: JSON.stringify(graph),
        flowJson,
      })
      setGraphId(result.id)
      setIsDirty(false)
      setIsLegacy(false)
      setStatus(`Saved "${graphName}"`)
      return result.id
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
      return undefined
    }
  }, [gridNodes, rowCount, graphId, graphName, characterId, narratorContext, theme])

  // ── Open list ──────────────────────────────────────────────────────────────

  const handleOpenList = useCallback(async () => {
    try {
      setSavedGraphs(await graphsApi.list())
      setShowList(true)
    } catch (err) {
      setStatus(`Error loading list: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [])

  // ── Load ───────────────────────────────────────────────────────────────────

  const handleLoad = useCallback(async (id: string) => {
    try {
      const record = await graphsApi.get(id)
      if (!record) return

      let nodes: GridNode[] = []
      let rows = 3
      let legacy = false

      try {
        const flow = JSON.parse(record.flowJson)

        if (flow.gridNodes !== undefined) {
          nodes = flow.gridNodes ?? []
          rows  = flow.rowCount ?? 3
          setNarratorContext(flow.narratorContext ?? '')
          setTheme(flow.theme ?? null)
        } else if (flow.nodes !== undefined) {
          // Legacy React Flow format
          const graph = JSON.parse(record.graphJson) as Graph
          const result = deserializeGraphToGrid(graph)
          nodes = result.nodes
          rows  = result.rowCount
          setTheme(null)
          legacy = true
        }
      } catch {
        try {
          const graph = JSON.parse(record.graphJson) as Graph
          const result = deserializeGraphToGrid(graph)
          nodes = result.nodes
          rows  = result.rowCount
          setTheme(null)
          legacy = true
        } catch {
          setStatus('Error: could not parse saved graph')
          return
        }
      }

      setGridNodes(nodes)
      setRowCount(rows)
      setSelectedId(null)
      setGraphId(record.id)
      setGraphName(record.name)
      setCharacterId(record.characterId)
      setIsDirty(false)
      setIsLegacy(legacy)
      setShowList(false)
      setStatus(legacy ? `Loaded "${record.name}" (legacy import)` : `Loaded "${record.name}"`)
    } catch (err) {
      setStatus(`Error loading: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [])

  // ── Delete ─────────────────────────────────────────────────────────────────

  const handleDelete = useCallback(async (id: string) => {
    try {
      await graphsApi.delete(id)
      setSavedGraphs((gs) => gs.filter((g) => g.id !== id))
      if (graphId === id) handleNew()
    } catch (err) {
      setStatus(`Error deleting: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [graphId, handleNew])

  // ── Status auto-clear ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!status) return
    const t = setTimeout(() => setStatus(''), 4000)
    return () => clearTimeout(t)
  }, [status])

  // ── Auto-load most recent on mount ────────────────────────────────────────

  useEffect(() => {
    graphsApi.list().then((graphs) => {
      if (graphs.length > 0) handleLoad(graphs[0].id)
    }).catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Ctrl+S ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        handleSave()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleSave])

  // ── Close file menu on outside click ──────────────────────────────────────

  useEffect(() => {
    if (!showFileMenu) return
    const handler = (e: MouseEvent) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setShowFileMenu(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showFileMenu])

  // ── Selected node helpers ──────────────────────────────────────────────────

  const selectedNode = selectedId ? gridNodes.find((n) => n.id === selectedId) ?? null : null

  const updateNode = useCallback((updated: GridNode) => {
    setGridNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
    setIsDirty(true)
  }, [])

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#f8fafc',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 12px',
          background: 'white',
          borderBottom: '1px solid #e5e7eb',
          flexShrink: 0,
        }}
      >
        <TopBtn onClick={() => navigate({ to: '/' })} color="#6b7280">← Back</TopBtn>

        <input
          value={graphName}
          onChange={(e) => { setGraphName(e.target.value); setIsDirty(true) }}
          style={{ ...topInputStyle, fontWeight: 600, fontSize: 14, width: 160 }}
          placeholder="Graph name"
        />


        <div style={{ flex: 1 }} />

        {status && (
          <span
            style={{
              fontSize: 12,
              color: status.startsWith('Error')
                ? '#ef4444'
                : status.includes('legacy')
                  ? '#f59e0b'
                  : '#22c55e',
            }}
          >
            {status}
            {isLegacy && ' (legacy import)'}
          </span>
        )}

        <TopBtn onClick={handleSave} color={isDirty ? '#2563eb' : '#3b82f6'}>
          {isDirty ? '● Save' : 'Save'}
        </TopBtn>

        <TopBtn
          onClick={() => { setShowGenerator((v) => !v); setTimeout(() => genInputRef.current?.focus(), 50) }}
          color="#8b5cf6"
        >
          ✨ AI
        </TopBtn>

        <TopBtn
          onClick={() => setShowTheme((v) => !v)}
          color={theme ? '#0d9488' : '#6b7280'}
        >
          🎨 {theme ? theme.name : 'Theme'}
        </TopBtn>

        {/* File menu */}
        <div ref={fileMenuRef} style={{ position: 'relative' }}>
          <TopBtn onClick={() => setShowFileMenu((v) => !v)} color="#6b7280">≡</TopBtn>
          {showFileMenu && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                right: 0,
                background: 'white',
                border: '1px solid #e5e7eb',
                borderRadius: 8,
                boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
                zIndex: 200,
                minWidth: 170,
                overflow: 'hidden',
              }}
            >
              <FileMenuItem onClick={() => { handleNew(); setShowFileMenu(false) }}>New graph</FileMenuItem>
              <FileMenuItem onClick={() => { handleOpenList(); setShowFileMenu(false) }}>Open graph…</FileMenuItem>
            </div>
          )}
        </div>

        {graphId && (
          <TopBtn onClick={async () => {
            let targetId: string = graphId
            if (isDirty) {
              const save = window.confirm('You have unsaved changes. Save before playing?')
              if (save) targetId = (await handleSave()) ?? graphId
            }
            navigate({ to: '/encounter', search: { graphId: targetId } })
          }} color="#22c55e">
            ▶ Play
          </TopBtn>
        )}
      </div>

      {/* Narrator context bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '4px 12px',
          background: '#fafafa',
          borderBottom: '1px solid #e5e7eb',
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: 10, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em', flexShrink: 0 }}>
          World Context
        </span>
        <input
          value={narratorContext}
          onChange={(e) => { setNarratorContext(e.target.value); setIsDirty(true) }}
          style={{ ...topInputStyle, flex: 1, fontSize: 11 }}
          placeholder="Optional narrator / world-setting context override…"
        />
      </div>

      {/* AI generator panel */}
      {showGenerator && (
        <div style={{ display: 'flex', flexDirection: 'column', background: '#faf5ff', borderBottom: '1px solid #e5e7eb', flexShrink: 0, maxHeight: 280 }}>
          {genHistory.length > 0 && (
            <div ref={genHistoryRef} style={{ overflowY: 'auto', padding: '8px 12px', borderBottom: '1px solid #e9d5ff', maxHeight: 160 }}>
              {genHistory.map((h, i) => (
                <div key={i} style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 11, color: '#7c3aed', fontWeight: 600, marginBottom: 2 }}>→ {h.prompt}</div>
                  <div style={{ fontSize: 10, color: '#9ca3af', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {h.result.slice(0, 140)}…
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px' }}>
            <textarea
              ref={genInputRef}
              value={genPrompt}
              onChange={(e) => setGenPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleGenerate() }}
              placeholder={genHistory.length === 0
                ? 'Describe the lesson… e.g. "Van Gogh teaches color theory in Arles, 1888."'
                : 'Keep going… e.g. "Now add a second scene where they analyze Starry Night."'}
              style={{ flex: 1, resize: 'none', border: '1px solid #d8b4fe', borderRadius: 6, padding: '8px 10px', fontSize: 13, fontFamily: 'system-ui, sans-serif', outline: 'none', minHeight: 48, background: 'white', lineHeight: 1.5 }}
              rows={2}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <TopBtn onClick={handleGenerate} color="#8b5cf6" disabled={generating || genTheme || !genPrompt.trim()}>
                {generating ? '…' : '⌘↵ Generate'}
              </TopBtn>
              {genHistory.length > 0 && (
                <TopBtn onClick={() => { setGenHistory([]); setGenPrompt('') }} color="#6b7280">Clear</TopBtn>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Theme panel */}
      {showTheme && (
        <div style={{ background: '#f0fdfa', borderBottom: '1px solid #99f6e4', flexShrink: 0, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#0d9488', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Encounter Theme
            </span>
            <input
              value={theme?.name ?? ''}
              onChange={(e) => setTheme(t => t ? { ...t, name: e.target.value } : { name: e.target.value, bg: '#f9fafb', surface: 'white', text: '#111827', textMuted: '#6b7280', accent: '#6366f1', accentSoft: '#eef2ff', border: '#e5e7eb', sceneBg: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', sceneText: 'white', fontBody: 'system-ui, sans-serif' })}
              style={{ ...topInputStyle, width: 160, fontSize: 11 }}
              placeholder="Theme name…"
            />
            <button
              onClick={handleGenerateTheme}
              disabled={genTheme || generating}
              style={{ background: (genTheme || generating) ? '#d1d5db' : '#0d9488', color: 'white', border: 'none', borderRadius: 5, padding: '4px 10px', fontSize: 11, fontWeight: 600, cursor: (genTheme || generating) ? 'not-allowed' : 'pointer' }}
            >
              {genTheme ? '…' : '✨ Generate from Context'}
            </button>
            {theme && (
              <button
                onClick={() => { setTheme(null); setIsDirty(true) }}
                style={{ background: 'none', border: '1px solid #99f6e4', borderRadius: 5, padding: '4px 10px', fontSize: 11, color: '#0d9488', cursor: 'pointer' }}
              >
                Reset
              </button>
            )}
          </div>
          {theme && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
              {(
                [
                  { key: 'bg',         label: 'Background',   type: 'text' },
                  { key: 'surface',    label: 'Surface',      type: 'color' },
                  { key: 'text',       label: 'Text',         type: 'color' },
                  { key: 'textMuted',  label: 'Muted Text',   type: 'color' },
                  { key: 'accent',     label: 'Accent',       type: 'color' },
                  { key: 'accentSoft', label: 'Accent Soft',  type: 'color' },
                  { key: 'border',     label: 'Border',       type: 'color' },
                  { key: 'sceneBg',    label: 'Scene Bg',     type: 'text' },
                  { key: 'sceneText',  label: 'Scene Text',   type: 'color' },
                ] as Array<{ key: keyof EncounterTheme; label: string; type: 'color' | 'text' }>
              ).map(({ key, label, type }) => (
                <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <label style={{ ...labelStyle, color: '#0d9488' }}>{label}</label>
                  {type === 'color' ? (
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input
                        type="color"
                        value={theme[key] as string}
                        onChange={(e) => { setTheme(t => t ? { ...t, [key]: e.target.value } : t); setIsDirty(true) }}
                        style={{ width: 28, height: 24, border: 'none', padding: 0, cursor: 'pointer', borderRadius: 3 }}
                      />
                      <input
                        value={theme[key] as string}
                        onChange={(e) => { setTheme(t => t ? { ...t, [key]: e.target.value } : t); setIsDirty(true) }}
                        style={{ ...topInputStyle, fontSize: 10, flex: 1, fontFamily: 'monospace' }}
                      />
                    </div>
                  ) : (
                    <input
                      value={theme[key] as string}
                      onChange={(e) => { setTheme(t => t ? { ...t, [key]: e.target.value } : t); setIsDirty(true) }}
                      style={{ ...topInputStyle, fontSize: 10, fontFamily: 'monospace' }}
                      placeholder="CSS value or gradient…"
                    />
                  )}
                </div>
              ))}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <label style={{ ...labelStyle, color: '#0d9488' }}>Font Body</label>
                <input
                  value={theme.fontBody}
                  onChange={(e) => { setTheme(t => t ? { ...t, fontBody: e.target.value } : t); setIsDirty(true) }}
                  style={{ ...topInputStyle, fontSize: 10, fontFamily: 'monospace' }}
                  placeholder="Georgia, serif"
                />
              </div>
            </div>
          )}
          {!theme && (
            <div style={{ fontSize: 12, color: '#0d9488', opacity: 0.7 }}>
              No theme set — click "Generate from Context" to auto-create one, or enter a name above to start editing.
            </div>
          )}
        </div>
      )}

      {/* Main area */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* Grid editor */}
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <StageGridEditor
            nodes={gridNodes}
            rowCount={rowCount}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={handleGridChange}
          />
        </div>

        {/* Properties panel */}
        {selectedNode && (
          <PropertiesPanel
            node={selectedNode}
            rowCount={rowCount}
            onChange={updateNode}
          />
        )}
      </div>

      {/* Graph list modal */}
      {showList && (
        <div style={overlayStyle} onClick={() => setShowList(false)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <strong style={{ fontSize: 15 }}>Saved Graphs</strong>
              <button onClick={() => setShowList(false)} style={closeBtnStyle}>✕</button>
            </div>
            {savedGraphs.length === 0 ? (
              <div style={{ color: '#9ca3af', fontSize: 13 }}>No saved graphs yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {savedGraphs.map((g) => (
                  <div
                    key={g.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      background: '#f9fafb',
                      borderRadius: 6,
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{g.name}</div>
                      <div style={{ fontSize: 11, color: '#6b7280' }}>
                        {new Date(g.updatedAt + ' UTC').toLocaleString()}
                      </div>
                    </div>
                    <TopBtn onClick={() => handleLoad(g.id)} color="#3b82f6">Load</TopBtn>
                    <TopBtn onClick={() => handleDelete(g.id)} color="#ef4444">Delete</TopBtn>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const topInputStyle: React.CSSProperties = {
  border: '1px solid #e5e7eb',
  borderRadius: 5,
  padding: '4px 8px',
  fontSize: 12,
  outline: 'none',
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 500,
}

const modalStyle: React.CSSProperties = {
  background: 'white',
  borderRadius: 12,
  padding: 20,
  minWidth: 480,
  maxWidth: 600,
  maxHeight: '80vh',
  overflowY: 'auto',
  boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
}

const closeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  color: '#6b7280',
  fontSize: 18,
  lineHeight: 1,
  padding: 0,
}

function FileMenuItem({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'block',
        width: '100%',
        textAlign: 'left',
        padding: '8px 14px',
        border: 'none',
        background: 'none',
        fontSize: 13,
        cursor: 'pointer',
        color: '#111827',
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = '#f9fafb' }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'none' }}
    >
      {children}
    </button>
  )
}

function TopBtn({
  onClick,
  color,
  children,
  disabled,
}: {
  onClick: () => void
  color: string
  children: React.ReactNode
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        background: disabled ? '#d1d5db' : color,
        color: 'white',
        border: 'none',
        borderRadius: 5,
        padding: '5px 12px',
        fontSize: 12,
        fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.7 : 1,
        flexShrink: 0,
      }}
    >
      {children}
    </button>
  )
}

// Re-export defaultGridNodeData so existing callers don't break
export { defaultGridNodeData }
