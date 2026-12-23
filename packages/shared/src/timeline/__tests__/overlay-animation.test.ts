import { describe, expect, test } from 'bun:test'
import { compileTimelineSource, printTimelineSource, type SourceIssue } from '../source.ts'

const errors = (issues: SourceIssue[]) => issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code)

const SOURCE = `<!doctype html>
<meta charset="utf-8">
<title>anim</title>
<timeline width="640" height="360" fps="30">
  <track kind="graphics">
    <shape id="s1" at="0s" for="2s" x="10%" y="10%" w="30%" h="20%" shape="ellipse" fill="#ff0000" animation="slide-up" animation-in="0.5s" animation-out="0.3s" animation-delay="0.2s" animation-distance="0.35" animation-easing="back" animation-loop="pulse" animation-loop-period="1.5s" keyframes="[{&quot;at&quot;:0,&quot;scale&quot;:0.8},{&quot;at&quot;:0.5,&quot;opacity&quot;:0.8,&quot;scale&quot;:1.2,&quot;easing&quot;:&quot;ease-in-out&quot;}]"/>
    <motion id="m1" component="builtin/title-rise" at="0s" for="3s" animation="fade" animation-easing="linear"/>
  </track>
  <track kind="text">
    <title id="t1" at="0s" for="2s" animation="scale" animation-delay="0.5s">Hi</title>
  </track>
</timeline>
`

describe('overlay animation in TLML source', () => {
  test('compiles extended animation fields and keyframes for shape, motion and text', () => {
    const result = compileTimelineSource(SOURCE, { name: 'anim' })
    expect(result.ok).toBe(true)
    const doc = result.doc!
    const [shape, motion] = doc.tracks[0].items
    expect(shape.animation).toEqual({
      preset: 'slide-up',
      inDuration: 0.5,
      outDuration: 0.3,
      delay: 0.2,
      distance: 0.35,
      easing: 'back',
      loop: 'pulse',
      loopPeriod: 1.5,
    })
    expect(shape.keyframes?.map((k) => k.at)).toEqual([0, 0.5])
    expect(shape.keyframes?.[1].easing).toBe('ease-in-out')
    expect(motion.animation).toEqual({ preset: 'fade', easing: 'linear' })
    const title = doc.tracks[1].items[0]
    expect(title.animation).toEqual({ preset: 'scale', delay: 0.5 })

    // print + recompile keeps every field
    const printed = printTimelineSource(doc)
    const again = compileTimelineSource(printed, { name: 'anim' })
    expect(again.ok).toBe(true)
    expect(again.doc!.tracks[0].items[0].animation).toEqual(shape.animation)
    expect(again.doc!.tracks[0].items[0].keyframes).toEqual(shape.keyframes)
    expect(again.doc!.tracks[0].items[1].animation).toEqual(motion.animation)
  })

  test('bad easing, loop and keyframes are errors', () => {
    const bad = (attrs: string) =>
      errors(
        compileTimelineSource(
          `<timeline width="320" height="200"><track kind="text"><title at="0s" for="1s" ${attrs}>x</title></track></timeline>`,
          { name: 'x' },
        ).issues,
      )
    expect(bad('animation="fade" animation-easing="wobble"')).toContain('bad-animation-easing')
    expect(bad('animation="fade" animation-loop="dance"')).toContain('bad-animation-loop')
    expect(bad('animation="fade" animation-distance="2"')).toContain('out-of-range')
    expect(bad('keyframes="nope"')).toContain('bad-overlay-keyframes')
    expect(bad('keyframes="[{&quot;scale&quot;:1}]"')).toContain('bad-overlay-keyframes')
  })
})
