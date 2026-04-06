import { ActionIcon, Box, Flex, NavLink, Stack, Text, Tooltip } from '@mantine/core'
import SwipeableDrawer from '@mui/material/SwipeableDrawer'
import {
  IconCode,
  IconHelp,
  IconLayoutSidebarLeftCollapse,
  IconNetwork,
  IconSettingsFilled,
} from '@tabler/icons-react'
import { useNavigate } from '@tanstack/react-router'
import clsx from 'clsx'
import { graphsApi } from '@/across/api'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScalableIcon } from './components/common/ScalableIcon'
import ThemeSwitchButton from './components/dev/ThemeSwitchButton'
import { FORCE_ENABLE_DEV_PAGES } from './dev/devToolsConfig'
import useNeedRoomForMacWinControls from './hooks/useNeedRoomForWinControls'
import { useIsSmallScreen, useSidebarWidth } from './hooks/useScreenChange'
import { navigateToSettings } from './modals/Settings'
import { settingsStore, useSettingsStore } from './stores/settingsStore'
import { useUIStore } from './stores/uiStore'
import { CHATBOX_BUILD_PLATFORM } from './variables'

// ─── Lessons list ─────────────────────────────────────────────────────────────

interface GraphSummary {
  id: string
  name: string
  characterId: string
  updatedAt: string
}

function LessonsList({ onNavigate }: { onNavigate: () => void }) {
  const navigate = useNavigate()
  const [lessons, setLessons] = useState<GraphSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    graphsApi.list()
      .then((list) => setLessons(list ?? []))
      .catch(() => setLessons([]))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div style={{ padding: '12px 16px', fontSize: 12, color: '#9ca3af' }}>Loading…</div>
  }

  if (lessons.length === 0) {
    return (
      <div style={{ padding: '12px 16px', fontSize: 12, color: '#9ca3af', lineHeight: 1.5 }}>
        No lessons yet.
        <br />
        Ask your teacher to set one up.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '4px 8px' }}>
      {lessons.map((lesson) => (
        <button
          key={lesson.id}
          onClick={() => {
            navigate({ to: '/encounter', search: { graphId: lesson.id } })
            onNavigate()
          }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '10px 12px', borderRadius: 8, border: '1px solid #e5e7eb',
            background: 'white', cursor: 'pointer', textAlign: 'left',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#f0f9ff'
            e.currentTarget.style.borderColor = '#0ea5e9'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'white'
            e.currentTarget.style.borderColor = '#e5e7eb'
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, color: '#111827' }}>{lesson.name}</div>
            {lesson.characterId && (
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>with {lesson.characterId}</div>
            )}
          </div>
          <span style={{ fontSize: 16, color: '#0ea5e9' }}>▶</span>
        </button>
      ))}
    </div>
  )
}

// ─── Student sidebar ──────────────────────────────────────────────────────────

