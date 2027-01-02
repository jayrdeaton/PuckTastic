import { missingIcons } from '@infinitetoken/metro-config/icon-font'

describe("the web's icon font", () => {
  it('has every icon this app and its packages can draw (if not, npm run icon-font)', () => {
    expect(missingIcons()).toEqual([])
  })
})
