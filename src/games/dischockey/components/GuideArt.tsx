import { useAutoPaperTheme } from '@rific/auto-paper'
import { StyleSheet, View } from 'react-native'

import { usePlayerColors } from '@/shared/playerColors'

// Disc Hockey's own How to Play art (plain Views, nothing to load over the board): player 1's side in
// its triangle, the goalie in the crease and two forwards ahead, in their seat's color, with the puck
// at center ice. Rings breathe around the side that may flick in the game; here they're drawn still.
export function GuideFormationArt() {
  const { colors } = useAutoPaperTheme()
  const { fill } = usePlayerColors()
  const disc = (left: number, top: number, goalie = false) => (
    <View style={[styles.cue, { borderColor: fill[1], left: left - CUE / 2, top: top - CUE / 2 }]}>
      <View style={[styles.disc, { backgroundColor: fill[1] }]}>
        <View style={styles.knob} />
        {goalie && <View style={styles.goalieRing} />}
      </View>
    </View>
  )
  return (
    <View accessible accessibilityLabel='Three discs in a triangle in front of a goal, and the puck' style={styles.stage}>
      <View style={[styles.goalLine, { backgroundColor: colors.onSurface }]} />
      <View style={[styles.crease, { backgroundColor: fill[1] }]} />
      <View style={styles.puck} />
      {disc(WIDTH / 2 - 44, 58)}
      {disc(WIDTH / 2 + 44, 58)}
      {disc(WIDTH / 2, GOAL_Y - 22, true)}
    </View>
  )
}

const WIDTH = 156
const GOAL_Y = 116
const DISC = 26
const CUE = DISC + 10
const PUCK = 18

const styles = StyleSheet.create({
  crease: { borderTopLeftRadius: 30, borderTopRightRadius: 30, height: 30, left: WIDTH / 2 - 30, opacity: 0.28, position: 'absolute', top: GOAL_Y - 30, width: 60 },
  cue: { alignItems: 'center', borderRadius: CUE / 2, borderWidth: 2, height: CUE, justifyContent: 'center', opacity: 0.9, position: 'absolute', width: CUE },
  disc: { alignItems: 'center', borderRadius: DISC / 2, height: DISC, justifyContent: 'center', width: DISC },
  goalLine: { height: 4, left: 8, opacity: 0.6, position: 'absolute', top: GOAL_Y, width: WIDTH - 16 },
  goalieRing: { borderColor: '#FFFFFF', borderRadius: 9, borderWidth: 1.5, height: 18, position: 'absolute', width: 18 },
  knob: { borderColor: '#FFFFFF', borderRadius: 5, borderWidth: 2, height: 10, width: 10 },
  puck: { backgroundColor: '#000000', borderColor: '#FFFFFF', borderRadius: PUCK / 2, borderWidth: 2, height: PUCK, left: WIDTH / 2 - PUCK / 2, position: 'absolute', top: 8, width: PUCK },
  stage: { height: GOAL_Y + 8, width: WIDTH }
})
