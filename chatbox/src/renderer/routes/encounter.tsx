import { createFileRoute } from '@tanstack/react-router'
import { EncounterPage } from '@/components/across/EncounterPage'

export const Route = createFileRoute('/encounter')({
  validateSearch: (search: Record<string, unknown>) => ({
    graphId: (search.graphId as string) ?? '',
  }),
  component: function Encounter() {
    const { graphId } = Route.useSearch()
    if (!graphId) return <div style={{ padding: 32, color: '#6b7280' }}>No graph ID provided.</div>
    return <EncounterPage graphId={graphId} />
  },
})
