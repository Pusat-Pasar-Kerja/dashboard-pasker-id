/**
 * Calculated fields, written like a spreadsheet: `SUM([diterima]) / SUM([lamaran])` or
 * `IF([umur] < 25, 'Muda', 'Dewasa')`. This file turns the text into a checked tree; the
 * server computes it. No text is ever executed as code.
 */
export type ValueType = 'number' | 'text' | 'date' | 'bool'

export type FormulaNode =
  | { t: 'num'; v: number }
  | { t: 'text'; v: string }
  /** A day written out (YYYY-MM-DD): what TODAY() and REFERENCE_DATE() are on the day asked. */
  | { t: 'day'; v: string }
  | { t: 'null' }
  | { t: 'field'; id: string; type: ValueType }
  | { t: 'neg'; a: FormulaNode }
  | { t: 'not'; a: FormulaNode }
  | { t: 'bin'; op: BinaryOp; a: FormulaNode; b: FormulaNode }
  | { t: 'call'; fn: FunctionName; args: FormulaNode[] }

export type BinaryOp = '+' | '-' | '*' | '/' | '=' | '<>' | '<' | '<=' | '>' | '>=' | 'AND' | 'OR'

export const AGGREGATE_FUNCTIONS = [
  'SUM',
  'AVG',
  'MEDIAN',
  'WEIGHTED_MEDIAN',
  'MIN',
  'MAX',
  'COUNT',
  'COUNT_DISTINCT',
] as const
export const SCALAR_FUNCTIONS = [
  'IF',
  'COALESCE',
  'ROUND',
  'ABS',
  'CONCAT',
  'UPPER',
  'LOWER',
  'TRIM',
  'LEFT',
  'LENGTH',
  'CONTAINS',
  'YEAR',
  'MONTH',
  'DAYS_BETWEEN',
  'TODAY',
  'REFERENCE_DATE',
] as const
export type AggregateFunction = (typeof AGGREGATE_FUNCTIONS)[number]
export type ScalarFunction = (typeof SCALAR_FUNCTIONS)[number]
export type FunctionName = AggregateFunction | ScalarFunction

export const isAggregate = (fn: FunctionName): fn is AggregateFunction =>
  (AGGREGATE_FUNCTIONS as readonly string[]).includes(fn)

/**
 * Indonesian names of functions, written as the guide teaches them; the English name means the
 * same. Formulas are stored as typed, so both keep working.
 */
export const FUNCTION_ALIASES: Readonly<Record<string, FunctionName>> = {
  HARI_INI: 'TODAY',
  TANGGAL_ACUAN: 'REFERENCE_DATE',
}

/** Functions whose value depends on the day a question is asked, not only on the data. */
export const DATE_FUNCTIONS = [
  'TODAY',
  'REFERENCE_DATE',
] as const satisfies readonly ScalarFunction[]
export type DateFunction = (typeof DATE_FUNCTIONS)[number]

/** Which of the day functions a formula uses. */
export function datesIn(node: FormulaNode): Set<DateFunction> {
  const out = new Set<DateFunction>()
  const walk = (n: FormulaNode): void => {
    if (n.t === 'neg' || n.t === 'not') walk(n.a)
    if (n.t === 'bin') {
      walk(n.a)
      walk(n.b)
    }
    if (n.t === 'call') {
      if ((DATE_FUNCTIONS as readonly string[]).includes(n.fn)) out.add(n.fn as DateFunction)
      n.args.forEach(walk)
    }
  }
  walk(node)
  return out
}

/**
 * The formula with the day functions written out as days (YYYY-MM-DD), so it can be worked out,
 * kept and compared like any other: the same formula on another day is another formula.
 */
export function withDays(
  node: FormulaNode,
  days: Readonly<Record<DateFunction, string>>,
): FormulaNode {
  switch (node.t) {
    case 'neg':
    case 'not':
      return { ...node, a: withDays(node.a, days) }
    case 'bin':
      return { ...node, a: withDays(node.a, days), b: withDays(node.b, days) }
    case 'call':
      if ((DATE_FUNCTIONS as readonly string[]).includes(node.fn)) {
        return { t: 'day', v: days[node.fn as DateFunction] }
      }
      return { ...node, args: node.args.map((a) => withDays(a, days)) }
    default:
      return node
  }
}

