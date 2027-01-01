import { useAutoPaperTheme } from '@rific/auto-paper'
import { StyleSheet, View } from 'react-native'

import { usePlayerColors } from '@/shared/playerColors'

// The coin flip's How to Play card art (moved out of Box Hockey's GuideArt, 2026-12-03, for Disc Hockey
// too): the coin the board spins at center ice, one face in each seat's color.
export function GuideCoinArt() {
  const { colors } = useAutoPaperTheme()
  const { fill } = usePlayerColors()

  return (
    <View accessible accessibilityLabel='A coin with one face in each player’s color' style={[styles.coin, { borderColor: colors.onSurface }]}>
      <View style={[styles.coinFace, { backgroundColor: fill[1] }]} />
      <View style={[styles.coinFace, { backgroundColor: fill[2] }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  coin: {
    borderRadius: 32,
    borderWidth: 2,
    flexDirection: 'row',
    height: 64,
    overflow: 'hidden',
    width: 64
  },
  coinFace: {
    flex: 1
  }
})
