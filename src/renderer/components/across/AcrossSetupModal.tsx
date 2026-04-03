import { useCallback, useState } from 'react'
import { getModel } from '@shared/models'
import { SessionSettingsSchema } from '@shared/types'
import { ModelProviderEnum } from '@shared/types'
import { createModelDependencies } from '@/adapters'
import { settingsStore, useSettingsStore } from '@/stores/settingsStore'

// ─── Provider catalogue ─────────────────────────────────────────────────────────

const PROVIDERS = [
  {
    id: ModelProviderEnum.Claude,
    label: 'Claude (Anthropic)',
    hint: 'Recommended — best narrator quality',
    keyPlaceholder: 'sk-ant-api03-…',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    defaultModel: 'claude-sonnet-4-6',
    apiHost: undefined as string | undefined,
  },
  {
    id: ModelProviderEnum.OpenAI,
    label: 'OpenAI (GPT-4o)',
    hint: 'Alternative — strong reasoning',
    keyPlaceholder: 'sk-…',
    keyUrl: 'https://platform.openai.com/api-keys',
    defaultModel: 'gpt-4o',
    apiHost: undefined as string | undefined,
  },
]

// ─── Hook ───────────────────────────────────────────────────────────────────────

export function useAcrossSetupNeeded() {
  const providers = useSettingsStore((s) => s.providers)
  const defaultChatModel = useSettingsStore((s) => s.defaultChatModel)
  if (defaultChatModel?.provider && providers?.[defaultChatModel.provider]?.apiKey) return false
  return !Object.values(providers ?? {}).some((p) => p.apiKey)
}

// ─── Component ──────────────────────────────────────────────────────────────────

interface AcrossSetupModalProps {
  onComplete: () => void
  onSkip?: () => void
}

