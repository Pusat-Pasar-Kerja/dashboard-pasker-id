import type { Locale } from '@dashboard/shared'
import type { KitTexts } from './kit'
import enStart from '../i18n/locales/en/kit/00-start-here.md?raw'
import enData from '../i18n/locales/en/kit/01-datasets-and-columns.md?raw'
import enFormat from '../i18n/locales/en/kit/02-file-format.md?raw'
import enCharts from '../i18n/locales/en/kit/03-charts-and-formulas.md?raw'
import enLook from '../i18n/locales/en/kit/04-look-rules.md?raw'
import enCheck from '../i18n/locales/en/kit/05-checklist.md?raw'
import idStart from '../i18n/locales/id/kit/00-mulai-di-sini.md?raw'
import idData from '../i18n/locales/id/kit/01-data-dan-kolom.md?raw'
import idFormat from '../i18n/locales/id/kit/02-format-berkas.md?raw'
import idCharts from '../i18n/locales/id/kit/03-grafik-dan-rumus.md?raw'
import idLook from '../i18n/locales/id/kit/04-aturan-tampilan.md?raw'
import idCheck from '../i18n/locales/id/kit/05-daftar-periksa.md?raw'

/** The fixed texts of the kit, read only when someone downloads it. */
export const KIT_TEXTS: Record<Locale, KitTexts> = {
  id: {
    start: { name: '00-mulai-di-sini.md', text: idStart },
    data: { name: '01-data-dan-kolom.md', text: idData },
    format: { name: '02-format-berkas.md', text: idFormat },
    charts: { name: '03-grafik-dan-rumus.md', text: idCharts },
    look: { name: '04-aturan-tampilan.md', text: idLook },
    check: { name: '05-daftar-periksa.md', text: idCheck },
  },
  en: {
    start: { name: '00-start-here.md', text: enStart },
    data: { name: '01-datasets-and-columns.md', text: enData },
    format: { name: '02-file-format.md', text: enFormat },
    charts: { name: '03-charts-and-formulas.md', text: enCharts },
    look: { name: '04-look-rules.md', text: enLook },
    check: { name: '05-checklist.md', text: enCheck },
  },
}
