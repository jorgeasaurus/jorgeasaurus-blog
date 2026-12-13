import { useSyncExternalStore } from 'react'
import { ControlButton } from './Controls'
import { IconMoon, IconSun } from './Icons'
import {
  getEffectiveColorScheme,
  getServerColorScheme,
  subscribeColorScheme,
  toggleColorScheme,
} from '../lib/colorScheme'

const subscribeNever = () => () => {}

/*
  Manual light/dark toggle in the top bar. Waits for hydration (like
  FieldButton) so the built HTML never disagrees with the reader's OS scheme
  or saved choice.
*/
export default function ThemeToggle() {
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false)
  const scheme = useSyncExternalStore(
    subscribeColorScheme,
    getEffectiveColorScheme,
    getServerColorScheme,
  )

  if (!hydrated) return null

  const isDark = scheme === 'dark'
  return (
    <ControlButton
      className="theme-toggle"
      icon={isDark ? <IconSun /> : <IconMoon />}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleColorScheme}
    />
  )
}
