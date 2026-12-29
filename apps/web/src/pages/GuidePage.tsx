import { CHART_TYPES } from '@dashboard/shared'
import {
  ArrowUp,
  ChevronDown,
  CircleCheck,
  CodeXml,
  Eye,
  PencilRuler,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Rich } from '../components/Rich'
import { PASTEL_CHIP, type Pastel } from '../components/ui/pastel'
import {
  DatabaseMap,
  KitTools,
  TableauMap,
  TeamProvider,
  TemplateList,
  WorkspacePicker,
} from '../guide/TeamPart'
import { teamOf } from '../guide/team'
import { pictureOf } from '../guide/pictures'
import { PictureButton, PictureViewer, type StepPictureItem } from '../guide/StepPicture'
import { useCurrentUser } from '../hooks/queries'
import { useHashScroll } from '../hooks/use-hash-scroll'
import { usePageTitle } from '../hooks/use-page-title'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { siteBase } from '../lib/download'
import { embedCode } from '../lib/embed-code'

/** Readers in the order of how many there are; each topic with its place in the address. */
const PARTS = [
  {
    key: 'read',
    id: 'membaca',
    icon: Eye,
    tone: 'sky',
    topics: [
      ['membuka', 'open'],
      ['menyaring', 'filter'],
      ['tombol', 'buttons'],
      ['angka', 'numbers'],
      ['aksesibilitas', 'access'],
    ],
  },
  {
    key: 'edit',
    id: 'menyunting',
    icon: PencilRuler,
    tone: 'mint',
    topics: [
      ['masuk', 'signIn'],
      ['verifikasi', 'twoFactor'],
      ['data', 'data'],
      ['baris-rinci', 'rows'],
      ['grafik', 'chart'],
      ['dashboard', 'board'],
      ['cerita', 'story'],
      ['mengajukan', 'publish'],
    ],
  },
  {
    key: 'admin',
    id: 'mengelola',
    icon: ShieldCheck,
    tone: 'lavender',
    topics: [
      ['menyetujui', 'approve'],
      ['mematikan', 'switch'],
      ['data-pribadi', 'privacy'],
      ['akun', 'accounts'],
      ['koneksi', 'connection'],
      ['kesehatan', 'health'],
    ],
  },
  {
    key: 'embed',
    id: 'memasang',
    icon: CodeXml,
    tone: 'peach',
    topics: [
      ['iframe', 'iframe'],
      ['tinggi', 'size'],
      ['kendala', 'trouble'],
    ],
  },
] as const

/**
 * For the data team, after signing in: whoever may edit in a workspace. The list of databases
 * and their accounts is for administrators only.
 */
const TEAM = {
  key: 'team',
  id: 'tim-data',
  icon: Sparkles,
  tone: 'butter',
  topics: [
    ['paket-ai', 'kit'],
    ['templat-awal', 'templates'],
    ['perbarui-dari-berkas', 'update'],
    ['impor-ditolak', 'refused'],
    ['dari-tableau', 'tableau'],
    ['daftar-periksa', 'checklist'],
    ['database-dan-akun', 'databases'],
  ],
} as const
const ADMIN_ONLY: ReadonlySet<TeamTopic> = new Set(['databases'])

type TeamTopic = (typeof TEAM)['topics'][number][1]
type TopicKey = (typeof PARTS)[number]['topics'][number][1] | TeamTopic

interface GuidePart {
  key: (typeof PARTS)[number]['key'] | (typeof TEAM)['key']
  id: string
  icon: LucideIcon
  tone: Pastel
  topics: readonly (readonly [string, TopicKey])[]
}

