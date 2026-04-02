import { createFileRoute } from '@tanstack/react-router'
import { GraphEditorPage } from '@/components/graph-editor/GraphEditorPage'
import '@xyflow/react/dist/style.css'

export const Route = createFileRoute('/graph-editor')({
  component: GraphEditorPage,
})
