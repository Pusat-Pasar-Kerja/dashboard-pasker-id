import { LOCALES, type AuditChange } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { logEntry } from '../../test/samples'
import { actorOf, AUDIT_ACTIONS, AUDIT_ENTITIES, detailsOf, sentenceOf } from './audit-text'

const { t } = createI18n('id')
const PEOPLE = new Map([['7', 'Sari Contoh']])
const change = (field: string, next: unknown, old: unknown = null): AuditChange => ({
  field,
  old,
  new: next,
})
const details = (...args: Parameters<typeof logEntry>) =>
  detailsOf(t, logEntry(...args), 'id', PEOPLE).map(
    ({ label, before, after }) => `${label}: ${before === null ? '' : `${before} > `}${after}`,
  )

describe('activity log in sentences', () => {
  it.each(LOCALES)('has words for every action on every kind of record (%s)', (locale) => {
    const own = createI18n(locale).t
    for (const action_code of AUDIT_ACTIONS) {
      for (const entity_type of AUDIT_ENTITIES) {
        for (const entity_label of ['Lowongan 2026', null]) {
          const entry = logEntry({ action_code, entity_type, entity_label })
          const sentence = `${actorOf(own, entry)} ${sentenceOf(own, entry)}`
          expect(sentence).not.toMatch(/admin\.|\{\{|[A-Z]{3,}_[A-Z]|undefined/)
          expect(sentence).toMatch(/\.$/)
        }
      }
    }
  })

  it('tells apart what shares one code', () => {
    const say = (...args: Parameters<typeof logEntry>) => sentenceOf(t, logEntry(...args))
    const link = say({ action_code: 'PUBLIC_OFF', changes: [change('is_active', false, true)] })
    const page = say({ action_code: 'PUBLIC_OFF', changes: [change('visibility', 'PRIVATE')] })
    expect(link).not.toBe(page)
    expect(say({ action_code: 'DELETE' })).toContain(t('nav.trash'))
    expect(say({ action_code: 'DELETE', entity_type: 'connection' })).not.toContain(t('nav.trash'))
    expect(
      say({
        action_code: 'CREATE',
        entity_type: 'workspace_member',
        entity_label: 'Budi Contoh',
        changes: [change('role_code', 'VIEWER')],
      }),
    ).toContain(t('codes.role.VIEWER'))
  })

  it('names who did it when there was no account', () => {
    const by = (action_code: string, entity_type = 'dataset') =>
      actorOf(t, logEntry({ actor: null, action_code, entity_type }))
    expect(by('REFRESH')).toBe(t('admin.system'))
    expect(by('PASSWORD_RESET', 'user')).toBe(t('admin.audit.accountOwner'))
    expect(by('CREATE', 'recovery_request')).toBe(t('admin.audit.visitor'))
    expect(by('UPDATE')).toBe(t('admin.deletedAccount'))
  })

  it('lists changes in words, with the value before', () => {
    expect(
      details({
        entity_type: 'dataset',
        changes: [
          change('classification_code', 'TERBUKA', 'TERBATAS'),
          change('min_cell_size', 1000, 10),
          change('is_people', true, false),
        ],
      }),
    ).toEqual([
      `${t('admin.audit.field.classification')}: Terbatas > Terbuka`,
      `${t('admin.audit.field.minCell')}: 10 > 1.000`,
      `${t('admin.audit.field.people')}: Tidak > Ya`,
    ])
  })

  it('shows people by name and dates as dates', () => {
    const [person, until] = details({
      action_code: 'GRANT',
      entity_type: 'dataset',
      changes: [
        change('user_id', '7'),
        change('expires_at', '2026-12-31'),
        change('purpose', 'Bahan rapat'),
      ],
    })
    expect(person).toContain('Sari Contoh')
    expect(until).toContain('31 Des 2026')
  })

  it('keeps technical values and what the sentence already says out of sight', () => {
    expect(
      details({ changes: [change('storage_key', 'abc'), change('title', 'Lowongan 2026')] }),
    ).toEqual([])
    expect(details({ action_code: 'DELETE', changes: [change('title', null, 'Lama')] })).toEqual([])
    expect(
      details({
        entity_type: 'workspace',
        entity_label: 'Pasar Kerja',
        changes: [change('name', null, 'Pasar Kerja'), change('description', 'Baru', 'Lama')],
      }),
    ).toEqual([`${t('admin.audit.field.description')}: Lama > Baru`])
  })
})
