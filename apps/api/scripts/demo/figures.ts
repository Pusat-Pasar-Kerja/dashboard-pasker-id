import { Dice, months, split, type Weighted } from './dice.js'
import {
  AGES,
  GREEN_JOBS,
  JOBS,
  OCCUPATIONS,
  REQUIRED_SCHOOLING,
  SCHOOLING,
  SECTORS,
  SEEKER_DETAILS,
  WAGES,
} from './lists.js'
import { districtsOf, PLACES, type Place } from './places.js'

/**
 * Made-up figures with believable proportions. Nothing here comes from a real table: the
 * country of these numbers has about 100 million people of working age.
 */
export interface Figures {
  header: string[]
  rows: (string | number | null)[][]
}

const MONTHS = months('2024-01', '2026-11')

/** Yearly growth times the season of the month, around 1. */
function pace(index: number, growth: number, seasons: readonly number[]): number {
  return (1 + growth) ** (index / 12) * (seasons[index % 12] as number)
}

const VACANCY_SEASONS = [1.16, 1.14, 0.94, 0.98, 1.08, 1.02, 1.0, 1.03, 1.06, 1.04, 0.9, 0.72]
const SEEKER_SEASONS = [1.04, 0.97, 0.88, 0.86, 0.96, 1.14, 1.3, 1.24, 1.1, 0.98, 0.86, 0.72]

/** Scale one column so a month adds up to what its season calls for; chance alone would blur it. */
function fit(rows: Figures['rows'], column: number, total: number, least = -1): void {
  const sum = rows.reduce((all, row) => all + (row[column] as number), 0)
  for (const row of rows) {
    const value = Math.round(((row[column] as number) * total) / sum)
    row[column] = Math.max(least < 0 ? 1 : (row[least] as number), value)
  }
}

const peopleWeights: Weighted<Place> = PLACES.map((p) => [p, p.people] as const)
const jobWeights: Weighted<Place> = PLACES.map((p) => [p, p.jobs] as const)

// ------------------------------------------------------------------ labour force indicators

interface Labour {
  working_age: number
  force: number
  idle: number
}

const FEW_YEARS = [2022, 2023, 2024, 2025, 2026]

