import NiceModal, { useModal } from '@ebay/nice-modal-react'
import { Modal } from '@mantine/core'
import { useState } from 'react'
import { settingsStore, useSettingsStore } from '@/stores/settingsStore'

const LEVELS = [
  { value: 'beginner',     label: 'Beginner',     desc: 'New to this subject' },
  { value: 'intermediate', label: 'Intermediate',  desc: 'Know the basics' },
  { value: 'advanced',     label: 'Advanced',      desc: 'Looking to go deeper' },
] as const

const StudentOnboarding = NiceModal.create(() => {
  const modal = useModal()
  const existing = useSettingsStore((s) => s.acrossStudentProfile)
  const isEditing = !!existing?.name

  const [name, setName]   = useState(existing?.name ?? '')
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>(existing?.learnerLevel ?? 'beginner')
  const [interests, setInterests] = useState(existing?.interests ?? '')
  const [error, setError] = useState('')

  const handleSubmit = () => {
    if (!name.trim()) { setError('Please enter your name.'); return }
    settingsStore.getState().setSettings({
      acrossStudentProfile: {
        name: name.trim(),
        learnerLevel: level,
        interests: interests.trim() || undefined,
      },
    })
    modal.resolve({ name: name.trim(), level, interests })
    modal.hide()
  }

  const handleClear = () => {
    settingsStore.getState().setSettings({ acrossStudentProfile: undefined })
    modal.hide()
  }

  return (
    <Modal
      opened={modal.visible}
      onClose={() => modal.hide()}
      withCloseButton={false}
      centered
      radius="lg"
      size="md"
      padding="xl"
    >
      <div style={{ fontFamily: 'system-ui, sans-serif' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 44, marginBottom: 8 }}>🎓</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#111827', marginBottom: 6 }}>
            {isEditing ? 'Edit Your Profile' : 'Welcome to Across'}
          </div>
          <div style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.5 }}>
            {isEditing
              ? 'Update your details below.'
              : <>Step into history. Learn from legends.<br />Let's get to know you first.</>}
          </div>
        </div>

        {/* Name */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: 13, color: '#374151', marginBottom: 6 }}>
            Your name
          </label>
          <input
            autoFocus
            value={name}
            onChange={(e) => { setName(e.target.value); setError('') }}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            placeholder="e.g. Aaron"
            style={{
              width: '100%', boxSizing: 'border-box', padding: '10px 14px',
              border: error ? '2px solid #ef4444' : '2px solid #e5e7eb',
              borderRadius: 8, fontSize: 15, outline: 'none',
            }}
          />
          {error && <div style={{ color: '#ef4444', fontSize: 12, marginTop: 4 }}>{error}</div>}
        </div>

        {/* Level */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: 13, color: '#374151', marginBottom: 8 }}>
            How would you describe yourself?
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            {LEVELS.map((l) => (
              <button
                key={l.value}
                type="button"
                onClick={() => setLevel(l.value)}
                style={{
                  flex: 1, padding: '10px 8px', borderRadius: 8, cursor: 'pointer',
                  border: level === l.value ? '2px solid #0ea5e9' : '2px solid #e5e7eb',
                  background: level === l.value ? '#f0f9ff' : 'white',
                  color: level === l.value ? '#0369a1' : '#374151',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13 }}>{l.label}</div>
                <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>{l.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Interests */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: 13, color: '#374151', marginBottom: 6 }}>
            What are you interested in?{' '}
            <span style={{ fontWeight: 400, color: '#9ca3af' }}>(optional)</span>
          </label>
          <input
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            placeholder="e.g. chess history, tactics, opening theory"
            style={{
              width: '100%', boxSizing: 'border-box', padding: '10px 14px',
              border: '2px solid #e5e7eb', borderRadius: 8, fontSize: 14, outline: 'none',
            }}
          />
        </div>

        {/* Submit */}
        <button
          type="button"
          onClick={handleSubmit}
          style={{
            width: '100%', padding: '13px', borderRadius: 10, border: 'none',
            background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
            color: 'white', fontWeight: 700, fontSize: 15, cursor: 'pointer',
          }}
        >
          {isEditing ? 'Save changes' : "Let's begin →"}
        </button>

        {/* Clear profile link (dev/reset) */}
        {isEditing && (
          <div style={{ textAlign: 'center', marginTop: 14 }}>
            <button
              type="button"
              onClick={handleClear}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                fontSize: 12, color: '#9ca3af', textDecoration: 'underline',
              }}
            >
              Clear profile &amp; reset onboarding
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
})

export default StudentOnboarding
