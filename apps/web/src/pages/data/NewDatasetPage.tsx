import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { PageHeader } from '../../components/ui/PageHeader'
import { createData, type Created, type Phase } from '../../data/create'
import { LeaveGuard } from '../../data/guard'
import { ColumnsStep } from '../../data/new/ColumnsStep'
import { CreateResult } from '../../data/new/CreateResult'
import { DetailsStep } from '../../data/new/DetailsStep'
import {
  carryOver,
  keptColumns,
  NO_SOURCE,
  planOf,
  type ColumnEdits,
  type Details,
  type Prepared,
  type SourceDraft,
} from '../../data/new/draft'
import { SourceStep } from '../../data/new/SourceStep'
import { Steps } from '../../data/new/Steps'
import { SpacePage, type Space } from '../../data/SpacePage'
import { isHandover } from '../../data/sql/draft'
import { useDataChanged } from '../../data/use-data-changed'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

export function NewDatasetPage() {
  const { t } = useTranslation()
  return (
    <SpacePage editor>
      {(space) => (
        <>
          <PageHeader
            title={t('data.new.title')}
            subtitle={t('data.new.intro')}
            crumbs={[
              { label: space.name, to: spacePath(space.code) },
              { label: t('nav.data'), to: spacePath(space.code, 'data') },
              { label: t('data.new.title') },
            ]}
          />
          <NewDataset space={space} />
        </>
      )}
    </SpacePage>
  )
}

/** A statement handed over by the SQL Lab starts the first step half done. */
function startFrom(state: unknown): SourceDraft {
  return isHandover(state)
    ? {
        ...NO_SOURCE,
        origin: 'DATABASE',
        mode: 'SQL',
        connection: state.connection_id,
        sql: state.sql,
      }
    : NO_SOURCE
}

function NewDataset({ space: { code, isAdmin } }: { space: Space }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const changed = useDataChanged()
  const location = useLocation()
  const top = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<SourceDraft>(() => startFrom(location.state))
  const [step, setStep] = useState(0)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [edits, setEdits] = useState<ColumnEdits>({})
  const [details, setDetails] = useState<Details | null>(null)
  const [phase, setPhase] = useState<Phase | null>(null)

  const create = useMutation({
    mutationFn: async (input: { prepared: Prepared; details: Details }) => {
      const plan = planOf(input.prepared, edits, input.details)
      return createData(ds, code, plan, setPhase)
    },
    onSettled: () => {
      setPhase(null)
      void changed()
    },
  })
  const made: Created | undefined = create.data

  // Every step starts at its top, also for people who listen to the page.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else top.current?.focus()
  }, [step, made])

  const restart = () => {
    setDraft(NO_SOURCE)
    setPrepared(null)
    setEdits({})
    setDetails(null)
    create.reset()
    setStep(0)
  }

  const typed =
    draft.upload !== null || draft.table !== null || draft.sql.trim() !== '' || details !== null
  const kept = new Set(prepared ? keptColumns(prepared.columns, edits) : [])
  const left = (prepared?.columns ?? []).filter((column) => !kept.has(column))

  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-24 outline-none">
      <LeaveGuard dirty={typed && !made} />
      {made ? (
        <CreateResult
          code={code}
          made={made}
          left={[...new Set([...made.dropped, ...left.map((column) => column.source)])]}
          onAnother={restart}
          onRetry={() => {
            // The server has put the sent file away: it has to come again.
            setDraft((now) => ({ ...now, upload: null }))
            create.reset()
            setStep(0)
          }}
        />
      ) : (
        <>
          <Steps
            labels={[t('data.new.step1'), t('data.new.step2'), t('data.new.step3')]}
            at={step}
            locked={phase !== null}
            onPick={setStep}
          />
          {step === 0 && (
            <SourceStep
              code={code}
              isAdmin={isAdmin}
              draft={draft}
              onChange={setDraft}
              onReady={(next) => {
                const kept = carryOver(prepared, next, edits, details)
                setEdits(kept.edits)
                setDetails(kept.details)
                setPrepared(next)
                setStep(1)
              }}
            />
          )}
          {step === 1 && prepared && (
            <ColumnsStep
              prepared={prepared}
              edits={edits}
              onEdit={(key, change) =>
                setEdits((now) => ({ ...now, [key]: { ...now[key], ...change } }))
              }
              onBack={() => setStep(0)}
              onNext={() => setStep(2)}
            />
          )}
          {step === 2 && prepared && details && (
            <DetailsStep
              prepared={prepared}
              edits={edits}
              details={details}
              isAdmin={isAdmin}
              phase={create.isPending ? (phase ?? 'SEND') : null}
              error={create.isError ? apiErrorText(t, create.error) : null}
              onChange={(change) => setDetails((now) => now && { ...now, ...change })}
              onBack={() => setStep(1)}
              onCreate={() => create.mutate({ prepared, details })}
            />
          )}
        </>
      )}
    </div>
  )
}
