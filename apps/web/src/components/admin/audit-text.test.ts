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
    expect(
      details({ entity_type: 'share_link', changes: [change('fit_code', 'FIT', 'SCROLL')] }),
    ).toEqual(['Isi Lebih Tinggi dari Bingkai: Bisa Di-scroll > Muat Semua'])
  })

  it('says that the password of a connection changed, never what it is', () => {
    expect(
      details({
        entity_type: 'connection',
        changes: [change('user', 'pembaca2', 'pembaca'), change('credential', 'REPLACED')],
      }),
    ).toEqual([
      `${t('admin.audit.field.dbUser')}: pembaca > pembaca2`,
      `${t('admin.audit.field.password')}: ${t('admin.audit.credential.REPLACED')}`,
    ])
    expect(details({ entity_type: 'connection', changes: [change('credential', 'SET')] })).toEqual([
      `${t('admin.audit.field.password')}: ${t('admin.audit.credential.SET')}`,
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

  it('follows a file of detail rows from the request to the download', () => {
    const say = (...args: Parameters<typeof logEntry>) =>
      `${actorOf(t, logEntry(...args))} ${sentenceOf(t, logEntry(...args))}`
    const rows = { entity_type: 'dataset', entity_label: 'Pencaker Contoh' }
    expect(say({ ...rows, action_code: 'REQUEST_ROWS' })).toBe(
      'Sari Contoh mengajukan unduhan baris rinci dari data “Pencaker Contoh”.',
    )
    expect(say({ ...rows, action_code: 'REVEAL_IDENTITY' })).toBe(
      'Sari Contoh membuka NIK dan nama di baris rinci data “Pencaker Contoh”.',
    )
    // The file is made by the website itself; an old entry with a person was a download.
    expect(say({ ...rows, action_code: 'EXPORT', actor: null })).toBe(
      `${t('admin.system')} menyiapkan berkas baris rinci dari data “Pencaker Contoh”.`,
    )
    expect(say({ ...rows, action_code: 'EXPORT' })).toBe(
      'Sari Contoh mengunduh baris rinci dari data “Pencaker Contoh”.',
    )
    expect(say({ ...rows, action_code: 'DOWNLOAD_ROWS' })).toBe(
      'Sari Contoh mengunduh berkas baris rinci dari data “Pencaker Contoh”.',
    )
    expect(
      details({
        ...rows,
        action_code: 'APPROVE_ROWS',
        changes: [
          change('request', '71'),
          change('name', 'Pencaker Contoh'),
          change('requester', 'Pembaca Contoh'),
          change('rows', 320),
          change('real_identity', true),
          change('level', 'FULL'),
        ],
      }),
    ).toEqual([
      `${t('admin.audit.field.requester')}: Pembaca Contoh`,
      `${t('admin.audit.field.rows')}: 320`,
      `${t('admin.audit.field.realIdentity')}: Ya`,
      `${t('admin.audit.field.level')}: Tingkat 2`,
    ])
    expect(
      details({
        ...rows,
        action_code: 'EXPORT',
        actor: null,
        changes: [change('bytes', 204_800), change('ignored', ['Status'])],
      }),
    ).toEqual([
      `${t('admin.audit.field.size')}: 200 KB`,
      `${t('admin.audit.field.ignored')}: Status`,
    ])
  })

  it('tells how a sign-in was checked, and who reset a verification on the server', () => {
    const say = (...args: Parameters<typeof logEntry>) =>
      `${actorOf(t, logEntry(...args))} ${sentenceOf(t, logEntry(...args))}`
    const own = { entity_type: 'user', entity_id: '7', entity_label: 'Sari Contoh' }
    const login = (step: string) => ({
      ...own,
      action_code: 'LOGIN',
      changes: [change('second_step', step)],
    })
    expect(say(login('APP_CODE'))).toBe(
      'Sari Contoh masuk dengan kata sandi dan kode dari aplikasi.',
    )
    expect(say(login('BACKUP_CODE'))).toBe('Sari Contoh masuk dengan kata sandi dan kode cadangan.')
    expect(details(login('BACKUP_CODE'))).toEqual([])
    expect(
      details({
        ...own,
        action_code: 'TWO_FACTOR_OFF',
        changes: [change('second_step', 'BACKUP_CODE')],
      }),
    ).toEqual([`${t('admin.audit.field.secondStep')}: ${t('admin.audit.secondStep.BACKUP_CODE')}`])
    const reset = { ...own, action_code: 'TWO_FACTOR_RESET', actor: null }
    expect(say({ ...reset, request_id: 'cli:create-super-admin' })).toMatch(
      /^Tim Server mengatur ulang/,
    )
    expect(actorOf(t, logEntry(reset))).toBe(t('admin.deletedAccount'))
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
