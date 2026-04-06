import React, { useState, useRef, useEffect, useCallback } from 'react';

export interface SimConfig {
  gravity: number;
  planetName?: string;
  targetX: number;
  targetTolerance: number;
  maxVelocity: number;
  narrative?: string;
  hint?: string;
  controls: {
    angle:    { min: number; max: number; default: number; label: string };
    velocity: { min: number; max: number; default: number; label: string };
  };
}

export interface SimulationOutput {
  landingX: number;
  flightTime: number;
  maxHeight: number;
  success: boolean;
  angle: number;
  velocity: number;
}

interface ProjectileSimulationProps {
  config: SimConfig;
  onSubmit: (output: SimulationOutput) => void;
}

interface LaunchResult {
  landingX: number;
  flightTime: number;
  maxHeight: number;
  success: boolean;
  angle: number;
  velocity: number;
  pathPoints: Array<{ x: number; y: number }>;
}

const CANVAS_WIDTH = 460;
const CANVAS_HEIGHT = 240;
const LAUNCH_OFFSET_X = 30;
const CANVAS_PADDING = 60;

function computeMaxRange(gravity: number, maxVelocity: number): number {
  // Max range at 45 degrees
  return (maxVelocity * maxVelocity) / gravity;
}

function metersToCanvasX(meters: number, maxRange: number): number {
  return LAUNCH_OFFSET_X + (meters / maxRange) * (CANVAS_WIDTH - CANVAS_PADDING);
}

function metersToCanvasY(meters: number, maxHeight: number): number {
  // Canvas Y is inverted: bottom = CANVAS_HEIGHT, top = 0
  // Reserve 20px at top, 20px at bottom for ground
  const usableHeight = CANVAS_HEIGHT - 40;
  if (maxHeight <= 0) return CANVAS_HEIGHT - 20;
  return CANVAS_HEIGHT - 20 - (meters / maxHeight) * usableHeight;
}