/** Why a formula cannot be used; the screens translate the code. */
export const FORMULA_ERRORS = [
  'EMPTY',
  'TOO_LONG',
  'UNEXPECTED',
  'UNCLOSED',
  'UNKNOWN_FIELD',
  'UNKNOWN_FUNCTION',
  'ARGUMENTS',
  'TYPE',
  'NESTED_AGGREGATE',
  'MIXED',
  'RESULT',
] as const
export type FormulaError = (typeof FORMULA_ERRORS)[number]

export interface FormulaField {
  id: string
  type: ValueType
}

export type FormulaResult =
  | {
      ok: true
      node: FormulaNode
      type: ValueType
      /** True when it adds up rows (a measure), false when it has one value per row. */
      aggregate: boolean
      fields: string[]
    }
  | { ok: false; error: FormulaError; at: number; detail?: string }

class Problem extends Error {
  constructor(
    readonly code: FormulaError,
    readonly at: number,
    readonly detail?: string,
  ) {
    super(code)
  }
}

interface Token {
  k: 'num' | 'text' | 'field' | 'name' | 'op' | 'end'
  v: string
  at: number
}

const OPERATORS = ['<>', '!=', '<=', '>=', '+', '-', '*', '/', '(', ')', ',', ';', '=', '<', '>']

function tokenize(text: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < text.length) {
    const c = text[i] as string
    if (/\s/.test(c)) {
      i += 1
    } else if (/[0-9]/.test(c)) {
      const match = /^\d+(\.\d+)?/.exec(text.slice(i)) as RegExpExecArray
      out.push({ k: 'num', v: match[0], at: i })
      i += match[0].length
    } else if (c === '"' || c === "'") {
      const end = text.indexOf(c, i + 1)
      if (end < 0) throw new Problem('UNCLOSED', i)
      out.push({ k: 'text', v: text.slice(i + 1, end), at: i })
      i = end + 1
    } else if (c === '[') {
      const end = text.indexOf(']', i + 1)
      if (end < 0) throw new Problem('UNCLOSED', i)
      out.push({ k: 'field', v: text.slice(i + 1, end).trim(), at: i })
      i = end + 1
    } else if (/[A-Za-z_]/.test(c)) {
      const match = /^[A-Za-z_]+/.exec(text.slice(i)) as RegExpExecArray
      out.push({ k: 'name', v: match[0].toUpperCase(), at: i })
      i += match[0].length
    } else {
      const op = OPERATORS.find((o) => text.startsWith(o, i))
      if (!op) throw new Problem('UNEXPECTED', i, c)
      out.push({ k: 'op', v: op === '!=' ? '<>' : op === ';' ? ',' : op, at: i })
      i += op.length
    }
  }
  out.push({ k: 'end', v: '', at: text.length })
  return out
}

/** Least and most arguments of each function. */
const ARITY: Record<FunctionName, [number, number]> = {
  SUM: [1, 1],
  AVG: [1, 1],
  MEDIAN: [1, 1],
  WEIGHTED_MEDIAN: [2, 2],
  MIN: [1, 1],
  MAX: [1, 1],
  COUNT: [0, 1],
  COUNT_DISTINCT: [1, 1],
  IF: [3, 3],
  COALESCE: [2, 8],
  ROUND: [1, 2],
  ABS: [1, 1],
  CONCAT: [2, 12],
  UPPER: [1, 1],
  LOWER: [1, 1],
  TRIM: [1, 1],
  LEFT: [2, 2],
  LENGTH: [1, 1],
  CONTAINS: [2, 2],
  YEAR: [1, 1],
  MONTH: [1, 1],
  DAYS_BETWEEN: [2, 2],
  TODAY: [0, 0],
  REFERENCE_DATE: [0, 0],
}

const PRECEDENCE: Record<string, number> = {
  OR: 1,
  AND: 2,
  '=': 4,
  '<>': 4,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
}

const MAX_LENGTH = 2000

