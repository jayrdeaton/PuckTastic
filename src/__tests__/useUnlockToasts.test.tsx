import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

// The toasts themselves are @tastic/shell's (useUnlockToasts), tested there.
describe('the result cards', () => {
  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return name === '__tests__' || name === '__mocks__' ? [] : sourceFiles(path)
      return /\.tsx?$/.test(name) ? [path] : []
    })

  // An unlock list (hud's AchievementUnlockList) or a seat's one-line "<title> unlocked!" badge.
  it('list no unlocks: every unlock is a toast', () => {
    const srcDir = __dirname.slice(0, __dirname.lastIndexOf('__tests__'))
    expect(sourceFiles(srcDir).filter((path) => /AchievementUnlockList|unlocked!/.test(readFileSync(path, 'utf8')))).toEqual([])
  })
})
