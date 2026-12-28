import type { BundleWorksheet, ChartType, Locale } from '@dashboard/shared'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../i18n'
import { boardOf, deckInput, DOT, figures, place, sheets, words } from '../test/slides'
import { buildDeck, type DeckPictures } from './save-slides'

/** A real deck from made-up figures, opened again as PowerPoint would open it. */

async function deck(locale: Locale = 'id') {
  const pictured: ChartType[] = []
  const pictures: DeckPictures = {
    chart: (chart) => {
      pictured.push(chart.worksheet.chart_type)
      return Promise.resolve(DOT)
    },
    plate: () => Promise.resolve(DOT),
  }
  const zip = await JSZip.loadAsync(await buildDeck(deckInput(locale), pictures))
  const names = Object.keys(zip.files)
  const read = async (name: string) => (await zip.file(name)?.async('string')) ?? ''
  const numbered = (pattern: RegExp) =>
    names
      .filter((name) => pattern.test(name))
      .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]))
  const slides = await Promise.all(numbered(/^ppt\/slides\/slide\d+\.xml$/).map(read))
  const chartNames = numbered(/^ppt\/charts\/chart\d+\.xml$/)
  const charts = await Promise.all(chartNames.map(read))
  const notes = await Promise.all(numbered(/^ppt\/notesSlides\/notesSlide\d+\.xml$/).map(read))
  return { zip, names, read, slides, chartNames, charts, notes, pictured }
}

const wellFormed = (xml: string) =>
  new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror')
    .length === 0