/** Two periods a year. The parts of every breakdown add up to the national figure. */
export function indicators(): Figures {
  const dice = new Dice('indikator')
  const rows: Figures['rows'] = []
  const provinces = PLACES.map((p) => ({
    place: p,
    share: dice.between(0.96, 1.04),
    active: dice.between(-0.035, 0.05),
  }))
  const people = PLACES.reduce((sum, p) => sum + p.people, 0)

  const periods = FEW_YEARS.flatMap((year) => [`${year}-02-01`, `${year}-08-01`])
  periods.forEach((period, t) => {
    const august = period.slice(5, 7) === '08'
    const wiggle = august ? 0.0012 : -0.0012
    const participation = 0.684 + t * 0.0023 + wiggle
    const unemployment = 0.0592 - t * 0.0011 + wiggle
    const add = (kind: string, name: string, province: string | null, v: Labour) =>
      rows.push([period, kind, name, province, v.working_age, v.force, v.force - v.idle, v.idle])

    const all: Labour = { working_age: 0, force: 0, idle: 0 }
    for (const { place, share, active } of provinces) {
      const age = round((100e6 * (1 + 0.0062 * t) * place.people * share) / people)
      const force = round(age * (participation + active + dice.between(-0.004, 0.004)))
      const idle = round(force * unemployment * place.idle * dice.between(0.96, 1.04))
      add('Provinsi', place.province, place.province, { working_age: age, force, idle })
      all.working_age += age
      all.force += force
      all.idle += idle
    }
    add('Nasional', 'Indonesia', null, all)

    const breakdown = (
      kind: string,
      names: readonly string[],
      age: readonly number[],
      force: readonly number[],
      idle: readonly number[],
    ) => {
      const drift = (list: readonly number[]) => list.map((v) => v * dice.between(0.99, 1.01))
      const a = split(all.working_age, drift(age), 1000)
      const f = split(all.force, drift(force), 1000)
      const u = split(all.idle, drift(idle), 1000)
      names.forEach((name, i) =>
        add(kind, name, null, {
          working_age: a[i] as number,
          force: f[i] as number,
          idle: u[i] as number,
        }),
      )
    }
    breakdown('Jenis Kelamin', ['Laki-Laki', 'Perempuan'], [50.2, 49.8], [60.3, 39.7], [61.5, 38.5])
    breakdown(
      'Kelompok Umur',
      AGES,
      [10.4, 10.6, 10.6, 10.2, 9.9, 9.5, 8.8, 7.8, 6.7, 15.5],
      [4.2, 10.5, 11.6, 11.4, 11.3, 11, 10.3, 9.1, 7.5, 13.1],
      [18, 31, 16.5, 8.6, 6.1, 5.2, 4.4, 3.8, 2.6, 3.8],
    )
    breakdown(
      'Pendidikan',
      SCHOOLING,
      [40.5, 20.5, 19.5, 9.8, 1.9, 7.8],
      [35.6, 17.4, 20.1, 12.7, 2.4, 11.8],
      [17.2, 14.2, 28.8, 22.6, 2.4, 14.8],
    )
    for (const [kind, list] of [
      ['Lapangan Pekerjaan', SECTORS],
      ['Jenis Pekerjaan', OCCUPATIONS],
    ] as const) {
      const working = all.force - all.idle
      const parts = split(
        working,
        list.map(([, weight]) => weight * dice.between(0.985, 1.015)),
        1000,
      )
      list.forEach(([name], i) =>
        rows.push([period, kind, name, null, null, null, parts[i] as number, null]),
      )
    }
  })
  return {
    header: [
      'periode',
      'pengelompokan',
      'kategori',
      'provinsi',
      'penduduk_usia_kerja',
      'angkatan_kerja',
      'bekerja',
      'penganggur',
    ],
    rows,
  }
}

const round = (value: number) => Math.round(value / 1000) * 1000

// ------------------------------------------------------------------ vacancies

const SOURCES: Weighted<string> = [
  ['Karirhub', 56],
  ['Job Fair', 18],
  ['Dinas Ketenagakerjaan', 16],
  ['Bursa Kerja Khusus', 10],
]

const WAGE_LIMITS = [2, 3, 5, 8, 12]

function wageGroup(million: number): string {
  const at = WAGE_LIMITS.findIndex((limit) => million < limit)
  return WAGES[at < 0 ? WAGE_LIMITS.length : at] as string
}

/** Better schooling, better pay: gives the comparison of both a pattern to find. */
const SCHOOLING_PAY = [0.72, 0.8, 0.94, 1, 1.24, 1.62, 2.4]

