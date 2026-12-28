import { parseFormula, type fieldInputSchema } from '@dashboard/shared'
import type { z } from 'zod'
import { neededBy, visibleVersions } from '../content/in-use.js'
import { execute, type Db } from '../db/tx.js'
import { AppError } from '../lib/errors.js'
import { fieldUses } from './datasets.js'
import { asksForOne, formulaType, type DatasetMeta } from './service.js'

type FieldInput = z.output<typeof fieldInputSchema>

const refuse = (field: string, message: string) =>
  new AppError(422, 'VALIDATION_ERROR', 'The submitted data is invalid.', [{ field, message }])

/**
 * Check every formula against the fields that will exist after saving, and settle the type
 * of each calculated field from its formula.
 */
export function checkFields(
  meta: DatasetMeta,
  fields: FieldInput[],
  isPeople = meta.is_people,
): FieldInput[] {
  const keys = new Set<string>()
  fields.forEach((field, i) => {
    if (isPeople && ['MIN', 'MAX'].includes(field.default_aggregation)) {
      throw refuse(`fields.${i}.default_aggregation`, 'ONE_PERSON')
    }
    if (keys.has(field.field_key)) throw refuse(`fields.${i}.field_key`, 'DUPLICATE_KEY')
    keys.add(field.field_key)
    const old = field.id ? meta.fields.get(field.id) : undefined
    if (field.id && !old) throw refuse(`fields.${i}.id`, 'UNKNOWN_FIELD')
    if (!old && !field.formula) throw refuse(`fields.${i}.formula`, 'FORMULA_REQUIRED')
    if (old && Boolean(old.formula_text) !== Boolean(field.formula)) {
      throw refuse(`fields.${i}.formula`, 'KIND_CHANGED')
    }
    if (old && old.key !== field.field_key) throw refuse(`fields.${i}.field_key`, 'KEY_CHANGED')
  })
  const byKey = new Map(fields.map((f) => [f.field_key, f]))
  type Known = { type: FieldInput['data_type']; aggregate: boolean }
  const done = new Map<string, Known>()
  const resolve = (index: number, trail: string[]): Known => {
    const field = fields[index] as FieldInput
    if (!field.formula) return { type: field.data_type, aggregate: false }
    const known = done.get(field.field_key)
    if (known) return known
    if (trail.includes(field.field_key)) throw refuse(`fields.${index}.formula`, 'CIRCULAR')
    const parsed = parseFormula(field.formula, (key) => {
      const other = byKey.get(key)
      if (!other) return null
      const found = resolve(fields.indexOf(other), [...trail, field.field_key])
      return found.aggregate ? null : { id: key, type: formulaType(found.type) }
    })
    if (!parsed.ok) {
      throw refuse(`fields.${index}.formula`, `${parsed.error}|${parsed.at}|${parsed.detail ?? ''}`)
    }
    if (isPeople && asksForOne(parsed.node)) throw refuse(`fields.${index}.formula`, 'ONE_PERSON')
    const type =
      parsed.type === 'number'
        ? field.data_type === 'INTEGER'
          ? 'INTEGER'
          : 'DECIMAL'
        : parsed.type === 'date'
          ? 'DATE'
          : parsed.type === 'bool'
            ? 'BOOLEAN'
            : 'TEXT'
    const result = { type, aggregate: parsed.aggregate } satisfies Known
    done.set(field.field_key, result)
    return result
  }
  return fields.map((field, i) => {
    const { type, aggregate } = resolve(i, [])
    return {
      ...field,
      data_type: type,
      // A formula of totals is a figure by nature.
      field_role: aggregate ? 'MEASURE' : field.field_role,
      default_aggregation:
        field.field_role === 'MEASURE' && field.default_aggregation === 'NONE' && !aggregate
          ? 'SUM'
          : field.default_aggregation,
    }
  })
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Write only what changed. Answers whether the stored figures must be read again. */
export async function saveFields(
  db: Db,
  meta: DatasetMeta,
  fields: FieldInput[],
): Promise<{ reload: boolean }> {
  const keep = new Set(fields.flatMap((f) => (f.id ? [f.id] : [])))
  const gone = [...meta.fields.values()].filter((f) => !keep.has(f.id))
  if (gone.length > 0) {
    if (gone.some((f) => !f.formula_text)) throw refuse('fields', 'SOURCE_COLUMN_REMOVED')
    const uses = await fieldUses(db, meta.id)
    const versions = await visibleVersions(db, meta.workspace_id)
    const busy = gone.filter(
      (f) => (uses.get(f.id) ?? 0) > 0 || neededBy(versions, 'field', f.id).length > 0,
    )
    if (busy.length > 0) {
      throw new AppError(409, 'CONFLICT', 'The field is still used.', [
        { field: 'fields', message: `IN_USE|${busy.map((f) => f.label).join(', ')}` },
      ])
    }
    for (const field of gone) {
      await execute(db, 'DELETE FROM dataset_fields WHERE id = ? AND dataset_id = ?', [
        field.id,
        meta.id,
      ])
    }
  }
  let reload = false
  const order = [...meta.fields.keys()]
  for (const [i, field] of fields.entries()) {
    const values = [
      field.label,
      field.label_en ?? null,
      field.description ?? null,
      field.description_en ?? null,
      field.description_public ? 1 : 0,
      field.field_role,
      field.data_type,
      field.default_aggregation,
      field.formula ?? null,
      field.format && Object.keys(field.format).length > 0 ? JSON.stringify(field.format) : null,
      field.is_hidden ? 1 : 0,
      i,
    ]
    const old = field.id ? meta.fields.get(field.id) : undefined
    if (!old) {
      await execute(
        db,
        `INSERT INTO dataset_fields
           (label, label_en, description, description_en, description_public, field_role,
            data_type, default_aggregation, formula, format_json, is_hidden, sort_order,
            dataset_id, field_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...values, meta.id, field.field_key],
      )
      continue
    }
    if (!old.formula_text && old.type !== field.data_type) reload = true
    const unchanged =
      old.label === field.label &&
      same(old.label_en, field.label_en) &&
      same(old.description, field.description) &&
      same(old.description_en, field.description_en) &&
      old.description_public === (field.description_public ?? false) &&
      old.role === field.field_role &&
      old.type === field.data_type &&
      old.aggregation === field.default_aggregation &&
      same(old.formula_text, field.formula) &&
      same(old.format, field.format ?? {}) &&
      old.is_hidden === field.is_hidden &&
      order.indexOf(old.id) === i
    if (unchanged) continue
    await execute(
      db,
      `UPDATE dataset_fields
          SET label = ?, label_en = ?, description = ?, description_en = ?,
              description_public = ?, field_role = ?, data_type = ?, default_aggregation = ?, formula = ?, format_json = ?,
              is_hidden = ?, sort_order = ?
        WHERE id = ? AND dataset_id = ?`,
      [...values, old.id, meta.id],
    )
  }
  return { reload }
}
