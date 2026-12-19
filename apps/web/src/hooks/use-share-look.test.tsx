import { act, screen } from '@testing-library/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { SiteDefaultLocale } from '../components/SiteDefaultLocale'
import { storeLocale } from '../i18n'
import { useI18n } from '../i18n/use-locale'
import { renderPages } from '../test/render'
import { useShareLook } from './use-share-look'

const look = { locale: 'en', mode: 'AUTO' } as const

function Word() {
  const { t } = useTranslation()
  return <h1>{t('actions.close')}</h1>
}

/** The page a share or an iframe shows, with its own language. */
function Shared() {
  useShareLook(look)
  const i18n = useI18n()
  return (
    <>
      <SiteDefaultLocale />
      <Word />
      <button type="button" onClick={() => void i18n.changeLanguage('id')}>
        ganti
      </button>
      <Link to="/lain">keluar</Link>
    </>
  )
}

const routes = [
  { path: '/', element: <Shared /> },
  {
    path: '/lain',
    element: (
      <>
        <SiteDefaultLocale />
        <Word />
      </>
    ),
  },
]
const word = () => screen.getByRole('heading').textContent
/** Every question to the site is answered and every language change is drawn. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

describe('the language a page was shared in', () => {
  beforeEach(() => localStorage.clear())

  it('wins over the default of the site, and goes when the page is left', async () => {
    renderPages(routes)
    await settled()
    expect(word()).toBe('Close')
    act(() => screen.getByRole('link').click())
    await settled()
    expect(word()).toBe('Tutup')
  })

  it('gives way to the visitor', async () => {
    renderPages(routes)
    await settled()
    act(() => screen.getByRole('button').click())
    await settled()
    expect(word()).toBe('Tutup')
  })

  it('leaves the choice of this device alone afterwards', async () => {
    storeLocale('id')
    renderPages(routes)
    await settled()
    expect(word()).toBe('Close')
    act(() => screen.getByRole('link').click())
    await settled()
    expect(word()).toBe('Tutup')
  })
})