export function vacancies(): Figures {
  const dice = new Dice('lowongan')
  const rows: Figures['rows'] = []
  const jobs = JOBS.map((j) => [j, j.weight] as const)
  MONTHS.forEach((month, t) => {
    const size = Math.round(560 * pace(t, 0.09, VACANCY_SEASONS))
    const first = rows.length
    const age = MONTHS.length - 1 - t
    for (let n = 0; n < size; n += 1) {
      const place = dice.weighted(jobWeights)
      const job = dice.weighted(jobs)
      const schooling = dice.weighted(job.schooling)
      const level = REQUIRED_SCHOOLING.indexOf(schooling)
      const pay = job.pay * place.pay * (SCHOOLING_PAY[level] as number) * dice.between(0.78, 1.28)
      const posts = dice.skewed(1, 14)
      // Open ones are recent; older ones were filled or simply ended.
      const status = dice.chance(Math.max(0.04, 0.78 - age * 0.24))
        ? 'Dibuka'
        : dice.chance(0.57)
          ? 'Terpenuhi'
          : 'Berakhir'
      rows.push([
        month,
        dice.weighted(SOURCES),
        place.province,
        dice.weighted(districtsOf(place)),
        status,
        dice.weighted([
          ['Non-Disabilitas', 71],
          ['Terbuka untuk Semua', 24],
          ['Penyandang Disabilitas', 5],
        ]),
        dice.weighted([
          ['Laki-Laki/Perempuan', 63],
          ['Laki-Laki', 22],
          ['Perempuan', 15],
        ]),
        schooling,
        dice.chance(0.21) ? 'Tidak Dicantumkan' : wageGroup(pay),
        dice.pick(job.skills),
        job.name,
        dice.weighted(job.sectors),
        posts * dice.skewed(1, 34),
        posts,
        Math.max(1, Math.round(posts * dice.between(0.35, 0.8))),
      ])
    }
    // No post without at least one person it looks for.
    fit(rows.slice(first), 12, Math.round(30_000 * pace(t, 0.09, VACANCY_SEASONS)), 13)
  })
  return {
    header: [
      'bulan_tayang',
      'sumber',
      'provinsi',
      'kabupaten_kota',
      'status_lowongan',
      'kondisi_fisik',
      'jenis_kelamin',
      'pendidikan',
      'kelompok_gaji',
      'keahlian',
      'bidang_jabatan',
      'lapangan_usaha',
      'jumlah_orang',
      'jumlah_postingan',
      'jumlah_perusahaan',
    ],
    rows,
  }
}

// ------------------------------------------------------------------ job seekers

const SEEKER_STATUS: Weighted<string> = [
  ['Belum Bekerja', 57],
  ['Sedang Bekerja', 19],
  ['Sudah Ditempatkan', 16],
  ['Mengikuti Pelatihan', 8],
]

export function seekers(): Figures {
  const dice = new Dice('pencari kerja')
  const rows: Figures['rows'] = []
  const ages = AGES.map((age, i) => [age, [17, 33, 19, 10, 7, 5, 4, 2.6, 1.6, 0.8][i]] as const)
  const schooling: Weighted<string>[] = [
    // Teenagers come straight from school; later on there are more graduates.
    [
      ['SD ke Bawah', 3],
      ['SMP', 11],
      ['SMA', 41],
      ['SMK', 45],
    ],
    [
      ['SD ke Bawah', 3],
      ['SMP', 8],
      ['SMA', 33],
      ['SMK', 30],
      ['Diploma I/II/III', 8],
      ['Diploma IV/S1 ke Atas', 18],
    ],
    [
      ['SD ke Bawah', 13],
      ['SMP', 16],
      ['SMA', 32],
      ['SMK', 18],
      ['Diploma I/II/III', 6],
      ['Diploma IV/S1 ke Atas', 15],
    ],
  ]
  MONTHS.forEach((month, t) => {
    const size = Math.round(640 * pace(t, 0.06, SEEKER_SEASONS))
    const first = rows.length
    for (let n = 0; n < size; n += 1) {
      const place = dice.weighted(peopleWeights)
      const age = dice.weighted(ages as Weighted<string>)
      const stage = AGES.indexOf(age as (typeof AGES)[number])
      rows.push([
        month,
        place.province,
        dice.weighted(districtsOf(place)),
        dice.weighted(SEEKER_STATUS),
        dice.chance(0.538) ? 'Laki-Laki' : 'Perempuan',
        dice.weighted([
          ['Non-Disabilitas', 965],
          ['Disabilitas Fisik', 15],
          ['Disabilitas Sensorik', 9],
          ['Disabilitas Mental', 6],
          ['Disabilitas Intelektual', 5],
        ]),
        age,
        dice.weighted(schooling[Math.min(stage, 2)] as Weighted<string>),
        dice.skewed(2, 210),
      ])
    }
    fit(rows.slice(first), 8, Math.round(41_000 * pace(t, 0.06, SEEKER_SEASONS)))
  })
  return {
    header: [
      'bulan_daftar',
      'provinsi',
      'kabupaten_kota',
      'status_pencaker',
      'jenis_kelamin',
      'kondisi_fisik',
      'kelompok_umur',
      'pendidikan',
      'jumlah',
    ],
    rows,
  }
}

