import { describe, expect, it } from 'vitest'
import { commentsMessage, parseDiffLines } from './diffLines'

const PATCH = `diff --git a/src/app.ts b/src/app.ts
index 1..2 100644
--- a/src/app.ts
+++ b/src/app.ts
@@ -10,3 +10,4 @@ export
 const a = 1
-const b = 2
+const b = 3
+const c = 4
 end`

describe('diffLines', () => {
  it('da a cada línea su archivo y su número', () => {
    const lines = parseDiffLines(PATCH)
    const pick = (t: string) => lines.find((l) => l.text === t)
    expect(pick(' const a = 1')).toMatchObject({ kind: 'ctx', file: 'src/app.ts', line: 10 })
    expect(pick('-const b = 2')).toMatchObject({ kind: 'del', line: 11 })
    expect(pick('+const b = 3')).toMatchObject({ kind: 'add', line: 11 })
    expect(pick('+const c = 4')).toMatchObject({ kind: 'add', line: 12 })
    expect(pick(' end')).toMatchObject({ kind: 'ctx', line: 13 })
    expect(pick('+++ b/src/app.ts')?.kind).toBe('meta')
  })

  it('arma el mensaje con los comentarios', () => {
    expect(commentsMessage('Sobre «X»:', [{ file: 'a.ts', line: 3, code: '+const `b` = 3', text: ' usa let ' }])).toBe("Sobre «X»:\n- `a.ts:3` (`const 'b' = 3`): usa let")
  })
})
