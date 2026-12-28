import { isAggregate, type FormulaNode } from '@dashboard/shared'
import { TextBuilder } from './build.js'
import { DAY_MS, dayNumber, NO_DAY, type Column } from './table.js'

/** Values a formula works with while it runs: dates are day numbers. */
export type Value = number | string | boolean | null
type RowFunction = (row: number) => Value

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const toDay = (value: Value): Value => {
  if (typeof value !== 'string') return value
  const match = DAY.exec(value)
  return match ? dayNumber(Number(match[1]), Number(match[2]), Number(match[3])) : null
}

/** Whether a part of a formula is a day: a date column, or a choice between dates. */
function isDate(node: FormulaNode): boolean {
  if (node.t === 'field') return node.type === 'date'
  if (node.t === 'day') return true
  if (node.t !== 'call') return false
  if (node.fn === 'IF') return node.args.slice(1).some(isDate)
  return node.fn === 'COALESCE' && node.args.some(isDate)
}

type CallNode = Extract<FormulaNode, { t: 'call' }>
type BinaryNode = Extract<FormulaNode, { t: 'bin' }>

function binary(node: BinaryNode, left: RowFunction, right: RowFunction): RowFunction {
  const { op } = node
  if (op === 'AND') return (i) => Boolean(left(i)) && Boolean(right(i))
  if (op === 'OR') return (i) => Boolean(left(i)) || Boolean(right(i))
  if (op === '+' || op === '-' || op === '*' || op === '/') {
    return (i) => {
      const x = left(i)
      const y = right(i)
      if (x === null || y === null) return null
      const [a, b] = [x as number, y as number]
      if (op === '+') return a + b
      if (op === '-') return a - b
      if (op === '*') return a * b
      // Something divided by nothing is "no data", not zero and not infinity.
      return b === 0 ? null : a / b
    }
  }
  const dates = isDate(node.a) || isDate(node.b)
  return (i) => {
    let x = left(i)
    let y = right(i)
    if (dates) {
      x = toDay(x)
      y = toDay(y)
    }
    if (op === '=') return x === y
    if (op === '<>') return x !== y
    if (x === null || y === null) return false
    if (op === '<') return x < y
    if (op === '<=') return x <= y
    if (op === '>') return x > y
    return x >= y
  }
}

function call(node: CallNode, args: RowFunction[]): RowFunction {
  const arg = (n: number) => args[n] as RowFunction
  const text = (n: number) => (i: number) => arg(n)(i) as string | null
  switch (node.fn) {
    case 'IF':
      return (i) => (arg(0)(i) ? arg(1)(i) : arg(2)(i))
    case 'COALESCE':
      return (i) => {
        for (const a of args) {
          const v = a(i)
          if (v !== null) return v
        }
        return null
      }
    case 'ABS':
      return (i) => {
        const v = arg(0)(i)
        return v === null ? null : Math.abs(v as number)
      }
    case 'ROUND': {
      const digits = node.args[1]?.t === 'num' ? node.args[1].v : 0
      const factor = 10 ** digits
      return (i) => {
        const v = arg(0)(i)
        return v === null ? null : Math.round((v as number) * factor) / factor
      }
    }
    case 'CONCAT':
      return (i) => args.map((a) => a(i) ?? '').join('')
    case 'UPPER':
      return (i) => text(0)(i)?.toUpperCase() ?? null
    case 'LOWER':
      return (i) => text(0)(i)?.toLowerCase() ?? null
    case 'TRIM':
      return (i) => text(0)(i)?.trim() ?? null
    case 'LEFT':
      return (i) => text(0)(i)?.slice(0, Number(arg(1)(i) ?? 0)) ?? null
    case 'LENGTH':
      return (i) => text(0)(i)?.length ?? null
    case 'CONTAINS': {
      const wanted = node.args[1]?.t === 'text' ? node.args[1].v.toLowerCase() : ''
      return (i) => {
        const v = arg(0)(i)
        return v === null ? false : String(v).toLowerCase().includes(wanted)
      }
    }
    case 'YEAR':
    case 'MONTH': {
      const { fn } = node
      return (i) => {
        const v = toDay(arg(0)(i))
        if (v === null) return null
        const date = new Date((v as number) * DAY_MS)
        return fn === 'YEAR' ? date.getUTCFullYear() : date.getUTCMonth() + 1
      }
    }
    case 'DAYS_BETWEEN':
      return (i) => {
        const a = toDay(arg(0)(i))
        const b = toDay(arg(1)(i))
        return a === null || b === null ? null : (b as number) - (a as number)
      }
    default:
      throw new Error(`Not a row function: ${node.fn}`)
  }
}

