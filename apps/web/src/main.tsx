import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { RouterProvider } from 'react-router'
import '@fontsource-variable/inter/wght.css'
// Readable letters for the accessibility option; downloaded only when switched on.
import '@fontsource/atkinson-hyperlegible/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-700.css'
import { SiteDefaultLocale } from './components/SiteDefaultLocale'
import { startAccordionAnimations } from './components/ui/exit'
import { ToastProvider } from './components/ui/Toast'
import { createI18n, readStoredLocale } from './i18n'
import { startA11y } from './lib/a11y'
import { webEnv } from './lib/env'
import { createAppRouter } from './router'
import { createApiClient } from './services/api-client'
import { createDataSource } from './services/data-source'
import { retryDelay, retryQuestion } from './services/retry'
import { DataSourceContext } from './services/use-data-source'
import './styles.css'

startA11y()
startAccordionAnimations()
const i18n = createI18n(readStoredLocale() ?? webEnv.defaultLocale)
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // A question the server asked to wait for is asked again by itself, without an error.
      retry: retryQuestion,
      retryDelay,
    },
  },
})
const dataSource = createDataSource(createApiClient(webEnv.apiBaseUrl))
const router = createAppRouter()

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root not found')

createRoot(rootElement).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <DataSourceContext value={dataSource}>
          <ToastProvider>
            <SiteDefaultLocale />
            <RouterProvider router={router} />
          </ToastProvider>
        </DataSourceContext>
      </QueryClientProvider>
    </I18nextProvider>
  </StrictMode>,
)
