import type { FieldType, QueryFilter } from '@dashboard/shared'
import { isDate, isNumber } from '../fields'

export type RowOp = 'CONTAINS' | 'IS' | 'YES' | 'NO' | 'BETWEEN' | 'IS_NULL' | 'NOT_NULL'

/** The few questions people ask a column, by its type. */
export const opsFor = (type: FieldType): RowOp[] =>
  type === 'BOOLEAN'
    ? ['YES', 'NO', 'IS_NULL']
    : isNumber(type) || isDate(type)
      ? ['BETWEEN', 'IS_NULL', 'NOT_NULL']
      : ['CONTAINS', 'IS', 'IS_NULL', 'NOT_NULL']

export interface RowFilterDraft {
  op: RowOp
  text: string
  from: string
  to: string
}

/** The filter as the server takes it, or null while something is missing or impossible. */
export function rowFilter(
  field: string,
  type: FieldType,
  { op, text, from, to }: RowFilterDraft,
): QueryFilter | null {
  const wanted = text.trim()
  switch (op) {
    case 'CONTAINS':
      return wanted ? { field, op: 'CONTAINS', values: [wanted] } : null
    case 'IS':
      return wanted ? { field, op: 'IN', values: [wanted] } : null
    case 'YES':
      return { field, op: 'IN', values: ['true'] }
    case 'NO':
      return { field, op: 'IN', values: ['false'] }
    case 'IS_NULL':
      return { field, op: 'IS_NULL' }
    case 'NOT_NULL':
      return { field, op: 'NOT_NULL' }
    case 'BETWEEN': {
      const number = isNumber(type)
      const bound = (value: string) =>
        value.trim() === '' ? undefined : number ? Number(value) : value
      const [low, high] = [bound(from), bound(to)]
      if (low === undefined && high === undefined) return null
      if (Number.isNaN(low) || Number.isNaN(high)) return null
      if (low !== undefined && high !== undefined && low > high) return null
      return {
        field,
        op: 'BETWEEN',
        ...(low !== undefined && { from: low }),
        ...(high !== undefined && { to: high }),
      }
    }
  }
}
