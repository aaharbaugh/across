import { useState, useRef, useEffect } from 'react'
import { ProjectileSimulation } from '@/components/simulations/ProjectileSimulation'
import type { SimConfig, SimulationOutput } from '@/components/simulations/ProjectileSimulation'

interface SimulationPanelProps {
  simType: string
  simConfig: Record<string, unknown>
  onSubmit: (outputVars: Record<string, unknown>) => void
}

interface DragState {
  startX: number
  startY: number
  origX: number
  origY: number
}

export function SimulationPanel({ simType, simConfig, onSubmit }: SimulationPanelProps) {
  const [pos, setPos] = useState({ x: Math.max(20, window.innerWidth - 540), y: 80 })
  const [minimized, setMinimized] = useState(false)
  const dragRef = useRef<DragState | null>(null)

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current
      if (!d) return
      setPos({ x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) })
    }
    const onUp = () => { dragRef.current = null }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
  }, [])

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault()
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y }
  }

  const handleSubmit = (output: SimulationOutput) => {
    onSubmit({
      landingX:   output.landingX,
      flightTime: output.flightTime,
      maxHeight:  output.maxHeight,
      success:    output.success,
      simAngle:   output.angle,
      simVelocity: output.velocity,
    })
  }

  const panelBtnStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white',
    borderRadius: 4, width: 22, height: 22, cursor: 'pointer',
    fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 0,
  }

  return (
    <div style={{
      position: 'fixed',
      left: pos.x, top: pos.y,
      zIndex: 1000,
      borderRadius: 12,
      overflow: 'hidden',
      boxShadow: '0 8px 40px rgba(0,0,0,0.28)',
      border: '1px solid rgba(255,255,255,0.1)',
      background: 'white',
      userSelect: 'none',
      minWidth: 480,
    }}>
      {/* Drag handle / title bar */}
      <div
        onMouseDown={startDrag}
        style={{
          background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
          padding: '8px 12px',
          display: 'flex', alignItems: 'center', gap: 8,
          cursor: 'grab',
        }}
      >
        <span style={{ fontSize: 14 }}>⚗️</span>
        <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: 'white', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          {simType === 'projectile' ? 'Projectile Simulation' : 'Simulation'}
        </span>
        <button style={panelBtnStyle} onClick={() => setMinimized(m => !m)} title={minimized ? 'Expand' : 'Minimize'}>
          {minimized ? '▲' : '▼'}
        </button>
      </div>

      {/* Simulation content */}
      {!minimized && (
        <div style={{ padding: 12 }}>
          {simType === 'projectile' ? (
            <ProjectileSimulation
              config={simConfig as unknown as SimConfig}
              onSubmit={handleSubmit}
            />
          ) : (
            <div style={{ padding: 24, color: '#6b7280', fontSize: 13, textAlign: 'center' }}>
              Unknown simulation type: {simType}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
