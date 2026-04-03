import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { EncounterPage } from '@/components/across/EncounterPage'
import { AcrossSetupModal, useAcrossSetupNeeded } from '@/components/across/AcrossSetupModal'

export const Route = createFileRoute('/encounter')({
  validateSearch: (search: Record<string, unknown>) => ({
    graphId: (search.graphId as string) ?? '',
  }),
  component: function Encounter() {
    const { graphId } = Route.useSearch()
    const needsSetup = useAcrossSetupNeeded()
    const [dismissed, setDismissed] = useState(false)

    if (!graphId) return <div style={{ padding: 32, color: '#6b7280' }}>No graph ID provided.</div>

    if (needsSetup && !dismissed) {
      return (
        <AcrossSetupModal
          onComplete={() => setDismissed(false)}  // re-check will now pass
          onSkip={() => setDismissed(true)}
        />
      )
    }

    return <EncounterPage graphId={graphId} />
  },
})
