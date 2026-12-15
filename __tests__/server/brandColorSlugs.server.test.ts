import { brandColorSlugs } from '@/app/(frontend)/brandColorSlugs'
import fs from 'fs'
import path from 'path'

describe('brandColorSlugs', () => {
  it('matches the top-level tenant classes in colors.css', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/app/(frontend)/colors.css'), 'utf-8')
    // Top-level single-class rules like `.dvac {`; skips :root and :is(...) selectors
    const cssSlugs = [...css.matchAll(/^\.([a-z0-9-]+) \{/gm)].map((m) => m[1])

    expect([...brandColorSlugs].sort()).toEqual(cssSlugs.sort())
  })
})
