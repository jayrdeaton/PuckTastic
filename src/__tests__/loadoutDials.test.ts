import { readFileSync } from 'fs'
import { join } from 'path'

import { LOADOUT_SHARED_CONTROLS_IDS as AIR_HOCKEY_IDS } from '@/games/airhockey/components/LoadoutSharedControls'
import { LOADOUT_SHARED_CONTROLS_IDS as BOX_HOCKEY_IDS } from '@/games/boxhockey/components/LoadoutSharedControls'
import { LOADOUT_SHARED_CONTROLS_IDS as DISC_HOCKEY_IDS } from '@/games/dischockey/components/LoadoutSharedControls'
import { LOADOUT_SHARED_CONTROLS_IDS as PADDLE_IDS } from '@/shared/paddleGame/components/LoadoutSharedControls'

// Each game's loadout dials (hud's SectionedDropdown, every open menu titled with its accessibilityLabel since hud 0.39). Jay,
// 2026-11-25: the speed dials are split from the size ones ("there is plenty of space for extra dials"), and Air Hockey's paddle size
// keeps its own icon on its trigger, since its options share puck size's circles. The ids each game hands the shell (optionIds, which
// lifts the row while one of its menus is open) are the ids its row draws.

const SRC = join(__dirname, '..')

/** Each SectionedDropdown in a file: its id, label, whether it keeps its own icon and how many sections it holds. */
function dials(file: string) {
  const source = readFileSync(join(SRC, file), 'utf8')
  return [...source.matchAll(/<SectionedDropdown([\s\S]*?)\/>/g)].map(([, body]) => ({
    id: body.match(/\bid='([^']+)'/)![1],
    label: body.match(/accessibilityLabel='([^']+)'/)![1],
    staticIcon: /\bstaticIcon\b/.test(body),
    sections: (body.match(/kind: '/g) ?? []).length
  }))
}

const BOX_HOCKEY = 'games/boxhockey/components/LoadoutSharedControls.tsx'
const AIR_HOCKEY = 'games/airhockey/components/LoadoutSharedControls.tsx'
const PADDLE = 'shared/paddleGame/components/LoadoutSharedControls.tsx'
const DISC_HOCKEY = 'games/dischockey/components/LoadoutSharedControls.tsx'

describe("the loadouts' dials", () => {
  it.each([
    [BOX_HOCKEY, BOX_HOCKEY_IDS],
    [AIR_HOCKEY, AIR_HOCKEY_IDS],
    [PADDLE, PADDLE_IDS],
    [DISC_HOCKEY, DISC_HOCKEY_IDS]
  ])('%s hands the shell the ids of the dials it draws', (file, ids) => {
    expect(dials(file).map((dial) => dial.id)).toEqual(ids)
  })

  it('give puck speed and every size a dial of its own', () => {
    for (const file of [BOX_HOCKEY, AIR_HOCKEY, PADDLE, DISC_HOCKEY]) {
      for (const dial of dials(file).filter((d) => /speed|size/i.test(d.label))) expect(dial).toEqual(expect.objectContaining({ sections: 1 }))
    }
    expect(dials(BOX_HOCKEY).map((d) => d.label)).toEqual(expect.arrayContaining(['Puck speed', 'Puck size']))
    expect(dials(PADDLE).map((d) => d.label)).toEqual(expect.arrayContaining(['Paddle size', 'Puck speed']))
  })

  it("keep Air Hockey's paddle size and Disc Hockey's disc size on their own icon, apart from puck size's circles", () => {
    const air = dials(AIR_HOCKEY)
    expect(air.find((d) => d.id === 'paddleSize')?.staticIcon).toBe(true)
    expect(air.find((d) => d.id === 'puckSize')?.staticIcon).toBe(false)
    const disc = dials(DISC_HOCKEY)
    expect(disc.find((d) => d.id === 'discSize')?.staticIcon).toBe(true)
    expect(disc.find((d) => d.id === 'puckSize')?.staticIcon).toBe(false)
  })
})

// Jay, 2026-12-05: with one person the options are a full-width list with titles and captions (hud's
// OptionGroup, not compact), and 2 Player face to face keeps these dials. One description, drawn either
// way, so the two forms can't drift apart.
describe("the loadouts' two forms", () => {
  const FILES = [BOX_HOCKEY, AIR_HOCKEY, PADDLE, DISC_HOCKEY]
  const source = (file: string) => readFileSync(join(SRC, file), 'utf8')

  it.each(FILES)('%s draws its dials in an OptionGroup in the form the shell hands it', (file) => {
    expect(source(file)).toMatch(/<OptionGroup compact=\{compact\}/)
    // Lifted over the seat buttons while a dial's menu is open (its list row's opens under the same id).
    expect(source(file)).toMatch(/LOADOUT_SHARED_CONTROLS_IDS\.includes\(host\.openId\)/)
  })

  it.each(['games/boxhockey/useLoadout.tsx', 'games/airhockey/useLoadout.tsx', 'shared/paddleGame/usePaddleLoadout.tsx', 'games/dischockey/useLoadout.tsx'])("%s hands its options the shell's compact", (file) => {
    expect(source(file)).toMatch(/\{ host, compact,[^}]*\}: LoadoutOptionsProps/)
    expect(source(file)).toMatch(/compact=\{compact\}/)
  })

  it("titles only the second setting in a bundled Match rules menu, which the list's one row names in its caption", () => {
    expect(source(BOX_HOCKEY)).toMatch(/id: 'scoreToWin', options/)
    expect(source(BOX_HOCKEY)).toMatch(/id: 'tipoffMode', title: 'Tip-off'/)
    expect(source(DISC_HOCKEY)).toMatch(/id: 'scoreToWin', options/)
    expect(source(DISC_HOCKEY)).toMatch(/id: 'shotClock', title: 'Shot clock'/)
  })
})