function ChartTypes() {
  const { t } = useTranslation()
  return (
    <div>
      <h4 className="text-sm font-semibold">{t('guide.chartTypes')}</h4>
      <dl className="mt-2 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {CHART_TYPES.map((type) => (
          <div key={type}>
            <dt className="font-medium">{t(`chart.types.${type}`)}</dt>
            <dd className="text-ink-muted">{t(`chart.typeHint.${type}`)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Sample() {
  const { t } = useTranslation()
  return (
    <figure>
      <figcaption className="text-sm font-semibold">{t('guide.sample')}</figcaption>
      <pre className="mt-2 rounded-xl border border-line bg-neutral-soft p-4 text-xs leading-relaxed break-words whitespace-pre-wrap">
        <code>
          {embedCode({
            siteUrl: siteBase(),
            slug: t('guide.sampleSlug'),
            title: t('guide.sampleTitle'),
            sizing: { code: 'AUTO', ratio: null, height: null, min: 320, max: null, fit: 'SCROLL' },
          })}
        </code>
      </pre>
    </figure>
  )
}

const EXTRA: Partial<Record<TopicKey, () => ReactNode>> = {
  chart: ChartTypes,
  iframe: Sample,
  kit: KitTools,
  templates: TemplateList,
  tableau: TableauMap,
  databases: DatabaseMap,
}

/** Lists to work through rather than read: each line with a tick. */
const CHECKLISTS: ReadonlySet<TopicKey> = new Set(['checklist'])

function Topic({ id, name }: { id: string; name: TopicKey }) {
  const { t, i18n } = useTranslation()
  const titleId = `judul-${id}`
  // Not every topic has both. The steps for a database stand on its own page already.
  const list = (key: string): string[] =>
    i18n.exists(key) ? t(key as 'guide.topic.open.steps', { returnObjects: true }) : []
  const steps = list(
    name === 'connection' ? 'admin.connections.steps' : `guide.topic.${name}.steps`,
  )
  const facts = list(`guide.topic.${name}.facts`)
  const Extra = EXTRA[name]
  const title = t(`guide.topic.${name}.title`)
  const intro = t(`guide.topic.${name}.intro`)
  // One picture per step in the screen's language; a topic without steps may have one of its own.
  const [shown, setShown] = useState<number | null>(null)
  const language = i18n.resolvedLanguage ?? i18n.language
  const pictures: (StepPictureItem & { step: number })[] = steps.flatMap((step, index) => {
    const src = pictureOf(language, `${name}-${index + 1}`)
    if (!src) return []
    const n = index + 1
    return [
      {
        step: index,
        src,
        text: step,
        alt: t('guide.picture.stepDescription', { n }),
        counter: t('guide.picture.stepOf', { n, total: steps.length }),
      },
    ]
  })
  const overview = steps.length === 0 ? pictureOf(language, name) : undefined
  if (overview) {
    pictures.push({
      step: -1,
      src: overview,
      text: intro,
      alt: t('guide.picture.topicDescription', { title }),
      counter: '',
    })
  }
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-24 space-y-3 py-6">
      <h3 id={titleId} className="text-lg font-semibold">
        {title}
      </h3>
      <p>
        <Rich text={intro} />
      </p>
      {overview && (
        <PictureButton
          src={overview}
          label={t('guide.picture.enlargeTopic', { title })}
          onOpen={() => setShown(0)}
        />
      )}
      {steps.length > 0 && (
        <ol className="space-y-4">
          {steps.map((step, index) => {
            const at = pictures.findIndex((picture) => picture.step === index)
            const picture = pictures[at]
            return (
              <li key={step} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-2.5">
                  <p>
                    <Rich text={step} />
                  </p>
                  {picture && (
                    <PictureButton
                      src={picture.src}
                      label={t('guide.picture.enlarge', { n: index + 1 })}
                      onOpen={() => setShown(at)}
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {facts.length > 0 && CHECKLISTS.has(name) ? (
        <ul className="space-y-2.5">
          {facts.map((fact) => (
            <li key={fact} className="flex items-start gap-3">
              <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-600" />
              <span className="min-w-0">
                <Rich text={fact} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        facts.length > 0 && (
          <ul className="list-disc space-y-2 pl-5 marker:text-brand-600">
            {facts.map((fact) => (
              <li key={fact}>
                <Rich text={fact} />
              </li>
            ))}
          </ul>
        )
      )}
      {Extra && <Extra />}
      <PictureViewer
        title={title}
        items={pictures}
        index={shown}
        onIndex={setShown}
        onClose={() => setShown(null)}
      />
    </section>
  )
}

function Contents({ parts, onPick }: { parts: readonly GuidePart[]; onPick?: () => void }) {
  const { t } = useTranslation()
  return (
    <ul className="space-y-4">
      {parts.map((part) => (
        <li key={part.key}>
          <a
            href={`#${part.id}`}
            onClick={onPick}
            className="flex min-h-8 pointer-coarse:min-h-11 items-center rounded-lg px-2 py-1.5 text-sm font-semibold text-brand-800 hover:bg-brand-50"
          >
            {t(`guide.part.${part.key}.title`)}
          </a>
          <ul className="mt-0.5 border-l border-line pl-2">
            {part.topics.map(([id, name]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={onPick}
                  className="flex min-h-9 pointer-coarse:min-h-11 items-center rounded-lg px-2 py-1 text-sm text-ink-muted hover:bg-brand-50 hover:text-brand-800"
                >
                  {t(`guide.topic.${name}.title`)}
                </a>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

/** "Panduan": how everything here is used, for every kind of reader, open to anyone. */
export function GuidePage() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const me = useCurrentUser()
  const team = teamOf(me.data)
  const parts: readonly GuidePart[] = team.show
    ? [
        ...PARTS,
        {
          ...TEAM,
          topics: TEAM.topics.filter(([, name]) => team.admin || !ADMIN_ONLY.has(name)),
        },
      ]
    : PARTS
  usePageTitle(t('nav.guide'))
  // The part for the data team is drawn once it is known who is reading.
  useHashScroll(!me.isPending)
  const TeamIcon = TEAM.icon
  return (
    <PublicSiteLayout>
      <TeamProvider workspaces={team.workspaces} admin={team.admin}>
        <header id="atas" className="scroll-mt-24">
          <h1 className="heading-bar text-2xl font-bold sm:text-3xl">{t('nav.guide')}</h1>
          <p className="mt-3 text-ink-muted">{t('guide.subtitle')}</p>
        </header>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PARTS.map((part) => {
            const Icon = part.icon
            return (
              <li key={part.key} className="flex">
                <a
                  href={`#${part.id}`}
                  className="card-pasker flex w-full flex-col gap-2 rounded-2xl border border-line bg-surface p-4 shadow-xs hover:border-brand-300"
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex size-11 items-center justify-center rounded-xl ${PASTEL_CHIP[part.tone]}`}
                  >
                    <Icon className="size-5" />
                  </span>
                  <span className="font-semibold">{t(`guide.part.${part.key}.title`)}</span>
                  <span className="text-sm text-ink-muted">{t(`guide.part.${part.key}.lead`)}</span>
                </a>
              </li>
            )
          })}
        </ul>
        {team.show && (
          <a
            href={`#${TEAM.id}`}
            className="card-pasker mt-3 flex animate-fade-in items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-xs hover:border-brand-300"
          >
            <span
              aria-hidden="true"
              className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${PASTEL_CHIP[TEAM.tone]}`}
            >
              <TeamIcon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{t('guide.part.team.title')}</span>
              <span className="block text-sm text-ink-muted">{t('guide.part.team.lead')}</span>
            </span>
          </a>
        )}

        <div className="mt-8 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
          <div className="lg:hidden">
            <button
              type="button"
              aria-expanded={open}
              aria-controls="daftar-isi"
              onClick={() => setOpen((value) => !value)}
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 font-semibold"
            >
              {t('guide.contents')}
              <ChevronDown
                aria-hidden="true"
                className={`size-5 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`}
              />
            </button>
            <nav
              id="daftar-isi"
              aria-label={t('guide.contents')}
              hidden={!open}
              className="mt-2 animate-fade-in rounded-xl border border-line bg-surface p-3"
            >
              <Contents parts={parts} onPick={() => setOpen(false)} />
            </nav>
          </div>
          <aside className="hidden lg:block">
            <nav
              aria-label={t('guide.contents')}
              className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pr-1"
            >
              <p className="px-2 pb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                {t('guide.contents')}
              </p>
              <Contents parts={parts} />
            </nav>
          </aside>
          <div className="min-w-0 space-y-8">
            {parts.map((part) => (
              <section
                key={part.key}
                id={part.id}
                aria-labelledby={`judul-${part.id}`}
                className={`scroll-mt-24 rounded-2xl border border-line bg-surface px-4 pt-5 shadow-xs sm:px-8 sm:pt-7 ${part.key === 'team' ? 'animate-fade-in' : ''}`}
              >
                <h2 id={`judul-${part.id}`} className="text-xl font-bold text-brand-800">
                  {t(`guide.part.${part.key}.title`)}
                </h2>
                <p className="mt-1 text-ink-muted">{t(`guide.part.${part.key}.lead`)}</p>
                {part.key === 'team' && <WorkspacePicker />}
                <div className="mt-2 divide-y divide-line">
                  {part.topics.map(([id, name]) => (
                    <Topic key={id} id={id} name={name} />
                  ))}
                </div>
              </section>
            ))}
            <p className="text-center">
              <a
                href="#atas"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50"
              >
                <ArrowUp aria-hidden="true" className="size-4" />
                {t('guide.top')}
              </a>
            </p>
          </div>
        </div>
      </TeamProvider>
    </PublicSiteLayout>
  )
}
