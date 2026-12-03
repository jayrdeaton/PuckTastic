import { createGameGuideSlice } from '@tastic/shell'

import { GUIDE_VERSION } from '@/games/dischockey/constants/guide'

// Which version of Disc Hockey's How to Play cards this player has finished or skipped, under its own
// store key. New to everyone, so a saved store without it reads as not seen.
const slice = createGameGuideSlice('dischockeyGuide')

export { GUIDE_VERSION }
export const guideActions = slice.actions
export const selectGuideVersionSeen = slice.selectVersionSeen
export default slice.reducer
