import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { GraphEditorPage } from '@/components/graph-editor/GraphEditorPage'
import { AcrossSetupModal, useAcrossSetupNeeded } from '@/components/across/AcrossSetupModal'
import '@xyflow/react/dist/style.css'

export const Route = createFileRoute('/graph-editor')({
  component: function GraphEditor() {
    const needsSetup = useAcrossSetupNeeded()
    const [dismissed, setDismissed] = useState(false)

    if (needsSetup && !dismissed) {
      return (
        <AcrossSetupModal
          onComplete={() => {}}   // re-render will flip needsSetup
          onSkip={() => setDismissed(true)}
        />
      )
    }

    return <GraphEditorPage />
  },
})