function StudentSidebar({ onClose }: { onClose: () => void }) {
  const profile = useSettingsStore((s) => s.acrossStudentProfile)
  const logoClickCount = useRef(0)
  const logoClickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleLogoClick = () => {
    logoClickCount.current += 1
    if (logoClickTimer.current) clearTimeout(logoClickTimer.current)
    logoClickTimer.current = setTimeout(() => { logoClickCount.current = 0 }, 3000)
    if (logoClickCount.current >= 5) {
      logoClickCount.current = 0
      settingsStore.getState().setSettings({ isTeacherMode: true })
    }
  }

  return (
    <Stack h="100%" gap={0}>
      {/* Header */}
      <Flex align="center" justify="space-between" px="md" py="sm">
        <div
          onClick={handleLogoClick}
          style={{ cursor: 'default', userSelect: 'none' }}
        >
          <Text span fw={800} size="xl" style={{ letterSpacing: '-0.02em', color: '#111827' }}>
            Across
          </Text>
          <Text span size="xs" ml={6} c="dimmed">learn</Text>
        </div>
        <ActionIcon variant="subtle" color="chatbox-tertiary" size={20} onClick={onClose}>
          <IconLayoutSidebarLeftCollapse />
        </ActionIcon>
      </Flex>

      {/* Profile card */}
      {profile?.name && (
        <div style={{
          margin: '0 8px 8px',
          background: 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
          borderRadius: 10, padding: '12px 14px', color: 'white',
        }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>👤 {profile.name}</div>
          <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2, textTransform: 'capitalize' }}>
            {profile.learnerLevel ?? 'beginner'}
            {profile.interests ? ` · ${profile.interests}` : ''}
          </div>
        </div>
      )}

      {/* Lessons header */}
      <div style={{ padding: '8px 16px 4px', fontSize: 10, fontWeight: 700, color: '#9ca3af', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
        Lessons
      </div>

      {/* Lessons list */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <LessonsList onNavigate={onClose} />
      </div>
    </Stack>
  )
}

// ─── Teacher sidebar ──────────────────────────────────────────────────────────

function TeacherSidebar({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const isSmallScreen = useIsSmallScreen()

  const go = (fn: () => void) => {
    fn()
    if (isSmallScreen) onClose()
  }

  return (
    <Stack h="100%" gap={0}>
      {/* Header */}
      <Flex align="center" justify="space-between" px="md" py="sm">
        <Flex align="center" gap="xs">
          <Text span fw={800} size="xl" style={{ letterSpacing: '-0.02em', color: '#111827' }}>
            Across
          </Text>
          <div style={{
            background: '#fef3c7', color: '#92400e',
            fontSize: 10, fontWeight: 700, padding: '2px 6px',
            borderRadius: 4, letterSpacing: '0.04em',
          }}>
            TEACHER
          </div>
          {FORCE_ENABLE_DEV_PAGES && <ThemeSwitchButton size="xs" />}
        </Flex>
        <ActionIcon variant="subtle" color="chatbox-tertiary" size={20} onClick={onClose}>
          <IconLayoutSidebarLeftCollapse />
        </ActionIcon>
      </Flex>

      <Stack gap={0} px="xs" style={{ flex: 1 }}>
        <NavLink
          c="chatbox-secondary"
          className="rounded"
          label="Graph Editor"
          leftSection={<ScalableIcon icon={IconNetwork} size={20} />}
          onClick={() => go(() => navigate({ to: '/graph-editor' }))}
          variant="light"
          p="xs"
        />
        <NavLink
          c="chatbox-secondary"
          className="rounded"
          label="Help & Guide"
          leftSection={<ScalableIcon icon={IconHelp} size={20} />}
          onClick={() => go(() => navigate({ to: '/help' }))}
          variant="light"
          p="xs"
        />
        <NavLink
          c="chatbox-secondary"
          className="rounded"
          label="Settings"
          leftSection={<ScalableIcon icon={IconSettingsFilled} size={20} />}
          onClick={() => go(() => navigateToSettings())}
          variant="light"
          p="xs"
        />
        {FORCE_ENABLE_DEV_PAGES && (
          <NavLink
            c="chatbox-secondary"
            className="rounded"
            label="Dev Tools"
            leftSection={<ScalableIcon icon={IconCode} size={20} />}
            onClick={() => go(() => navigate({ to: '/dev' }))}
            variant="light"
            p="xs"
          />
        )}
      </Stack>

      {/* Exit teacher mode */}
      <div style={{ padding: '8px 12px 12px' }}>
        <button
          onClick={() => settingsStore.getState().setSettings({ isTeacherMode: false })}
          style={{
            width: '100%', padding: '8px', borderRadius: 8,
            border: '1px solid #e5e7eb', background: 'white',
            fontSize: 12, color: '#6b7280', cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          ← Exit Teacher Mode
        </button>
      </div>
    </Stack>
  )
}

// ─── Root sidebar ─────────────────────────────────────────────────────────────

export default function Sidebar() {
  const language = useSettingsStore((s) => s.language)
  const isTeacherMode = useSettingsStore((s) => s.isTeacherMode)
  const showSidebar = useUIStore((s) => s.showSidebar)
  const setShowSidebar = useUIStore((s) => s.setShowSidebar)
  const setSidebarWidth = useUIStore((s) => s.setSidebarWidth)

  const sidebarWidth = useSidebarWidth()
  const isSmallScreen = useIsSmallScreen()
  const { needRoomForMacWindowControls } = useNeedRoomForMacWinControls()

  const [isResizing, setIsResizing] = useState(false)
  const resizeStartX = useRef<number>(0)
  const resizeStartWidth = useRef<number>(0)

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      if (isSmallScreen) return
      e.preventDefault()
      e.stopPropagation()
      setIsResizing(true)
      resizeStartX.current = e.clientX
      resizeStartWidth.current = sidebarWidth
    },
    [isSmallScreen, sidebarWidth]
  )

  useEffect(() => {
    if (!isResizing) return
    const handleMouseMove = (e: MouseEvent) => {
      const isRTL = language === 'ar'
      const deltaX = isRTL ? resizeStartX.current - e.clientX : e.clientX - resizeStartX.current
      const newWidth = Math.max(200, Math.min(500, resizeStartWidth.current + deltaX))
      setSidebarWidth(newWidth)
    }
    const handleMouseUp = () => setIsResizing(false)
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isResizing, language, setSidebarWidth])

  const onClose = useCallback(() => setShowSidebar(false), [setShowSidebar])

  return (
    <SwipeableDrawer
      anchor={language === 'ar' ? 'right' : 'left'}
      variant={isSmallScreen ? 'temporary' : 'persistent'}
      open={showSidebar}
      onClose={() => setShowSidebar(false)}
      onOpen={() => setShowSidebar(true)}
      ModalProps={{ keepMounted: true, disableEnforceFocus: true }}
      sx={{
        '& .MuiDrawer-paper': {
          backgroundImage: 'none',
          boxSizing: 'border-box',
          width: isSmallScreen ? '75vw' : sidebarWidth,
          maxWidth: '75vw',
        },
      }}
      SlideProps={language === 'ar' ? { direction: 'left' } : undefined}
      PaperProps={
        language === 'ar' ? { sx: { direction: 'rtl', overflowY: 'initial' } } : { sx: { overflowY: 'initial' } }
      }
      disableSwipeToOpen={CHATBOX_BUILD_PLATFORM !== 'ios'}
    >
      <Box
        h="100%"
        pt="var(--mobile-safe-area-inset-top, 0px)"
        pb="var(--mobile-safe-area-inset-bottom, 0px)"
        style={{ position: 'relative' }}
      >
        {needRoomForMacWindowControls && <Box className="title-bar flex-[0_0_44px]" />}
        {isTeacherMode
          ? <TeacherSidebar onClose={onClose} />
          : <StudentSidebar onClose={onClose} />
        }
        {!isSmallScreen && (
          <Box
            onMouseDown={handleResizeStart}
            className={clsx(
              'sidebar-resizer absolute top-0 bottom-0 w-1 cursor-col-resize z-[1] bg-chatbox-border-primary opacity-0 hover:opacity-70 transition-opacity duration-200',
              language === 'ar' ? '-left-1' : '-right-1'
            )}
          />
        )}
      </Box>
    </SwipeableDrawer>
  )
}
