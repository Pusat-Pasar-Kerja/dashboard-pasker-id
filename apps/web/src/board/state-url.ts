import {
  DATE_GRAINS,
  isOneOf,
  type DashboardState,
  type DateGrain,
  type FilterValue,
} from '@dashboard/shared'

/**
 * The choices of a reader live in the address, so a link shows exactly what its sender saw:
 *   hal=ringkasan            the page
 *   f_provinsi=JAWA BARAT|~  chosen members ("~" = Tanpa Keterangan)
 *   r_tanggal=2026-01-01..   a range, either end may be open
 *   k_grafik=12.MONTH:2026-03  a clicked member: field, unit of time, members
 *   acuan=hari-ini           "Dihitung per: Hari Ini" (left out: the date of the data)
 */
const NONE = '~'
const isGrain = isOneOf(DATE_GRAINS)

const escape = (member: string | null) =>
  member === null
    ? NONE
    : member.replace(
        /[%|~]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
      )
const unescape = (text: string): string | null =>
  text === NONE
    ? null
    : text.replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

const writeMembers = (members: readonly (string | null)[]) => members.map(escape).join('|')
const readMembers = (text: string) => (text === '' ? [] : text.split('|').map(unescape))

export const isEmptyValue = (value: FilterValue | undefined) =>
  !value || (!value.values?.length && !value.from && !value.to)

/** Adds the state to the parameters of an address; other parameters stay as they are. */
export function writeState(state: DashboardState, into: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(into)
  for (const name of [...params.keys()]) {
    if (name === 'hal' || name === 'acuan' || /^[frk]_/.test(name)) params.delete(name)
  }
  if (state.page) params.set('hal', state.page)
  if (state.reference === 'TODAY') params.set('acuan', 'hari-ini')
  for (const [key, value] of Object.entries(state.filters)) {
    if (value.from || value.to) params.set(`r_${key}`, `${value.from ?? ''}..${value.to ?? ''}`)
    // An empty choice is written too: it means "all", against the default of the dashboard.
    else params.set(`f_${key}`, writeMembers(value.values ?? []))
  }
  for (const [key, click] of Object.entries(state.clicks)) {
    const field = click.grain ? `${click.field}.${click.grain}` : click.field
    params.set(`k_${key}`, `${field}:${writeMembers(click.values)}`)
  }
  return params
}

export function readState(params: URLSearchParams): DashboardState {
  const state: DashboardState = { filters: {}, clicks: {} }
  const page = params.get('hal')
  if (page && /^[a-z0-9-]{1,40}$/.test(page)) state.page = page
  if (params.get('acuan') === 'hari-ini') state.reference = 'TODAY'
  for (const [name, text] of params) {
    const key = name.slice(2)
    if (!/^[a-z0-9-]{1,40}$/.test(key)) continue
    if (name.startsWith('f_')) state.filters[key] = { values: readMembers(text).slice(0, 500) }
    if (name.startsWith('r_')) {
      const [from = '', to = ''] = text.split('..')
      state.filters[key] = { from: from || null, to: to || null }
    }
    if (name.startsWith('k_')) {
      const match = /^(\d+)(?:\.([A-Z_]+))?:([\s\S]*)$/.exec(text)
      const values = readMembers(match?.[3] ?? '').slice(0, 50)
      if (!match?.[1] || values.length === 0) continue
      const grain = match[2]
      if (grain && !isGrain(grain)) continue
      state.clicks[key] = {
        field: match[1],
        ...(grain && { grain: grain as DateGrain }),
        values,
      }
    }
  }
  return state
}

/** Two states that show the same figures (the page itself aside). */
export function sameChoices(a: DashboardState, b: DashboardState): boolean {
  const text = (s: DashboardState) =>
    writeState({ ...s, page: undefined }, new URLSearchParams()).toString()
  return text(a) === text(b)
}

/** Whether someone chose anything (an untouched address may take a default view). */
export const hasChoices = (state: DashboardState): boolean =>
  Object.keys(state.filters).length > 0 ||
  Object.keys(state.clicks).length > 0 ||
  state.reference === 'TODAY'