function computeTrajectory(
  angle: number,
  velocity: number,
  gravity: number,
  maxRange: number
): { pathPoints: Array<{ x: number; y: number }>; landingX: number; flightTime: number; maxHeight: number } {
  const angleRad = (angle * Math.PI) / 180;
  const vx = velocity * Math.cos(angleRad);
  const vy = velocity * Math.sin(angleRad);

  const flightTime = (2 * vy) / gravity;
  const landingX = vx * flightTime;
  const maxHeight = (vy * vy) / (2 * gravity);

  // Build path points in meters, then we'll convert to canvas coords
  const steps = 200;
  const meterPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * flightTime;
    const mx = vx * t;
    const my = vy * t - 0.5 * gravity * t * t;
    if (my < 0) break;
    meterPoints.push({ x: mx, y: my });
  }
  // Ensure landing point is included
  meterPoints.push({ x: landingX, y: 0 });

  const pathPoints = meterPoints.map((p) => ({
    x: metersToCanvasX(p.x, maxRange),
    y: metersToCanvasY(p.y, maxHeight > 0 ? maxHeight : 1),
  }));

  return { pathPoints, landingX, flightTime, maxHeight };
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  config: SimConfig,
  maxRange: number,
  launchResult: LaunchResult | null,
  animProgress: number | null // 0..1 if animating, null if not
) {
  const { gravity, targetX, maxVelocity } = config;

  // 1. Clear background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // 2. Ground line
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, CANVAS_HEIGHT - 20);
  ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT - 20);
  ctx.stroke();

  // 3. Launch platform: small filled rect at x=30, on ground, 20×40px
  ctx.fillStyle = '#6366f1';
  ctx.fillRect(LAUNCH_OFFSET_X - 10, CANVAS_HEIGHT - 20 - 10, 20, 10);

  // 4. Target: red flag post at targetX
  const targetCanvasX = metersToCanvasX(targetX, maxRange);
  // Post
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(targetCanvasX, CANVAS_HEIGHT - 20);
  ctx.lineTo(targetCanvasX, CANVAS_HEIGHT - 20 - 30);
  ctx.stroke();
  // Flag triangle
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(targetCanvasX, CANVAS_HEIGHT - 20 - 30);
  ctx.lineTo(targetCanvasX + 14, CANVAS_HEIGHT - 20 - 24);
  ctx.lineTo(targetCanvasX, CANVAS_HEIGHT - 20 - 18);
  ctx.closePath();
  ctx.fill();
  // Target X label
  ctx.fillStyle = '#ef4444';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${targetX}m`, targetCanvasX, CANVAS_HEIGHT - 5);

  if (launchResult) {
    const { pathPoints, landingX, maxHeight, success } = launchResult;
    const dotColor = success ? '#6366f1' : '#f97316';

    // 5. Draw trajectory arc as dots every 3px
    if (pathPoints.length > 1) {
      ctx.fillStyle = dotColor;
      // Calculate total path length
      let totalLen = 0;
      const segments: number[] = [0];
      for (let i = 1; i < pathPoints.length; i++) {
        const dx = pathPoints[i].x - pathPoints[i - 1].x;
        const dy = pathPoints[i].y - pathPoints[i - 1].y;
        totalLen += Math.sqrt(dx * dx + dy * dy);
        segments.push(totalLen);
      }

      // Determine how much of the trajectory to draw
      const drawUpTo = animProgress !== null ? animProgress * totalLen : totalLen;

      let drawn = 0;
      for (let i = 1; i < pathPoints.length; i++) {
        const segLen = segments[i] - segments[i - 1];
        if (drawn >= drawUpTo) break;
        const segDraw = Math.min(segLen, drawUpTo - drawn);
        const fraction = segDraw / segLen;
        const p0 = pathPoints[i - 1];
        const p1 = pathPoints[i];

        // Draw dots along this segment
        const numDots = Math.floor(segLen / 3);
        for (let d = 0; d <= numDots; d++) {
          const t = (d / Math.max(numDots, 1)) * fraction;
          const px = p0.x + (p1.x - p0.x) * t;
          const py = p0.y + (p1.y - p0.y) * t;
          ctx.beginPath();
          ctx.arc(px, py, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        drawn += segDraw;
      }

      // 6. Draw projectile at current animated position
      if (animProgress !== null && animProgress < 1) {
        let targetDist = animProgress * totalLen;
        let currentX = pathPoints[0].x;
        let currentY = pathPoints[0].y;
        for (let i = 1; i < pathPoints.length; i++) {
          const segLen = segments[i] - segments[i - 1];
          if (targetDist <= segLen) {
            const t = targetDist / segLen;
            currentX = pathPoints[i - 1].x + (pathPoints[i].x - pathPoints[i - 1].x) * t;
            currentY = pathPoints[i - 1].y + (pathPoints[i].y - pathPoints[i - 1].y) * t;
            break;
          }
          targetDist -= segLen;
        }
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(currentX, currentY, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Landing marker (if fully landed)
      if (animProgress === null || animProgress >= 1) {
        const landCanvasX = metersToCanvasX(landingX, maxRange);
        const groundY = CANVAS_HEIGHT - 20;
        ctx.strokeStyle = dotColor;
        ctx.lineWidth = 2.5;
        const size = 6;
        ctx.beginPath();
        ctx.moveTo(landCanvasX - size, groundY - size);
        ctx.lineTo(landCanvasX + size, groundY + size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(landCanvasX + size, groundY - size);
        ctx.lineTo(landCanvasX - size, groundY + size);
        ctx.stroke();

        // 8. Axis labels
        // Y-axis: peak height
        if (maxHeight > 0) {
          const peakCanvasX = metersToCanvasX(landingX / 2, maxRange);
          const peakCanvasY = metersToCanvasY(maxHeight, maxHeight);
          ctx.fillStyle = '#64748b';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`${maxHeight.toFixed(1)}m`, Math.min(peakCanvasX + 4, CANVAS_WIDTH - 40), peakCanvasY - 4);
        }

        // 9. Result overlay text
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        const diff = Math.abs(landingX - targetX);
        if (success) {
          ctx.fillStyle = '#16a34a';
          ctx.fillText(`Hit! Landed at ${landingX.toFixed(1)}m`, CANVAS_WIDTH / 2, 28);
        } else {
          ctx.fillStyle = '#f97316';
          ctx.fillText(`Missed — ${diff.toFixed(1)}m away`, CANVAS_WIDTH / 2, 28);
        }
      }
    }
  }
}

export function ProjectileSimulation({ config, onSubmit }: ProjectileSimulationProps) {
  const { controls, gravity, targetX, targetTolerance, maxVelocity, narrative, hint, planetName } = config;

  const [angle, setAngle] = useState(controls.angle.default);
  const [velocity, setVelocity] = useState(controls.velocity.default);
  const [launchResult, setLaunchResult] = useState<LaunchResult | null>(null);
  const [animProgress, setAnimProgress] = useState<number | null>(null);
  const [hasLaunched, setHasLaunched] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const animStartRef = useRef<number | null>(null);

  const maxRange = computeMaxRange(gravity, maxVelocity);

  // Draw whenever angle, velocity, launchResult, or animProgress changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawScene(ctx, config, maxRange, launchResult, animProgress);
  }, [angle, velocity, launchResult, animProgress, config, maxRange]);

  const handleLaunch = useCallback(() => {
    // Cancel any ongoing animation
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const { pathPoints, landingX, flightTime, maxHeight } = computeTrajectory(
      angle,
      velocity,
      gravity,
      maxRange
    );
    const success = Math.abs(landingX - targetX) <= targetTolerance;

    const result: LaunchResult = { landingX, flightTime, maxHeight, success, angle, velocity, pathPoints };
    setLaunchResult(result);
    setHasLaunched(true);

    // Start animation
    const ANIM_DURATION = 1500; // ms
    animStartRef.current = null;

    const animate = (timestamp: number) => {
      if (animStartRef.current === null) {
        animStartRef.current = timestamp;
      }
      const elapsed = timestamp - animStartRef.current;
      const progress = Math.min(elapsed / ANIM_DURATION, 1);
      setAnimProgress(progress);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        rafRef.current = null;
        setAnimProgress(null); // null means fully landed
      }
    };

    setAnimProgress(0);
    rafRef.current = requestAnimationFrame(animate);
  }, [angle, velocity, gravity, maxRange, targetX, targetTolerance]);

  const handleSubmit = useCallback(() => {
    if (!launchResult) return;
    const { landingX, flightTime, maxHeight, success } = launchResult;
    onSubmit({ landingX, flightTime, maxHeight, success, angle: launchResult.angle, velocity: launchResult.velocity });
  }, [launchResult, onSubmit]);

  const isAnimating = animProgress !== null;
  const canSubmit = hasLaunched && !isAnimating;

  return (
    <div
      style={{
        width: '460px',
        background: '#ffffff',
        borderRadius: '10px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
        overflow: 'hidden',
        fontFamily: 'sans-serif',
      }}
    >
      {/* Narrative */}
      {narrative && (
        <div
          style={{
            padding: '14px 16px 8px',
            fontStyle: 'italic',
            color: '#1e293b',
            fontSize: '14px',
            lineHeight: '1.5',
          }}
        >
          {narrative}
        </div>
      )}

      {/* Planet label */}
      {planetName && (
        <div style={{ padding: '0 16px 4px', fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
          Planet: {planetName} (g = {gravity} m/s²)
        </div>
      )}

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        style={{ display: 'block' }}
      />

      {/* Controls */}
      <div style={{ padding: '14px 16px 8px' }}>
        {/* Angle slider */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
            <label style={{ fontSize: '13px', color: '#374151' }}>{controls.angle.label}</label>
            <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#1e293b' }}>{angle}°</span>
          </div>
          <input
            type="range"
            min={controls.angle.min}
            max={controls.angle.max}
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            style={{
              width: '100%',
              accentColor: '#6366f1',
              cursor: 'pointer',
            }}
          />
        </div>

        {/* Velocity slider */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
            <label style={{ fontSize: '13px', color: '#374151' }}>{controls.velocity.label}</label>
            <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#1e293b' }}>{velocity} m/s</span>
          </div>
          <input
            type="range"
            min={controls.velocity.min}
            max={controls.velocity.max}
            value={velocity}
            onChange={(e) => setVelocity(Number(e.target.value))}
            style={{
              width: '100%',
              accentColor: '#6366f1',
              cursor: 'pointer',
            }}
          />
        </div>

        {/* Buttons */}
        <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
          <button
            onClick={handleLaunch}
            disabled={isAnimating}
            style={{
              background: isAnimating ? '#a5b4fc' : '#6366f1',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '10px 24px',
              fontWeight: 'bold',
              fontSize: '14px',
              cursor: isAnimating ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s',
            }}
          >
            Launch
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            style={{
              background: canSubmit ? '#16a34a' : '#9ca3af',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '10px 24px',
              fontWeight: 'bold',
              fontSize: '14px',
              cursor: canSubmit ? 'pointer' : 'not-allowed',
              transition: 'background 0.15s',
            }}
          >
            Submit
          </button>
        </div>
      </div>

      {/* Hint */}
      {hint && (
        <div
          style={{
            padding: '4px 16px 14px',
            fontSize: '12px',
            color: '#94a3b8',
            lineHeight: '1.4',
          }}
        >
          {hint}
        </div>
      )}
    </div>
  );
}

export default ProjectileSimulation;
