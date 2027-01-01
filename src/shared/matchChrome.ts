import { ConfirmDialog as HudConfirmDialog } from '@rific/dialogs'
import { MatchChips as ShellMatchChips, SettingsDialog as ShellSettingsDialog } from '@tastic/shell'
import { memo } from 'react'

// The chips and dialogs over every match (the shell's and hud's), skipping a render when nothing
// they're handed has changed. A play screen renders whenever play changes something besides the
// moving pieces (a bounce's sound, a broken brick, the puck slowing enough to grab), and while it
// renders the JS thread steps no physics: on an LG Stylo 6 the closed dialogs and the two chips were
// about a third of each of those renders, which ran 10 to 36 ms, long enough for the drawn puck to
// catch up with its last step and stand still for a frame (2026-11-29). Hand them stable props
// (callbacks in useCallback, a dialog's message in useMemo) or memo can't skip anything.
export const MatchChips = memo(ShellMatchChips)
export const SettingsDialog = memo(ShellSettingsDialog)
export const ConfirmDialog = memo(HudConfirmDialog)