/** Read a formula. `resolve` finds a field by the text between the brackets. */
export function parseFormula(
  text: string,
  resolve: (name: string) => FormulaField | null,
): FormulaResult {
  try {
    if (text.trim() === '') throw new Problem('EMPTY', 0)
    if (text.length > MAX_LENGTH) throw new Problem('TOO_LONG', MAX_LENGTH)
    const tokens = tokenize(text)
    const fields = new Set<string>()
    const types = new Map<FormulaNode, ValueType | 'null'>()
    let pos = 0
    let depth = 0
    const peek = () => tokens[pos] as Token
    const next = () => tokens[pos++] as Token
    const isOp = (value: string) => peek().k === 'op' && peek().v === value
    const typeOf = (node: FormulaNode) => types.get(node) ?? 'null'
    const made = (node: FormulaNode, type: ValueType | 'null') => {
      types.set(node, type)
      return node
    }
    const need = (node: FormulaNode, type: ValueType, at: number) => {
      const is = typeOf(node)
      if (is !== type && is !== 'null') throw new Problem('TYPE', at)
    }

    function expression(minimum: number): FormulaNode {
      depth += 1
      if (depth > 60) throw new Problem('TOO_LONG', peek().at)
      let left = unary()
      for (;;) {
        const token = peek()
        const op =
          token.k === 'op' || (token.k === 'name' && (token.v === 'AND' || token.v === 'OR'))
            ? token.v
            : ''
        const level = PRECEDENCE[op]
        if (level === undefined || level < minimum) break
        next()
        const right = expression(level + 1)
        left = binary(op as BinaryOp, left, right, token.at)
      }
      depth -= 1
      return left
    }

    function binary(op: BinaryOp, a: FormulaNode, b: FormulaNode, at: number): FormulaNode {
      const node: FormulaNode = { t: 'bin', op, a, b }
      if (op === 'AND' || op === 'OR') {
        need(a, 'bool', at)
        need(b, 'bool', at)
        return made(node, 'bool')
      }
      if (PRECEDENCE[op] === 4) {
        const [x, y] = [typeOf(a), typeOf(b)]
        if (x !== 'null' && y !== 'null' && x !== y) {
          // A date may be compared with its text: [tanggal] >= '2026-01-01'.
          const dateText = (x === 'date' && y === 'text') || (x === 'text' && y === 'date')
          if (!dateText) throw new Problem('TYPE', at)
        }
        return made(node, 'bool')
      }
      need(a, 'number', at)
      need(b, 'number', at)
      return made(node, 'number')
    }

    function unary(): FormulaNode {
      const token = peek()
      if (isOp('-')) {
        next()
        const a = unary()
        need(a, 'number', token.at)
        return made({ t: 'neg', a }, 'number')
      }
      if (token.k === 'name' && token.v === 'NOT') {
        next()
        const a = expression(3)
        need(a, 'bool', token.at)
        return made({ t: 'not', a }, 'bool')
      }
      return primary()
    }

    function primary(): FormulaNode {
      const token = next()
      if (token.k === 'num') return made({ t: 'num', v: Number(token.v) }, 'number')
      if (token.k === 'text') return made({ t: 'text', v: token.v }, 'text')
      if (token.k === 'field') {
        const field = resolve(token.v)
        if (!field) throw new Problem('UNKNOWN_FIELD', token.at, token.v)
        fields.add(field.id)
        return made({ t: 'field', id: field.id, type: field.type }, field.type)
      }
      if (token.k === 'op' && token.v === '(') {
        const inner = expression(1)
        if (!isOp(')')) throw new Problem('UNCLOSED', token.at)
        next()
        return inner
      }
      if (token.k === 'name') {
        if (token.v === 'NULL') return made({ t: 'null' }, 'null')
        if (!isOp('(')) throw new Problem('UNEXPECTED', token.at, token.v)
        const fn = (FUNCTION_ALIASES[token.v] ?? token.v) as FunctionName
        if (!(fn in ARITY)) throw new Problem('UNKNOWN_FUNCTION', token.at, token.v)
        next()
        const args: FormulaNode[] = []
        if (!isOp(')')) {
          for (;;) {
            args.push(expression(1))
            if (!isOp(',')) break
            next()
          }
        }
        if (!isOp(')')) throw new Problem('UNCLOSED', token.at)
        next()
        return call(fn, args, token.at)
      }
      throw new Problem('UNEXPECTED', token.at, token.v)
    }

    function call(fn: FunctionName, args: FormulaNode[], at: number): FormulaNode {
      const [least, most] = ARITY[fn]
      if (args.length < least || args.length > most) throw new Problem('ARGUMENTS', at, fn)
      const node: FormulaNode = { t: 'call', fn, args }
      const arg = (i: number) => args[i] as FormulaNode
      switch (fn) {
        case 'SUM':
        case 'AVG':
        case 'MEDIAN':
        case 'MIN':
        case 'MAX':
        case 'ABS':
          need(arg(0), 'number', at)
          return made(node, 'number')
        case 'WEIGHTED_MEDIAN':
          need(arg(0), 'number', at)
          need(arg(1), 'number', at)
          return made(node, 'number')
        case 'ROUND':
          need(arg(0), 'number', at)
          if (args[1] && args[1].t !== 'num') throw new Problem('TYPE', at)
          return made(node, 'number')
        case 'COUNT':
        case 'COUNT_DISTINCT':
          return made(node, 'number')
        case 'IF': {
          need(arg(0), 'bool', at)
          const [yes, no] = [typeOf(arg(1)), typeOf(arg(2))]
          if (yes !== 'null' && no !== 'null' && yes !== no) throw new Problem('TYPE', at)
          return made(node, yes === 'null' ? no : yes)
        }
        case 'COALESCE': {
          const known = args.map(typeOf).filter((t) => t !== 'null')
          if (new Set(known).size > 1) throw new Problem('TYPE', at)
          return made(node, known[0] ?? 'null')
        }
        case 'CONCAT':
          return made(node, 'text')
        case 'UPPER':
        case 'LOWER':
        case 'TRIM':
          need(arg(0), 'text', at)
          return made(node, 'text')
        case 'LEFT':
          need(arg(0), 'text', at)
          need(arg(1), 'number', at)
          return made(node, 'text')
        case 'LENGTH':
          need(arg(0), 'text', at)
          return made(node, 'number')
        case 'CONTAINS':
          need(arg(0), 'text', at)
          if (arg(1).t !== 'text') throw new Problem('TYPE', at)
          return made(node, 'bool')
        case 'YEAR':
        case 'MONTH':
          need(arg(0), 'date', at)
          return made(node, 'number')
        case 'DAYS_BETWEEN':
          need(arg(0), 'date', at)
          need(arg(1), 'date', at)
          return made(node, 'number')
        case 'TODAY':
        case 'REFERENCE_DATE':
          return made(node, 'date')
      }
    }

    const node = expression(1)
    if (peek().k !== 'end') throw new Problem('UNEXPECTED', peek().at, peek().v)
    const type = typeOf(node)
    if (type === 'null') throw new Problem('RESULT', 0)

    // Either everything is added up, or nothing is.
    const usage = { aggregate: false, bare: false }
    const walk = (n: FormulaNode, inside: boolean): void => {
      if (n.t === 'field' && !inside) usage.bare = true
      if (n.t === 'neg' || n.t === 'not') walk(n.a, inside)
      if (n.t === 'bin') {
        walk(n.a, inside)
        walk(n.b, inside)
      }
      if (n.t === 'call') {
        const adds = isAggregate(n.fn)
        if (adds && inside) throw new Problem('NESTED_AGGREGATE', 0, n.fn)
        if (adds) usage.aggregate = true
        for (const a of n.args) walk(a, inside || adds)
      }
    }
    walk(node, false)
    if (usage.aggregate && usage.bare) throw new Problem('MIXED', 0)
    if (usage.aggregate && type !== 'number') throw new Problem('RESULT', 0)
    return { ok: true, node, type, aggregate: usage.aggregate, fields: [...fields] }
  } catch (error) {
    if (error instanceof Problem) {
      return { ok: false, error: error.code, at: error.at, detail: error.detail }
    }
    throw error
  }
}
