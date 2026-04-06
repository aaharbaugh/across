import type { ToolResult } from './types'

// ─── Safe expression evaluator ────────────────────────────────────────────────
// Rewrites common math notation, then evaluates via new Function with only
// the Math object in scope — no access to globals or renderer internals.

function makeEvaluator(expr: string): (x: number) => number {
  const processed = expr
    .replace(/\^/g, '**')
    .replace(/\bsin\b/g,   'M.sin')
    .replace(/\bcos\b/g,   'M.cos')
    .replace(/\btan\b/g,   'M.tan')
    .replace(/\basin\b/g,  'M.asin')
    .replace(/\bacos\b/g,  'M.acos')
    .replace(/\batan\b/g,  'M.atan')
    .replace(/\batan2\b/g, 'M.atan2')
    .replace(/\bsqrt\b/g,  'M.sqrt')
    .replace(/\bcbrt\b/g,  'M.cbrt')
    .replace(/\babs\b/g,   'M.abs')
    .replace(/\bln\b/g,    'M.log')
    .replace(/\blog10\b/g, 'M.log10')
    .replace(/\blog2\b/g,  'M.log2')
    .replace(/\blog\b/g,   'M.log')
    .replace(/\bexp\b/g,   'M.exp')
    .replace(/\bpow\b/g,   'M.pow')
    .replace(/\bfloor\b/g, 'M.floor')
    .replace(/\bceil\b/g,  'M.ceil')
    .replace(/\bround\b/g, 'M.round')
    .replace(/\bsign\b/g,  'M.sign')
    .replace(/\bmax\b/g,   'M.max')
    .replace(/\bmin\b/g,   'M.min')
    .replace(/\bPI\b/g,    'M.PI')
    .replace(/\bpi\b/g,    'M.PI')
    .replace(/\be\b/g,     'M.E')

  // biome-ignore lint/security/noGlobalEval: intentional sandboxed math eval
  const fn = new Function('M', 'x', `"use strict"; return (${processed})`) as (m: typeof Math, x: number) => unknown
  return (x: number) => {
    try {
      const r = fn(Math, x)
      return typeof r === 'number' ? r : Number.NaN
    } catch {
      return Number.NaN
    }
  }
}

// ─── Tools ────────────────────────────────────────────────────────────────────

/**
 * Plot a math function y = f(x) over a given domain.
 * Returns a math_plot block and injects y-values at any requested x points.
 *
 * Args:
 *   expression  — math expression in x, e.g. "sin(x)", "x^2 - 4", "sqrt(abs(x))"
 *   xMin        — left bound (default -10)
 *   xMax        — right bound (default 10)
 *   label       — optional chart title
 *   markX       — optional array of x values to highlight with labeled dots
 *
 * Sets: plotExpression, plotXMin, plotXMax
 *       plotX0/plotY0 … plotXN/plotYN for each markX entry
 */
export async function math_plot(args: Record<string, unknown>): Promise<ToolResult> {
  const expression = typeof args.expression === 'string' ? args.expression.trim() : 'x'
  const xMin = typeof args.xMin === 'number' ? args.xMin : -10
  const xMax = typeof args.xMax === 'number' ? args.xMax : 10
  const label = typeof args.label === 'string' ? args.label : undefined
  const markX: number[] = Array.isArray(args.markX)
    ? (args.markX as unknown[]).map(Number).filter(Number.isFinite)
    : []

  if (xMin >= xMax) {
    return {
      variables: { mathError: 'xMin must be less than xMax' },
      blocks: [{ type: 'info_card', title: 'Plot Error', body: 'xMin must be less than xMax', variant: 'error' }],
    }
  }

  let evaluator: (x: number) => number
  try {
    evaluator = makeEvaluator(expression)
    // Test evaluate — will throw if expression is syntactically invalid
    evaluator(0)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return {
      variables: { mathError: `Invalid expression: ${msg}` },
      blocks: [{ type: 'info_card', title: 'Plot Error', body: `Could not parse: "${expression}"`, variant: 'error' }],
    }
  }

  // Compute marked point variables
  const markedVars: Record<string, unknown> = {}
  for (let i = 0; i < markX.length; i++) {
    const y = evaluator(markX[i])
    markedVars[`plotX${i}`] = markX[i]
    markedVars[`plotY${i}`] = Number.isFinite(y) ? +y.toFixed(6) : null
  }

  return {
    variables: {
      plotExpression: expression,
      plotXMin: xMin,
      plotXMax: xMax,
      ...markedVars,
    },
    blocks: [{
      type: 'math_plot',
      expression,
      xMin,
      xMax,
      label,
      markX: markX.length > 0 ? markX : undefined,
    }],
  }
}

/**
 * Evaluate a math expression at specific x values without plotting.
 * Useful for gate conditions that need y-values at specific points.
 *
 * Args:
 *   expression — math expression in x
 *   values     — array of x values to evaluate at
 *
 * Sets: evalY0 … evalYN for each value
 */
export async function math_evaluate(args: Record<string, unknown>): Promise<ToolResult> {
  const expression = typeof args.expression === 'string' ? args.expression.trim() : 'x'
  const values: number[] = Array.isArray(args.values)
    ? (args.values as unknown[]).map(Number).filter(Number.isFinite)
    : []

  let evaluator: (x: number) => number
  try {
    evaluator = makeEvaluator(expression)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return {
      variables: { mathError: `Invalid expression: ${msg}` },
      blocks: [{ type: 'info_card', title: 'Evaluate Error', body: `Could not parse: "${expression}"`, variant: 'error' }],
    }
  }

  const resultVars: Record<string, unknown> = { evalExpression: expression }
  const lines: string[] = []
  for (let i = 0; i < values.length; i++) {
    const y = evaluator(values[i])
    const yStr = Number.isFinite(y) ? y.toFixed(4) : 'undefined'
    resultVars[`evalY${i}`] = Number.isFinite(y) ? +y.toFixed(6) : null
    lines.push(`f(${values[i]}) = ${yStr}`)
  }

  return {
    variables: resultVars,
    blocks: [{
      type: 'info_card',
      title: `f(x) = ${expression}`,
      body: lines.join('  ·  '),
      variant: 'accent',
    }],
  }
}
