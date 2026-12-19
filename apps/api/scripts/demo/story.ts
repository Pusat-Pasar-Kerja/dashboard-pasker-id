import {
  formatNumber,
  formatPeriod,
  type Locale,
  type QueryResult,
  type StorySaveInput,
} from '@dashboard/shared'

/** The answer of one chart, so the words below always say what the picture shows. */
export type ReadChart = (chart: string) => Promise<QueryResult>

const LANGUAGES: readonly Locale[] = ['id', 'en']

/** Members of a chart stay as they are in the data, so the English text names both. */
const CATEGORIES_EN: Record<string, string> = {
  'Energi Terbarukan': 'Renewable energy',
  'Pengelolaan Limbah': 'Waste management',
  'Pertanian Berkelanjutan': 'Sustainable farming',
  'Kehutanan dan Konservasi': 'Forestry and conservation',
  'Transportasi Rendah Emisi': 'Low-emission transport',
  'Bangunan Hijau': 'Green building',
  'Industri Ramah Lingkungan': 'Cleaner industry',
}

const sum = (rows: QueryResult['rows']) => rows.reduce((all, row) => all + (row.m[0] ?? 0), 0)
const largest = (rows: QueryResult['rows']) =>
  [...rows].sort((a, b) => (b.m[0] ?? 0) - (a.m[0] ?? 0))

/** The same sentence in both languages, with the figures written the way each one does. */
function both(write: (language: Locale) => string): [id: string, en: string] {
  const [id, en] = LANGUAGES.map(write) as [string, string]
  return [id, en]
}