const textOf = (xml: string) =>
  [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((found) => found[1]).join(' ')

describe('the PowerPoint download', () => {
  it('makes a cover, the key figures, and one slide per chart', async () => {
    const { slides, pictured } = await deck()
    // Cover, cards and five charts of the first page; five charts and cards of the second.
    expect(slides).toHaveLength(13)
    const titles = slides.map((xml) => /name="Judul"[\s\S]*?<a:t>([^<]*)<\/a:t>/.exec(xml)?.[1])
    expect(titles).toEqual([
      'Lowongan Contoh 2026',
      'Angka Utama',
      'Lowongan Menurut Provinsi',
      'Lowongan per Bulan',
      'Bagian Tiap Provinsi',
      'Lowongan per Provinsi',
      'Peta Lowongan',
      'Sebaran Lowongan',
      'Lowongan dan Pelamar',
      'Peringkat Provinsi',
      'Lowongan Sepanjang Tahun',
      'Grafik yang Gagal',
      'Angka Utama',
    ])
    expect(pictured).toEqual(['MAP', 'HEATMAP'])
    for (const xml of slides) expect(wellFormed(xml)).toBe(true)
  })

  it('writes the cover with the filters, the source and the time of download', async () => {
    const { slides } = await deck()
    const cover = textOf(slides[0] ?? '')
    expect(cover).toContain('Filter: Provinsi: Bali, Riau')
    expect(cover).toContain('Sumber: Sumber Contoh')
    expect(cover).toContain('Data per')
    expect(cover).toContain('Diunduh')
    // The banner runs in the colours of the dashboard's banner.
    expect(slides[0]).toContain('<a:gradFill')
    // Every slide but the cover carries its number.
    expect(slides[0]).not.toContain('type="sldNum"')
    expect(slides[1]).toContain('type="sldNum"')
  })

  it('keeps bars, lines, areas and rings as charts PowerPoint can change', async () => {
    const { charts } = await deck()
    expect(charts).toHaveLength(6)
    const [bar = '', line = '', ring = '', combo = '', horizontal = '', area = ''] = charts
    expect(bar).toContain('<c:barChart>')
    expect(line).toContain('<c:lineChart>')
    expect(ring).toContain('<c:doughnutChart>')
    expect(ring).toContain('<c:holeSize val="66"/>')
    expect(combo).toContain('<c:barChart>')
    expect(combo).toContain('<c:lineChart>')
    expect(combo.match(/<c:valAx>/g)).toHaveLength(2)
    expect(horizontal).toContain('<c:barDir val="bar"/>')
    expect(horizontal).toContain('<c:orientation val="maxMin"/>')
    expect(area).toContain('<c:areaChart>')
    for (const xml of charts) {
      expect(wellFormed(xml)).toBe(true)
      expect(xml).toContain('typeface="Segoe UI"')
    }
    for (const xml of [bar, line, combo, horizontal, area]) {
      expect(xml).toContain('<c:dispBlanksAs val="gap"/>')
    }
  })

  it('leaves a missing figure empty in the chart and its workbook', async () => {
    const { charts, chartNames, read, zip } = await deck()
    const figuresOf = (xml: string) =>
      [...xml.matchAll(/<c:numCache>([\s\S]*?)<\/c:numCache>/g)].map((found) => found[1] ?? '')
    const [bar] = figuresOf(charts[0] ?? '')
    expect(bar).toContain('<c:ptCount val="3"/>')
    expect(bar).toContain('<c:pt idx="0"><c:v>10</c:v></c:pt>')
    expect(bar).not.toContain('idx="1"')
    // February is in the line, without a figure.
    expect(charts[1]).toContain('<c:v>Feb 2026</c:v>')
    expect(figuresOf(charts[1] ?? '')[0]).not.toContain('idx="1"')

    const links = await read(`${chartNames[0]?.replace('charts/', 'charts/_rels/')}.rels`)
    const book = /Target="\.\.\/embeddings\/([^"]+)"/.exec(links)?.[1] ?? ''
    const bytes = await zip.file(`ppt/embeddings/${book}`)?.async('uint8array')
    const workbook = await JSZip.loadAsync(bytes ?? new Uint8Array())
    const sheet = (await workbook.file('xl/worksheets/sheet1.xml')?.async('string')) ?? ''
    expect(sheet).toContain('Riau')
    expect(sheet).toContain('r="B2"')
    expect(sheet).not.toContain('r="B3"')
  })

  it('draws maps and heatmaps as pictures, and tables as tables', async () => {
    const { slides, names } = await deck()
    const map = slides[6] ?? ''
    expect(map).toMatch(/<p:pic>[\s\S]*?descr="Peta Lowongan"/)
    expect(map).not.toContain('<c:chart')
    expect(slides[7]).toMatch(/<p:pic>[\s\S]*?descr="Sebaran Lowongan"/)
    expect(names.some((name) => /^ppt\/media\/.+\.png$/.test(name))).toBe(true)
    const table = textOf(slides[5] ?? '')
    expect(slides[5]).toContain('<a:tbl>')
    expect(table).toContain('Daerah 1 ')
    expect(table).not.toContain('Daerah 40')
    expect(table).toMatch(/\d+ baris lain ada di berkas Excel\./)
  })

  it('says why a chart is missing instead of leaving its slide blank', async () => {
    const { slides } = await deck()
    expect(textOf(slides[11] ?? '')).toContain('Grafik ini belum bisa dimuat.')
  })

  it('shows the key figures of a page as cards', async () => {
    const { slides } = await deck()
    const cards = textOf(slides[1] ?? '')
    expect(cards).toContain('Jumlah Orang yang Dicari')
    expect(cards).toContain('24')
    expect(cards).toContain('1.250.000')
    // The newest period, its change in a pill, and what it is compared with.
    expect(cards).toContain('Lowongan Bulan Ini')
    expect(cards).toContain('Nov 2026')
    expect(cards).toContain('▲ +10,0%')
    expect(cards).toContain('dibanding Okt 2026')
    // Several pages: each slide names its page.
    expect(cards).toContain('Ringkasan')
    expect(textOf(slides[12] ?? '')).toContain('Rincian')
  })

  it('puts the subtitle, the note, the filters and the source in the notes', async () => {
    const { notes } = await deck()
    expect(notes).toHaveLength(13)
    const bar = textOf(notes[2] ?? '')
    expect(bar).toContain('Semua jabatan')
    expect(bar).toContain('Filter: Provinsi: Bali, Riau')
    expect(bar).toContain('Sumber: Sumber Contoh')
    expect(textOf(notes[3] ?? '')).toContain('Februari belum dilaporkan.')
    expect(notes[2]).toContain('lang="id-ID"')
    expect(notes[2]).not.toContain('lang="en-US"')
  })

  it('ends the notes with the time each slide takes, and the cover with the whole talk', async () => {
    // The first text of a notes slide is what the presenter reads; the last, its number.
    const said = (xml = '') => /<a:t>([^<]*)<\/a:t>/.exec(xml)?.[1] ?? ''
    const { notes } = await deck()
    const cover = said(notes[0])
    // Half a minute for the cover and a minute for each of the twelve others: 12.5, so 13.
    expect(cover).toContain('Seluruh paparan sekitar 13 menit untuk 13 slide.')
    expect(cover.endsWith('(Sekitar 30 detik)')).toBe(true)
    for (const note of notes.slice(1)) {
      expect(said(note).endsWith('(Sekitar 1 menit)')).toBe(true)
    }
    const english = await deck('en')
    expect(said(english.notes[0])).toContain('The whole talk takes about 13 minutes for 13 slides.')
    expect(said(english.notes[0]).endsWith('(About 30 seconds)')).toBe(true)
    expect(said(english.notes[1]).endsWith('(About 1 minute)')).toBe(true)
  })

  it('names its maker as the other downloads do', async () => {
    const { read } = await deck()
    const core = await read('docProps/core.xml')
    expect(core).toContain('<dc:title>Lowongan Contoh 2026</dc:title>')
    expect(core).toContain('DashBoard oleh Pasker ID')
  })

  it('speaks English when the dashboard does', async () => {
    const { slides, notes } = await deck('en')
    expect(textOf(slides[0] ?? '')).toContain('Sample Vacancies 2026')
    expect(textOf(slides[1] ?? '')).toContain('Key Figures')
    expect(textOf(slides[1] ?? '')).toContain('Summary')
    expect(notes[2]).toContain('lang="en-GB"')
  })

  it('makes one slide without a cover for one chart', async () => {
    const sheet = sheets['20'] as BundleWorksheet
    const item = place('WORKSHEET', 'batang', 0, '20')
    const chart = {
      title: sheet.title,
      subtitle: null,
      worksheet: sheet,
      result: figures.batang ?? null,
    }
    const bytes = await buildDeck(
      {
        board: boardOf(false),
        pages: [
          {
            page: { key: 'ringkasan', title: 'Ringkasan', title_en: null, items: [item] },
            answers: new Map([['batang', chart]]),
          },
        ],
        locale: 'id',
        words,
        t: createI18n('id').t,
        cover: false,
      },
      { chart: () => Promise.resolve(DOT), plate: () => Promise.resolve(DOT) },
    )
    const names = Object.keys((await JSZip.loadAsync(bytes)).files)
    expect(names.filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(1)
    expect(names.filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name))).toHaveLength(1)
  })
})
