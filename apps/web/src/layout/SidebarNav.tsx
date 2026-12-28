import {
  BookOpen,
  BookOpenText,
  ChartColumn,
  ChevronLeft,
  Database,
  FileDown,
  FolderKanban,
  GalleryVerticalEnd,
  Globe,
  HeartPulse,
  History,
  Inbox,
  KeyRound,
  LayoutDashboard,
  PlugZap,
  Settings2,
  SquareTerminal,
  Trash2,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { useAdminSummary, useCurrentUser, useWorkspace, useWorkspaces } from '../hooks/queries'
import { useLocale, inLocale } from '../i18n/use-locale'
import { spacePath } from '../lib/home'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center gap-3 rounded-xl px-3 py-1.5 text-sm transition-colors ${
    isActive
      ? 'bg-brand-50 font-semibold text-brand-800 shadow-[inset_3px_0_0_var(--color-brand-600)]'
      : 'text-ink hover:bg-brand-50/60'
  }`

function GroupTitle({ children }: { children: string }) {
  return (
    <p className="mt-5 mb-1 flex min-h-8 items-center px-3 text-[0.6875rem] font-semibold tracking-wider text-ink-muted uppercase">
      {children}
    </p>
  )
}

function Count({ value, label, strong }: { value: number; label?: string; strong?: boolean }) {
  return (
    <span
      className={`ml-auto shrink-0 rounded-full px-1.5 text-xs tabular-nums ${
        strong ? 'bg-danger font-bold text-white' : 'bg-neutral-soft text-ink-muted'
      }`}
    >
      {value}
      {label && <span className="sr-only"> {label}</span>}
    </span>
  )
}

function Item({
  to,
  icon: Icon,
  label,
  count,
  waiting,
  end,
  onNavigate,
}: {
  to: string
  icon: LucideIcon
  label: string
  count?: number
  waiting?: string
  end?: boolean
  onNavigate?: () => void
}) {
  return (
    <li>
      <NavLink to={to} end={end} onClick={onNavigate} className={linkClass}>
        <Icon aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
        <span className="min-w-0 break-words">{label}</span>
        {count !== undefined && (count > 0 || !waiting) && (
          <Count value={count} label={waiting} strong={Boolean(waiting)} />
        )}
      </NavLink>
    </li>
  )
}

const BackLink = ({
  to,
  label,
  onNavigate,
}: {
  to: string
  label: string
  onNavigate?: () => void
}) => (
  <Link
    to={to}
    onClick={onNavigate}
    className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1 rounded-lg pr-2 text-xs font-semibold text-brand-700 hover:underline"
  >
    <ChevronLeft aria-hidden="true" className="size-4" />
    {label}
  </Link>
)

/** The left panel: only what belongs to the place someone is in. */
export function SidebarNav({ code, onNavigate }: { code?: string; onNavigate?: () => void }) {
  const { pathname } = useLocation()
  return (
    <nav
      aria-label={useTranslation().t('nav.main')}
      className="flex h-full flex-col overflow-y-auto px-3 pt-3 pb-6"
    >
      {code ? (
        <>
          <SpaceNav code={code} onNavigate={onNavigate} />
          <PhonePublicNav onNavigate={onNavigate} />
        </>
      ) : pathname.startsWith('/admin') ? (
        <>
          <AdminNav onNavigate={onNavigate} />
          <PhonePublicNav onNavigate={onNavigate} />
        </>
      ) : (
        <StartNav onNavigate={onNavigate} />
      )}
    </nav>
  )
}

/**
 * The gallery and the guide on a phone, where the top bar has no room for them; wider screens
 * keep them in the top bar.
 */
function PhonePublicNav({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="sm:hidden">
      <GroupTitle>{t('nav.publicMenu')}</GroupTitle>
      <ul>
        <Item
          to="/"
          end
          icon={GalleryVerticalEnd}
          label={t('nav.gallery')}
          onNavigate={onNavigate}
        />
        <Item to="/panduan" icon={BookOpen} label={t('nav.guide')} onNavigate={onNavigate} />
      </ul>
    </div>
  )
}

function SpaceNav({ code, onNavigate }: { code: string; onNavigate?: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const me = useCurrentUser()
  const isAdmin = Boolean(me.data?.is_admin)
  const spaces = useWorkspaces()
  const space = useWorkspace(code).data
  const list = spaces.data ?? []
  const canEdit = space?.role_code === 'EDITOR'
  const at = (page: string) => spacePath(code, page)
  return (
    <>
      <div className="border-b border-line px-3 pb-3">
        {(list.length > 1 || isAdmin) && (
          <BackLink to="/ruang" label={t('nav.allSpaces')} onNavigate={onNavigate} />
        )}
        <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-muted uppercase">
          {t('nav.space')}
        </p>
        {list.length > 1 ? (
          <select
            aria-label={t('nav.space')}
            value={code}
            onChange={(event) => {
              onNavigate?.()
              void navigate(spacePath(event.target.value))
            }}
            className="mt-1 h-11 w-full min-w-0 rounded-xl border border-line-strong bg-surface px-3 text-sm font-bold text-brand-800"
          >
            {list.map((item) => (
              <option key={item.id} value={item.workspace_code}>
                {inLocale(locale, item.name, item.name_en)}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-0.5 text-base leading-snug font-bold break-words text-brand-800">
            {space ? inLocale(locale, space.name, space.name_en) : code}
          </p>
        )}
      </div>
      <ul className="pt-3">
        <Item
          to={spacePath(code)}
          end
          icon={FolderKanban}
          label={t('nav.overview')}
          onNavigate={onNavigate}
        />
      </ul>
      <GroupTitle>{t('nav.compose')}</GroupTitle>
      <ul>
        <Item
          to={at('worksheet')}
          icon={ChartColumn}
          label={t('nav.worksheets')}
          count={space?.counts.worksheets}
          onNavigate={onNavigate}
        />
        <Item
          to={at('dashboard')}
          icon={LayoutDashboard}
          label={t('nav.dashboards')}
          count={space?.counts.dashboards}
          onNavigate={onNavigate}
        />
        <Item
          to={at('story')}
          icon={BookOpenText}
          label={t('nav.stories')}
          count={space?.counts.stories}
          onNavigate={onNavigate}
        />
      </ul>
      <GroupTitle>{t('nav.source')}</GroupTitle>
      <ul>
        <Item
          to={at('data')}
          icon={Database}
          label={t('nav.data')}
          count={space?.counts.datasets}
          onNavigate={onNavigate}
        />
        {canEdit && (
          <Item to={at('sql')} icon={SquareTerminal} label={t('nav.sql')} onNavigate={onNavigate} />
        )}
      </ul>
      <GroupTitle>{t('nav.manage')}</GroupTitle>
      <ul>
        <Item
          to={at('anggota')}
          icon={Users}
          label={t('nav.members')}
          count={space?.counts.members}
          onNavigate={onNavigate}
        />
        {canEdit && (
          <Item to={at('sampah')} icon={Trash2} label={t('nav.trash')} onNavigate={onNavigate} />
        )}
      </ul>
    </>
  )
}

function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  const summary = useAdminSummary(true).data
  const item = { onNavigate }
  return (
    <>
      <div className="border-b border-line px-3 pb-3">
        <BackLink to="/ruang" label={t('nav.allSpaces')} onNavigate={onNavigate} />
        <p className="text-base leading-snug font-bold text-brand-800">{t('nav.siteAdmin')}</p>
      </div>
      <GroupTitle>{t('nav.publishing')}</GroupTitle>
      <ul>
        <Item
          to="/admin/pengajuan"
          icon={Inbox}
          label={t('nav.requests')}
          count={summary?.pending_requests ?? 0}
          waiting={t('nav.waiting')}
          {...item}
        />
        <Item to="/admin/tayangan" icon={Globe} label={t('nav.shares')} {...item} />
      </ul>
      <GroupTitle>{t('nav.data')}</GroupTitle>
      <ul>
        <Item
          to="/admin/unduhan"
          icon={FileDown}
          label={t('nav.rowRequests')}
          count={summary?.waiting_row_requests ?? 0}
          waiting={t('nav.waiting')}
          {...item}
        />
      </ul>
      <GroupTitle>{t('nav.people')}</GroupTitle>
      <ul>
        <Item to="/admin/users" icon={UsersRound} label={t('nav.users')} {...item} />
        <Item
          to="/admin/recovery"
          icon={KeyRound}
          label={t('nav.recovery')}
          count={summary?.open_recovery ?? 0}
          waiting={t('nav.waiting')}
          {...item}
        />
      </ul>
      <GroupTitle>{t('nav.system')}</GroupTitle>
      <ul>
        <Item to="/admin/ruang" icon={FolderKanban} label={t('nav.spaces')} {...item} />
        <Item to="/admin/koneksi" icon={PlugZap} label={t('nav.connections')} {...item} />
        <Item to="/admin/settings" icon={Settings2} label={t('nav.settings')} {...item} />
        <Item to="/admin/audit" icon={History} label={t('nav.audit')} {...item} />
        <Item to="/admin/kesehatan" icon={HeartPulse} label={t('nav.health')} {...item} />
      </ul>
    </>
  )
}

function StartNav({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const me = useCurrentUser()
  const spaces = useWorkspaces()
  const item = { onNavigate }
  return (
    <>
      <GroupTitle>{t('nav.spaces')}</GroupTitle>
      <ul>
        <Item to="/ruang" end icon={FolderKanban} label={t('nav.allSpaces')} {...item} />
        {(spaces.data ?? []).slice(0, 12).map((space) => (
          <Item
            key={space.id}
            to={spacePath(space.workspace_code)}
            icon={LayoutDashboard}
            label={inLocale(locale, space.name, space.name_en)}
            {...item}
          />
        ))}
      </ul>
      <GroupTitle>{t('nav.publicMenu')}</GroupTitle>
      <ul>
        <Item to="/" end icon={GalleryVerticalEnd} label={t('nav.gallery')} {...item} />
        <Item to="/panduan" icon={BookOpen} label={t('nav.guide')} {...item} />
        {me.data?.is_admin && (
          <Item to="/admin/pengajuan" icon={Settings2} label={t('nav.adminSection')} {...item} />
        )}
      </ul>
    </>
  )
}