function scalar(node: FormulaNode, child: (n: FormulaNode) => RowFunction): RowFunction {
  switch (node.t) {
    case 'num':
    case 'text': {
      const { v } = node
      return () => v
    }
    case 'day': {
      // TODAY() and REFERENCE_DATE() arrive written out as the day the question was asked.
      const day = toDay(node.v)
      return () => day
    }
    case 'null':
      return () => null
    case 'neg': {
      const a = child(node.a)
      return (i) => {
        const x = a(i)
        return x === null ? null : -(x as number)
      }
    }
    case 'not': {
      const a = child(node.a)
      return (i) => {
        const x = a(i)
        return x === null ? null : !x
      }
    }
    case 'bin':
      return binary(node, child(node.a), child(node.b))
    case 'call':
      return call(node, node.args.map(child))
    case 'field':
      throw new Error('Field outside its context')
  }
}

function reader(column: Column): RowFunction {
  if (column.kind === 'text') {
    const { codes, dict } = column
    return (i) => {
      const code = codes[i] as number
      return code === 0 ? null : (dict[code - 1] as string)
    }
  }
  if (column.kind === 'number') {
    const { values } = column
    return (i) => {
      const v = values[i] as number
      return Number.isNaN(v) ? null : v
    }
  }
  const { days } = column
  return (i) => {
    const day = days[i] as number
    return day === NO_DAY ? null : day
  }
}

/** A formula without totals, worked out for every row, as a column. */
export function rowColumn(
  node: FormulaNode,
  rows: number,
  columnOf: (fieldId: string) => Column,
): Column {
  const compile = (n: FormulaNode): RowFunction =>
    n.t === 'field' ? reader(columnOf(n.id)) : scalar(n, compile)
  if (node.t === 'field') return columnOf(node.id)
  const value = compile(node)
  let numeric = true
  for (let i = 0; i < rows; i += 1) {
    const v = value(i)
    if (v !== null) {
      numeric = typeof v === 'number'
      break
    }
  }
  if (numeric) {
    const values = new Float64Array(rows)
    for (let i = 0; i < rows; i += 1) {
      const v = value(i)
      values[i] = typeof v === 'number' ? v : NaN
    }
    return { kind: 'number', values }
  }
  const builder = new TextBuilder()
  for (let i = 0; i < rows; i += 1) {
    const v = value(i)
    builder.push(v === null ? null : String(v))
  }
  return builder.finish()
}

/** A formula of totals: every total is worked out per group first, then combined. */
export function groupValues(
  node: FormulaNode,
  groups: number,
  aggregate: (call: CallNode) => Float64Array,
): Float64Array {
  const compile = (n: FormulaNode): RowFunction => {
    if (n.t === 'call' && isAggregate(n.fn)) {
      const values = aggregate(n)
      return (g) => {
        const v = values[g] as number
        return Number.isNaN(v) ? null : v
      }
    }
    return scalar(n, compile)
  }
  const value = compile(node)
  const out = new Float64Array(groups)
  for (let g = 0; g < groups; g += 1) {
    const v = value(g)
    out[g] = typeof v === 'number' && Number.isFinite(v) ? v : NaN
  }
  return out
}