export function seekerDetails(): Figures {
  const dice = new Dice('rincian pencari kerja')
  const rows: Figures['rows'] = []
  MONTHS.forEach((month, t) => {
    for (const [kind, choices] of Object.entries(SEEKER_DETAILS)) {
      const size = Math.round(150 * pace(t, 0.06, SEEKER_SEASONS))
      for (let n = 0; n < size; n += 1) {
        const place = dice.weighted(peopleWeights)
        rows.push([
          kind,
          dice.weighted(choices),
          month,
          place.province,
          dice.weighted(districtsOf(place)),
          dice.weighted(SEEKER_STATUS),
          dice.skewed(3, 240),
        ])
      }
    }
  })
  return {
    header: [
      'jenis',
      'rincian',
      'bulan_daftar',
      'provinsi',
      'kabupaten_kota',
      'status_pencaker',
      'jumlah',
    ],
    rows,
  }
}

// ------------------------------------------------------------------ green jobs

export interface GreenFigures {
  vacancies: Figures
  skills: Figures
  links: Figures
}

/** Three tables that belong together: vacancies, skills, and which vacancy asks for which. */
export function greenVacancies(): GreenFigures {
  const dice = new Dice('lowongan hijau')
  const skills = [...new Set(GREEN_JOBS.flatMap((j) => j.skills))].sort()
  const skillId = new Map(skills.map((name, i) => [name, `K${String(i + 1).padStart(2, '0')}`]))
  const jobs = GREEN_JOBS.map((j) => [j, j.weight] as const)
  const rows: Figures['rows'] = []
  const links: Figures['rows'] = []
  MONTHS.forEach((month, t) => {
    const size = Math.round(38 * pace(t, 0.34, VACANCY_SEASONS))
    for (let n = 0; n < size; n += 1) {
      const code = `LH-${String(rows.length + 1).padStart(5, '0')}`
      const place = dice.weighted(jobWeights)
      const job = dice.weighted(jobs)
      const quota = dice.skewed(1, 46)
      const recent = t === MONTHS.length - 1 ? 0.4 : 1
      const schooling = dice.weighted(job.schooling)
      const level = REQUIRED_SCHOOLING.indexOf(schooling)
      const pay = job.pay * place.pay * Math.sqrt(SCHOOLING_PAY[level] as number)
      rows.push([
        code,
        job.category,
        `${month.slice(0, 8)}${String(dice.whole(1, 28)).padStart(2, '0')}`,
        `PT Contoh Hijau ${String(dice.skewed(1, 160)).padStart(3, '0')}`,
        place.province,
        job.sector,
        job.group,
        job.name,
        schooling,
        dice.chance(0.14) ? 'Terbuka untuk Semua' : 'Non-Disabilitas',
        dice.weighted([
          ['Laki-Laki/Perempuan', 66],
          ['Laki-Laki', 24],
          ['Perempuan', 10],
        ]),
        quota,
        Math.round(quota * dice.between(1.2, 9.5) * recent),
        Math.round(pay * dice.between(0.85, 1.2) * 10) * 100_000,
      ])
      const asked = job.skills.filter((_, i) => i === 0 || dice.chance(0.72))
      for (const skill of asked) links.push([code, skillId.get(skill) as string])
    }
  })
  return {
    vacancies: {
      header: [
        'kode_lowongan',
        'kategori_hijau',
        'tanggal_tayang',
        'perusahaan',
        'provinsi',
        'lapangan_usaha',
        'golongan_jabatan',
        'jabatan',
        'pendidikan',
        'kondisi_fisik',
        'jenis_kelamin',
        'kuota',
        'jumlah_pelamar',
        'gaji_minimum',
      ],
      rows,
    },
    skills: {
      header: ['id_keahlian', 'keahlian'],
      rows: skills.map((name) => [skillId.get(name) as string, name]),
    },
    links: { header: ['kode_lowongan', 'id_keahlian'], rows: links },
  }
}