export function AcrossSetupModal({ onComplete, onSkip }: AcrossSetupModalProps) {
  const [providerId, setProviderId] = useState<string>(ModelProviderEnum.Claude)
  const [apiKey, setApiKey] = useState('')
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle')
  const [testError, setTestError] = useState('')
  const [saving, setSaving] = useState(false)

  const provider = PROVIDERS.find((p) => p.id === providerId) ?? PROVIDERS[0]

  const handleTest = useCallback(async () => {
    if (!apiKey.trim()) return
    setTestState('testing')
    setTestError('')
    try {
      const globalSettings = settingsStore.getState().getSettings()
      const patchedSettings = {
        ...globalSettings,
        providers: {
          ...globalSettings.providers,
          [providerId]: { apiKey: apiKey.trim(), apiHost: provider.apiHost },
        },
      }
      const sessionSettings = SessionSettingsSchema.parse({
        ...patchedSettings,
        provider: providerId,
        modelId: provider.defaultModel,
      })
      const deps = await createModelDependencies()
      const model = getModel(sessionSettings, patchedSettings, { uuid: '' }, deps)
      if (!model) throw new Error('Could not create model — check your key')
      await model.chat([{ role: 'user', content: 'Say "ok"' }], {})
      setTestState('ok')
    } catch (err) {
      setTestState('error')
      setTestError(err instanceof Error ? err.message : String(err))
    }
  }, [apiKey, providerId, provider])

  const handleSave = useCallback(async () => {
    if (!apiKey.trim()) return
    setSaving(true)
    try {
      settingsStore.getState().setSettings((draft) => {
        if (!draft.providers) draft.providers = {}
        draft.providers[providerId] = {
          ...(draft.providers[providerId] ?? {}),
          apiKey: apiKey.trim(),
          ...(provider.apiHost ? { apiHost: provider.apiHost } : {}),
        }
        draft.defaultChatModel = { provider: providerId, model: provider.defaultModel }
      })
      onComplete()
    } finally {
      setSaving(false)
    }
  }, [apiKey, providerId, provider, onComplete])

  const canSave = apiKey.trim().length > 0

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 2000,
      background: 'rgba(15,23,42,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'system-ui, sans-serif',
    }}>
      <div style={{
        background: 'white', borderRadius: 14, width: 480,
        boxShadow: '0 24px 80px rgba(0,0,0,0.4)',
        padding: '36px 40px',
      }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>♟</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#111827', marginBottom: 6 }}>
            Connect an AI
          </div>
          <div style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
            Across uses an LLM to power the narrator, chess analysis, and lesson evaluation.
            Your key is stored locally — never sent to our servers.
          </div>
        </div>

        {/* Provider */}
        <div style={fieldGroup}>
          <label style={labelStyle}>AI Provider</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {PROVIDERS.map((p) => (
              <label
                key={p.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 12px',
                  border: `2px solid ${providerId === p.id ? '#2563eb' : '#e5e7eb'}`,
                  borderRadius: 8, cursor: 'pointer',
                  background: providerId === p.id ? '#eff6ff' : 'white',
                }}
              >
                <input
                  type="radio"
                  name="provider"
                  value={p.id}
                  checked={providerId === p.id}
                  onChange={() => { setProviderId(p.id); setTestState('idle'); setTestError('') }}
                  style={{ accentColor: '#2563eb' }}
                />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#111827' }}>{p.label}</div>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>{p.hint}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* API key */}
        <div style={{ ...fieldGroup, marginBottom: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <label style={labelStyle}>API Key</label>
            <a
              href={provider.keyUrl}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 11, color: '#2563eb', textDecoration: 'none' }}
            >
              Get a key →
            </a>
          </div>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => { setApiKey(e.target.value); setTestState('idle'); setTestError('') }}
            placeholder={provider.keyPlaceholder}
            style={{
              ...inputStyle,
              borderColor: testState === 'error' ? '#ef4444' : testState === 'ok' ? '#22c55e' : '#d1d5db',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <button
              onClick={handleTest}
              disabled={!apiKey.trim() || testState === 'testing'}
              style={{
                ...smallBtnStyle,
                background: '#f3f4f6', color: '#374151',
                opacity: !apiKey.trim() || testState === 'testing' ? 0.5 : 1,
                cursor: !apiKey.trim() || testState === 'testing' ? 'not-allowed' : 'pointer',
              }}
            >
              {testState === 'testing' ? 'Testing…' : 'Test connection'}
            </button>
            {testState === 'ok' && (
              <span style={{ fontSize: 12, color: '#16a34a', fontWeight: 600 }}>✓ Connected</span>
            )}
            {testState === 'error' && (
              <span style={{ fontSize: 11, color: '#dc2626', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={testError}>
                ✗ {testError}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <button
          onClick={handleSave}
          disabled={!canSave || saving}
          style={{
            width: '100%', padding: '12px 0', borderRadius: 8, border: 'none',
            background: canSave ? '#2563eb' : '#d1d5db',
            color: 'white', fontWeight: 700, fontSize: 15,
            cursor: canSave ? 'pointer' : 'not-allowed',
          }}
        >
          {saving ? 'Saving…' : 'Save & continue →'}
        </button>

        {onSkip && (
          <button
            onClick={onSkip}
            style={{
              width: '100%', marginTop: 10, padding: '8px 0', border: 'none',
              background: 'none', color: '#9ca3af', fontSize: 12, cursor: 'pointer',
            }}
          >
            Skip — I'll configure this in Settings
          </button>
        )}
      </div>
    </div>
  )
}

// ─── Styles ─────────────────────────────────────────────────────────────────────

const fieldGroup: React.CSSProperties = {
  marginBottom: 20,
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 700, color: '#374151',
  textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8,
}

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '9px 12px', fontSize: 13,
  border: '1px solid #d1d5db', borderRadius: 7, outline: 'none',
  fontFamily: 'monospace',
}

const smallBtnStyle: React.CSSProperties = {
  padding: '5px 12px', borderRadius: 6, border: '1px solid #d1d5db',
  fontSize: 12, fontWeight: 600,
}