export async function story(
  read: ReadChart,
  chartId: (key: string) => string,
  dashboardId: (key: string) => string,
): Promise<StorySaveInput> {
  const unemployment = (await read('tpt-tren')).rows.filter((row) => row.d[1] === 'Laki-Laki')
  const last = unemployment[unemployment.length - 1]!
  // February and August always differ a little: only the same month is a fair comparison.
  const first = unemployment.find((row) => row.d[0]?.slice(-2) === last.d[0]?.slice(-2))!
  const percent = (value: number | null, language: Locale) =>
    formatNumber(value ?? 0, { style: 'PERCENT', decimals: 2 }, language)
  const period = (key: string | null, language: Locale) =>
    formatPeriod(key ?? '', 'MONTH', language)

  const pattern = (await read('lowongan-pola')).rows
  const years = [...new Set(pattern.map((row) => row.d[1]))]
  const topTwo = (rows: QueryResult['rows']) =>
    largest(rows)
      .slice(0, 2)
      .map((row) => row.d[0] ?? '')
  const perYear = years.map((year) => topTwo(pattern.filter((row) => row.d[1] === year)))
  const [best, second] = perYear[perYear.length - 1] as [string, string]
  const steady = perYear.every((pair) => pair.includes(best) && pair.includes(second))
  const month = (key: string, language: Locale) => formatPeriod(key, 'MONTH_OF_YEAR', language)

  const ages = (await read('pencaker-umur')).rows
  const young = ages.filter((row) => ['20–24', '25–29'].includes(row.d[0] ?? ''))
  const youngShare = sum(young) / sum(ages)

  const categories = largest((await read('hijau-kategori')).rows)
  const top = categories[0]!
  const next = categories[1]!
  const share = (row: QueryResult['rows'][number]) => (row.m[0] ?? 0) / sum(categories)
  const english = (row: QueryResult['rows'][number]) =>
    `${CATEGORIES_EN[row.d[0] ?? ''] ?? 'Other'} (${row.d[0]})`
  const inSentence = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)
  const whole = (value: number, language: Locale) =>
    formatNumber(value, { style: 'PERCENT', decimals: 0 }, language)

  const [s1, s1en] = both((l) =>
    l === 'id'
      ? `TPT laki-laki turun dari **${percent(first.m[0] ?? 0, l)}** pada ${period(first.d[0] ?? '', l)} menjadi **${percent(last.m[0] ?? 0, l)}** pada ${period(last.d[0] ?? '', l)}. Garis perempuan bergerak searah.`
      : `The unemployment rate of men fell from **${percent(first.m[0] ?? 0, l)}** in ${period(first.d[0] ?? '', l)} to **${percent(last.m[0] ?? 0, l)}** in ${period(last.d[0] ?? '', l)}. The line for women moves the same way.`,
  )
  const [s2, s2en] = both((l) =>
    l === 'id'
      ? `Lowongan paling banyak tayang pada **${month(best, l)}**, disusul ${month(second, l)}. ${steady ? 'Pola ini berulang setiap tahun, jadi lamaran' : 'Lamaran'} sebaiknya disiapkan sebelum bulan itu tiba.`
      : `Most vacancies are posted in **${month(best, l)}**, followed by ${month(second, l)}. ${steady ? 'The pattern returns every year, so it' : 'It'} pays to prepare applications before that month.`,
  )
  const [s4, s4en] = both((l) =>
    l === 'id'
      ? `**${whole(youngShare, l)}** pencari kerja berumur 20 sampai 29 tahun. Pelatihan dan pameran kerja paling besar manfaatnya bila dirancang untuk mereka.`
      : `**${whole(youngShare, l)}** of job seekers are 20 to 29 years old. Training and job fairs do most good when they are planned for them.`,
  )
  const [s5, s5en] = both((l) =>
    l === 'id'
      ? `**${top.d[0]}** membutuhkan ${whole(share(top), l)} dari seluruh tenaga kerja hijau, disusul ${next.d[0]} dengan ${whole(share(next), l)}.`
      : `**${english(top)}** asks for ${whole(share(top), l)} of all green workers, followed by ${inSentence(english(next))} with ${whole(share(next), l)}.`,
  )

  return {
    title: 'Membaca Pasar Kerja dalam Lima Langkah',
    title_en: 'Reading the Labour Market in Five Steps',
    description:
      'Dari pengangguran, lowongan, pencari kerja, sampai pekerjaan hijau. Seluruh angka di sini adalah data contoh, bukan angka resmi.',
    description_en:
      'From unemployment to vacancies, job seekers and green jobs. All figures here are sample data, not official figures.',
    theme: { palette: 'PASKER', header: 'PLAIN', background: 'SOFT', show_source: true },
    slides: [
      {
        key: 'pengangguran',
        title: 'Apakah Pengangguran Menurun?',
        title_en: 'Is Unemployment Falling?',
        narrative: s1,
        narrative_en: s1en,
        worksheet_id: chartId('tpt-tren'),
      },
      {
        key: 'musim',
        title: 'Kapan Lowongan Paling Banyak?',
        title_en: 'When Are There Most Vacancies?',
        narrative: s2,
        narrative_en: s2en,
        worksheet_id: chartId('lowongan-pola'),
      },
      {
        key: 'kebutuhan',
        title: 'Seperti Apa Kebutuhan Tahun 2026?',
        title_en: 'What Was Needed in 2026?',
        narrative:
          'Dashboard ini sudah disaring ke tahun 2026. Saringannya tetap bisa diubah: coba pilih satu provinsi, atau klik salah satu batang.',
        narrative_en:
          'This dashboard already shows 2026 only. The filters still work: choose a province, or click one of the bars.',
        dashboard_id: dashboardId('kebutuhan'),
        state: { page: 'ringkasan', filters: { tahun: { values: ['2026'] } }, clicks: {} },
      },
      {
        key: 'umur',
        title: 'Siapa yang Mencari Kerja?',
        title_en: 'Who Is Looking for Work?',
        narrative: s4,
        narrative_en: s4en,
        worksheet_id: chartId('pencaker-umur'),
      },
      {
        key: 'hijau',
        title: 'Di Mana Peluang Pekerjaan Hijau?',
        title_en: 'Where Are the Green Jobs?',
        narrative: s5,
        narrative_en: s5en,
        worksheet_id: chartId('hijau-kategori'),
      },
    ],
  }
}
