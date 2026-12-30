// Safe expression language for computed fields and rules. No eval: tokens -> closures.
import { t } from './i18n'

export type Value = number | boolean | null
export type Scope = Readonly<Record<string, unknown>>
export interface Formula {
  refs: string[]
  run: (scope: Scope) => Value
}
export class FormulaError extends Error {}

const MAX_LENGTH = 200
const MAX_DEPTH = 30
const TOKEN = /\s*(\d+(?:\.\d+)?|[a-z][a-z0-9_]*|<=|>=|==|!=|&&|\|\||[-+*/(),<>])/y

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  min: Math.min, max: Math.max, round: Math.round, abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
}

// Lowest precedence first.
const LEVELS: string[][] = [['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/']]

// Trims binary float noise (0.1 + 0.2) so thresholds compare as a person expects.
const clean = (n: number): number | null => (Number.isFinite(n) ? Number(n.toPrecision(12)) : null)

function apply(op: string, a: Value, b: Value): Value {
  if (a === null || b === null) return null
  const x = Number(a)
  const y = Number(b)
  switch (op) {
    case '||': return Boolean(a) || Boolean(b)
    case '&&': return Boolean(a) && Boolean(b)
    case '==': return x === y
    case '!=': return x !== y
    case '<': return x < y
    case '<=': return x <= y
    case '>': return x > y
    case '>=': return x >= y
    case '+': return clean(x + y)
    case '-': return clean(x - y)
    case '*': return clean(x * y)
    default: return clean(x / y)
  }
}

function tokenize(source: string): string[] {
  const tokens: string[] = []
  const text = source.trimEnd()
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < text.length) {
    const match = TOKEN.exec(text)
    if (!match) throw new FormulaError(t(`Formülde desteklenmeyen ifade: ${source}`, `Unsupported expression in formula: ${source}`))
    tokens.push(match[1]!)
  }
  return tokens
}

export function compile(source: string): Formula {
  if (source.length > MAX_LENGTH) throw new FormulaError(t('Formül çok uzun', 'The formula is too long'))
  const tokens = tokenize(source)
  const refs: string[] = []
  let position = 0
  let depth = 0

  const peek = () => tokens[position]
  const fail = (): never => {
    throw new FormulaError(t(`Geçersiz formül: ${source}`, `Invalid formula: ${source}`))
  }
  const expect = (token: string) => {
    if (tokens[position++] !== token) fail()
  }

  const binary = (level: number): Formula['run'] => {
    if (level === LEVELS.length) return unary()
    let left = binary(level + 1)
    while (LEVELS[level]!.includes(peek() ?? '')) {
      const op = tokens[position++]!
      const lhs = left
      const rhs = binary(level + 1)
      left = (scope) => apply(op, lhs(scope), rhs(scope))
    }
    return left
  }

  const unary = (): Formula['run'] => {
    if (++depth > MAX_DEPTH) throw new FormulaError(t('Formül çok karmaşık', 'The formula is too complex'))
    const node = primary()
    depth--
    return node
  }

  const primary = (): Formula['run'] => {
    const token = tokens[position++] ?? fail()
    if (token === '-') {
      const inner = unary()
      return (scope) => apply('-', 0, inner(scope))
    }
    if (token === '(') {
      const inner = binary(0)
      expect(')')
      return inner
    }
    if (/^\d/.test(token)) {
      const value = Number(token)
      return () => value
    }
    if (!/^[a-z]/.test(token)) return fail()
    if (peek() === '(') return call(token)
    if (!refs.includes(token)) refs.push(token)
    return (scope) => {
      const value = Object.hasOwn(scope, token) ? scope[token] : null
      return typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) ? value : null
    }
  }

  const call = (name: string): Formula['run'] => {
    if (!Object.hasOwn(FUNCTIONS, name)) return fail()
    const fn = FUNCTIONS[name]!
    expect('(')
    const args = [binary(0)]
    while (peek() === ',') {
      position++
      args.push(binary(0))
    }
    expect(')')
    return (scope) => {
      const values = args.map((arg) => arg(scope))
      return values.includes(null) ? null : clean(fn(...values.map(Number)))
    }
  }

  const run = binary(0)
  if (position !== tokens.length) fail()
  return { refs, run }
}
