/**
 * Tests for BrowserCDP (Chrome DevTools Protocol helpers).
 *
 * Mocks webContents.debugger to test accessibility snapshots,
 * element interaction, and CDP lifecycle management.
 */

import { describe, it, expect, beforeEach, mock } from 'bun:test'

// Mock logger before import
mock.module('../logger', () => {
  const stubLog = { info: () => {}, error: () => {}, warn: () => {}, debug: () => {} }
  return {
    mainLog: stubLog,
    sessionLog: stubLog,
    handlerLog: stubLog,
    windowLog: stubLog,
    agentLog: stubLog,
    searchLog: stubLog,
    isDebugMode: false,
    getLogFilePath: () => '/tmp/main.log',
  }
})

const { BrowserCDP } = await import('../browser-cdp')

// ============================================================================
// Mock Helpers
// ============================================================================

function createMockWebContents(sendCommandImpl?: (method: string, params?: any) => Promise<any>) {
  const listeners: Record<string, Function[]> = {}
  return {
    debugger: {
      attach: mock((_version: string) => {}),
      detach: mock(() => {}),
      sendCommand: mock(sendCommandImpl ?? (async () => ({ nodes: [] }))),
      on: mock((event: string, cb: Function) => {
        if (!listeners[event]) listeners[event] = []
        listeners[event].push(cb)
      }),
    },
    getURL: mock(() => 'https://example.com'),
    getTitle: mock(() => 'Example Page'),
    _debuggerListeners: listeners,
    _triggerDetach: () => {
      for (const cb of listeners['detach'] || []) cb()
    },
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('BrowserCDP', () => {
  describe('ensureAttached', () => {
    it('attaches debugger on first call', async () => {
      const wc = createMockWebContents()
      const cdp = new BrowserCDP(wc as any)

      // Trigger attach via a CDP command
      await cdp.getAccessibilitySnapshot()

      expect(wc.debugger.attach).toHaveBeenCalledTimes(1)
      expect(wc.debugger.attach).toHaveBeenCalledWith('1.3')
    })

    it('skips attach on subsequent calls', async () => {
      const wc = createMockWebContents()
      const cdp = new BrowserCDP(wc as any)

      await cdp.getAccessibilitySnapshot()
      await cdp.getAccessibilitySnapshot()

      expect(wc.debugger.attach).toHaveBeenCalledTimes(1)
    })

    it('handles already-attached error gracefully', async () => {
      const wc = createMockWebContents()
      wc.debugger.attach = mock(() => { throw new Error('Already attached to this target') })
      const cdp = new BrowserCDP(wc as any)

      // Should not throw
      await cdp.getAccessibilitySnapshot()
      expect(wc.debugger.sendCommand).toHaveBeenCalled()
    })

    it('registers detach listener only once', async () => {
      const wc = createMockWebContents()
      const cdp = new BrowserCDP(wc as any)

      // Trigger ensureAttached multiple times by simulating detach + re-attach
      await cdp.getAccessibilitySnapshot()

      // Simulate detach
      wc._triggerDetach()

      // Re-attach
      await cdp.getAccessibilitySnapshot()

      // The 'on' for 'detach' should only be called once (guard prevents duplicates)
      const detachCalls = (wc.debugger.on as any).mock.calls.filter(
        (call: any[]) => call[0] === 'detach'
      )
      expect(detachCalls.length).toBe(1)
    })
  })

  describe('getAccessibilitySnapshot', () => {
    it('parses AX tree nodes and assigns refs', async () => {
      const wc = createMockWebContents(async (method) => {
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'button' }, name: { value: 'Submit' }, backendDOMNodeId: 100 },
              { role: { value: 'textbox' }, name: { value: 'Email' }, value: { value: 'test@example.com' }, backendDOMNodeId: 101, properties: [
                { name: 'focused', value: { value: true } },
              ]},
              { role: { value: 'link' }, name: { value: 'Home' }, backendDOMNodeId: 102 },
            ],
          }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const snapshot = await cdp.getAccessibilitySnapshot()

      expect(snapshot.url).toBe('https://example.com')
      expect(snapshot.title).toBe('Example Page')
      expect(snapshot.nodes).toHaveLength(3)

      expect(snapshot.nodes[0].ref).toBe('@e1')
      expect(snapshot.nodes[0].role).toBe('button')
      expect(snapshot.nodes[0].name).toBe('Submit')

      expect(snapshot.nodes[1].ref).toBe('@e2')
      expect(snapshot.nodes[1].value).toBe('test@example.com')
      expect(snapshot.nodes[1].focused).toBe(true)

      expect(snapshot.nodes[2].ref).toBe('@e3')
      expect(snapshot.nodes[2].role).toBe('link')
    })

    it('keeps refs stable for same backend nodes across reordered snapshots', async () => {
      let snapshotCallCount = 0
      const wc = createMockWebContents(async (method) => {
        if (method === 'Accessibility.getFullAXTree') {
          snapshotCallCount += 1

          if (snapshotCallCount === 1) {
            return {
              nodes: [
                { role: { value: 'combobox' }, name: { value: 'Sort' }, value: { value: 'created-oldest' }, backendDOMNodeId: 200 },
                { role: { value: 'button' }, name: { value: 'Apply' }, backendDOMNodeId: 201 },
              ],
            }
          }

          return {
            nodes: [
              { role: { value: 'button' }, name: { value: 'Apply' }, backendDOMNodeId: 201 },
              { role: { value: 'combobox' }, name: { value: 'Sort' }, value: { value: 'updated-newest' }, backendDOMNodeId: 200 },
            ],
          }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const first = await cdp.getAccessibilitySnapshot()
      const second = await cdp.getAccessibilitySnapshot()

      const firstSortRef = first.nodes.find((n) => n.name === 'Sort')?.ref
      const secondSortRef = second.nodes.find((n) => n.name === 'Sort')?.ref

      expect(firstSortRef).toBeDefined()
      expect(secondSortRef).toBeDefined()
      expect(firstSortRef).toBe(secondSortRef)
    })

    it('skips non-interactive, non-content nodes', async () => {
      const wc = createMockWebContents(async (method) => {
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'generic' }, name: { value: '' } },       // Filtered: generic + no name
              { role: { value: 'none' }, name: { value: '' } },          // Filtered: none + no name
              { role: { value: 'button' }, name: { value: 'OK' } },      // Kept: interactive
              { role: { value: 'heading' }, name: { value: 'Title' } },  // Kept: content + name
              { role: { value: 'heading' }, name: { value: '' } },       // Filtered: content without name
            ],
          }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const snapshot = await cdp.getAccessibilitySnapshot()

      expect(snapshot.nodes).toHaveLength(2)
      expect(snapshot.nodes[0].role).toBe('button')
      expect(snapshot.nodes[1].role).toBe('heading')
    })

    it('caps at 500 nodes', async () => {
      const manyNodes = Array.from({ length: 600 }, (_, i) => ({
        role: { value: 'button' },
        name: { value: `Button ${i}` },
        backendDOMNodeId: i,
      }))

      const wc = createMockWebContents(async (method) => {
        if (method === 'Accessibility.getFullAXTree') {
          return { nodes: manyNodes }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const snapshot = await cdp.getAccessibilitySnapshot()

      expect(snapshot.nodes).toHaveLength(500)
      expect(snapshot.nodes[499].ref).toBe('@e500')
    })

    it('normalizes role casing for primary filtering', async () => {
      const wc = createMockWebContents(async (method) => {
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'Button' }, name: { value: 'Submit' }, backendDOMNodeId: 1 },
            ],
          }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const snapshot = await cdp.getAccessibilitySnapshot()

      expect(snapshot.nodes).toHaveLength(1)
      expect(snapshot.nodes[0].role).toBe('button')
      expect(snapshot.nodes[0].name).toBe('Submit')
    })

    it('uses fallback selection when primary filtering keeps zero nodes', async () => {
      const wc = createMockWebContents(async (method) => {
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'grouping' }, name: { value: 'Recents List' }, backendDOMNodeId: 21 },
              { role: { value: 'pane' }, name: { value: 'Shared Files' }, backendDOMNodeId: 22 },
            ],
          }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const snapshot = await cdp.getAccessibilitySnapshot()

      expect(snapshot.nodes).toHaveLength(2)
      expect(snapshot.nodes[0].name).toBe('Recents List')
      expect(snapshot.nodes[1].name).toBe('Shared Files')
    })

    it('keeps fallback nodes clickable through ref mapping', async () => {
      const sentCommands: string[] = []
      const wc = createMockWebContents(async (method) => {
        sentCommands.push(method)
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'pane' }, name: { value: 'Canvas Action' }, backendDOMNodeId: 42 },
            ],
          }
        }
        if (method === 'DOM.resolveNode') {
          return { object: { objectId: 'obj-42' } }
        }
        if (method === 'DOM.getBoxModel') {
          return { model: { content: [10, 10, 50, 10, 50, 50, 10, 50] } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      const snapshot = await cdp.getAccessibilitySnapshot()

      expect(snapshot.nodes).toHaveLength(1)
      await cdp.clickElement('@e1')

      expect(sentCommands).toContain('DOM.resolveNode')
      expect(sentCommands).toContain('Input.dispatchMouseEvent')
    })
  })

  describe('clickElement', () => {
    it('throws for unknown ref', async () => {
      const wc = createMockWebContents()
      const cdp = new BrowserCDP(wc as any)

      await expect(cdp.clickElement('@e99')).rejects.toThrow('not found')
    })

    it('resolves node and dispatches mouse events', async () => {
      const sentCommands: string[] = []
      const wc = createMockWebContents(async (method, params) => {
        sentCommands.push(method)
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'button' }, name: { value: 'Click' }, backendDOMNodeId: 42 },
            ],
          }
        }
        if (method === 'DOM.resolveNode') {
          return { object: { objectId: 'obj-42' } }
        }
        if (method === 'DOM.getBoxModel') {
          return { model: { content: [10, 10, 50, 10, 50, 50, 10, 50] } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.getAccessibilitySnapshot() // Populate refMap

      await cdp.clickElement('@e1')

      expect(sentCommands).toContain('DOM.resolveNode')
      expect(sentCommands).toContain('DOM.getBoxModel')
      expect(sentCommands).toContain('Runtime.callFunctionOn')
      expect(sentCommands).toContain('Input.dispatchMouseEvent')

      const scrollIndex = sentCommands.indexOf('Runtime.callFunctionOn')
      const boxModelIndex = sentCommands.indexOf('DOM.getBoxModel')
      expect(scrollIndex).toBeGreaterThan(-1)
      expect(boxModelIndex).toBeGreaterThan(-1)
      expect(scrollIndex).toBeLessThan(boxModelIndex)
    })
  })

  describe('fillElement', () => {
    it('selects all and inserts through the input pipeline, never a synthetic event', async () => {
      const sent: Array<{ method: string; params?: any }> = []
      const wc = createMockWebContents(async (method, params) => {
        sent.push({ method, params })
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'textbox' }, name: { value: 'Input' }, backendDOMNodeId: 10 },
            ],
          }
        }
        if (method === 'DOM.resolveNode') {
          return { object: { objectId: 'obj-10' } }
        }
        if (method === 'DOM.getBoxModel') {
          return { model: { content: [10, 10, 50, 10, 50, 50, 10, 50] } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.getAccessibilitySnapshot()

      await cdp.fillElement('@e1', 'ab')

      expect(sent.map((c) => c.method)).toContain('DOM.focus')

      // 全选是一次真实的 Ctrl/Cmd+A（keyDown + keyUp），不是页面里的 select()
      const keys = sent.filter((c) => c.method === 'Input.dispatchKeyEvent')
      expect(keys).toHaveLength(2)
      expect(keys[0]?.params?.key).toBe('a')
      expect(keys[0]?.params?.type).toBe('keyDown')
      expect(keys[0]?.params?.modifiers).toBe(process.platform === 'darwin' ? 4 : 2)

      // 落值只有一条 insertText
      const inserts = sent.filter((c) => c.method === 'Input.insertText')
      expect(inserts).toHaveLength(1)
      expect(inserts[0]?.params).toEqual({ text: 'ab' })

      // 关键断言：整条路径里不存在被伪造的 DOM 事件（`isTrusted === false` 的来源）
      const fabricated = sent.filter((c) => (
        c.method === 'Runtime.callFunctionOn'
        && String(c.params?.functionDeclaration ?? '').includes('new Event(')
      ))
      expect(fabricated).toHaveLength(0)
    })
  })

  describe('typeText', () => {
    it('types ASCII key by key and inserts what no key can produce', async () => {
      const sent: Array<{ method: string; params?: any }> = []
      const wc = createMockWebContents(async (method, params) => {
        sent.push({ method, params })
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.typeText('a前')

      // `a` 有物理键：一按一放，且按下与抬起之间有真实的按住时长
      const keys = sent.filter((c) => c.method === 'Input.dispatchKeyEvent')
      expect(keys.map((k) => k.params?.type)).toEqual(['keyDown', 'keyUp'])
      expect(keys.map((k) => k.params?.key)).toEqual(['a', 'a'])

      // 中文没有物理键：一次插入，而不是一个 code 为空的 keydown
      const inserts = sent.filter((c) => c.method === 'Input.insertText')
      expect(inserts.map((i) => i.params?.text)).toEqual(['前'])
    })
  })

  describe('dispatchInput', () => {
    it('inserts a committed composition as one text insert, not as keys', async () => {
      const sent: Array<{ method: string; params?: any }> = []
      const wc = createMockWebContents(async (method, params) => {
        sent.push({ method, params })
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.dispatchInput([
        { type: 'text', text: '你好' },
        { type: 'key', action: 'down', key: 'Enter', code: 'Enter' },
      ])

      const insert = sent.find((command) => command.method === 'Input.insertText')
      expect(insert?.params).toEqual({ text: '你好' })
      // The Enter beside it is still a key event: only the composition goes through insertText.
      expect(sent.filter((command) => command.method === 'Input.dispatchKeyEvent').length).toBe(1)
    })

    it('names the held button on a move, so the page sees a drag', async () => {
      const sent: Array<{ method: string; params?: any }> = []
      const wc = createMockWebContents(async (method, params) => {
        sent.push({ method, params })
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.dispatchInput([
        { type: 'mouse', action: 'down', x: 10, y: 20, button: 'left', buttons: 1, clickCount: 1 },
        { type: 'mouse', action: 'move', x: 10, y: 60, buttons: 1 },
      ])

      const move = sent.find((command) => command.method === 'Input.dispatchMouseEvent' && command.params?.type === 'mouseMoved')
      expect(move?.params?.button).toBe('left')
      expect(move?.params?.buttons).toBe(1)
    })

    it('leaves a hover with no button named', async () => {
      const sent: Array<{ method: string; params?: any }> = []
      const wc = createMockWebContents(async (method, params) => {
        sent.push({ method, params })
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.dispatchInput([{ type: 'mouse', action: 'move', x: 10, y: 20, buttons: 0 }])

      const move = sent.find((command) => command.method === 'Input.dispatchMouseEvent')
      expect(move?.params?.button).toBe('none')
      expect(move?.params?.buttons).toBe(0)
    })
  })

  describe('caretRect', () => {
    it('answers the caret position the page measured', async () => {
      const wc = createMockWebContents(async (method) => {
        if (method === 'Runtime.evaluate') return { result: { value: { x: 12, y: 34, height: 18 } } }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)

      expect(await cdp.caretRect()).toEqual({ x: 12, y: 34, height: 18 })
    })

    it('says nothing when no editable element has focus', async () => {
      const wc = createMockWebContents(async (method) => {
        if (method === 'Runtime.evaluate') return { result: { value: null } }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)

      expect(await cdp.caretRect()).toBeNull()
    })
  })

  describe('selectOption', () => {
    it('sets value and dispatches events', async () => {
      const sentCommands: string[] = []
      const wc = createMockWebContents(async (method) => {
        sentCommands.push(method)
        if (method === 'Accessibility.getFullAXTree') {
          return {
            nodes: [
              { role: { value: 'combobox' }, name: { value: 'Country' }, backendDOMNodeId: 20 },
            ],
          }
        }
        if (method === 'DOM.resolveNode') {
          return { object: { objectId: 'obj-20' } }
        }
        if (method === 'DOM.getBoxModel') {
          return { model: { content: [10, 10, 50, 10, 50, 50, 10, 50] } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.getAccessibilitySnapshot()

      await cdp.selectOption('@e1', 'US')

      expect(sentCommands).toContain('DOM.resolveNode')
      expect(sentCommands).toContain('Runtime.callFunctionOn')
    })
  })

  describe('drag', () => {
    it('dispatches pressed -> moved -> released with expected button state', async () => {
      const mouseEvents: any[] = []
      const wc = createMockWebContents(async (method, params) => {
        if (method === 'Input.dispatchMouseEvent') {
          mouseEvents.push(params)
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await cdp.drag(10, 20, 110, 20)

      expect(mouseEvents.length).toBeGreaterThan(2)
      expect(mouseEvents[0]).toMatchObject({
        type: 'mousePressed',
        x: 10,
        y: 20,
        button: 'left',
        buttons: 1,
      })

      const movedEvents = mouseEvents.filter((event) => event.type === 'mouseMoved')
      expect(movedEvents.length).toBeGreaterThan(0)
      for (const event of movedEvents) {
        expect(event.buttons).toBe(1)
      }

      const lastEvent = mouseEvents[mouseEvents.length - 1]
      expect(lastEvent).toMatchObject({
        type: 'mouseReleased',
        button: 'left',
        buttons: 0,
      })
    })

    it('attempts release even when a move event fails and rethrows original error', async () => {
      const mouseEvents: any[] = []
      let failedOnce = false
      const wc = createMockWebContents(async (method, params) => {
        if (method === 'Input.dispatchMouseEvent') {
          mouseEvents.push(params)
          if (params?.type === 'mouseMoved' && !failedOnce) {
            failedOnce = true
            throw new Error('move failed')
          }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      await expect(cdp.drag(0, 0, 100, 0)).rejects.toThrow('move failed')
      expect(mouseEvents.some((event) => event.type === 'mouseReleased')).toBe(true)
    })
  })

  describe('scrollBy', () => {
    it('scrolls the document and never reaches for a wheel when it moves', async () => {
      const commands: Array<{ method: string; params: any }> = []
      let metricsReads = 0
      const wc = createMockWebContents(async (method, params) => {
        commands.push({ method, params })
        if (method === 'Runtime.evaluate' && String(params?.expression).includes('window.scrollX')) {
          metricsReads++
          const y = metricsReads === 1 ? 0 : 400
          return { result: { value: JSON.stringify([0, y, 1000, 800]) } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      expect(await cdp.scrollBy(0, 400)).toEqual({ viaWheel: false, documentMoved: true })
      expect(commands.some((c) => c.method === 'Input.dispatchMouseEvent')).toBe(false)
    })

    it('hands the gesture to the middle of the viewport when the document cannot move', async () => {
      const commands: Array<{ method: string; params: any }> = []
      const wc = createMockWebContents(async (method, params) => {
        commands.push({ method, params })
        if (method === 'Runtime.evaluate' && String(params?.expression).includes('window.scrollX')) {
          return { result: { value: JSON.stringify([0, 0, 1000, 800]) } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      expect(await cdp.scrollBy(0, 400)).toEqual({ viaWheel: true, documentMoved: false })

      const wheel = commands.find((c) => c.method === 'Input.dispatchMouseEvent')
      expect(wheel?.params).toMatchObject({ type: 'mouseWheel', x: 500, y: 400, deltaX: 0, deltaY: 400 })
    })

    it('says the document moved when the wheel is what moved it', async () => {
      let metricsReads = 0
      const wc = createMockWebContents(async (method, params) => {
        if (method === 'Runtime.evaluate' && String(params?.expression).includes('window.scrollX')) {
          metricsReads++
          // 1: before, 2: after the script scroll (no movement), 3: after the wheel
          const y = metricsReads >= 3 ? 400 : 0
          return { result: { value: JSON.stringify([0, y, 1000, 800]) } }
        }
        return {}
      })

      const cdp = new BrowserCDP(wc as any)
      expect(await cdp.scrollBy(0, 400)).toEqual({ viaWheel: true, documentMoved: true })
    })
  })

  describe('detach', () => {
    it('detaches debugger', async () => {
      const wc = createMockWebContents()
      const cdp = new BrowserCDP(wc as any)

      // Attach first
      await cdp.getAccessibilitySnapshot()

      cdp.detach()
      expect(wc.debugger.detach).toHaveBeenCalled()
    })

    it('is safe to call when not attached', () => {
      const wc = createMockWebContents()
      const cdp = new BrowserCDP(wc as any)

      // Should not throw
      expect(() => cdp.detach()).not.toThrow()
    })
  })
})

describe('BrowserCDP — setFileInputFiles', () => {
  it('reports success when the files were set but the element has no box', async () => {
    const sent: string[] = []
    const wc = createMockWebContents(async (method: string) => {
      sent.push(method)
      if (method === 'Accessibility.getFullAXTree') {
        return {
          nodes: [
            { role: { value: 'button' }, name: { value: 'Attach' }, backendDOMNodeId: 7 },
          ],
        }
      }
      if (method === 'DOM.setFileInputFiles') return {}
      // A hidden input answers exactly this way — and the upload did happen.
      if (method === 'DOM.getBoxModel') throw new Error('Could not compute box model.')
      return {}
    })

    const cdp = new BrowserCDP(wc as any)
    await cdp.getAccessibilitySnapshot()

    const geometry = await cdp.setFileInputFiles('@e1', ['C:/tmp/a.bin'])

    expect(sent).toContain('DOM.setFileInputFiles')
    expect(geometry).toBeNull()
  })

  it('throws when the files themselves could not be set', async () => {
    const wc = createMockWebContents(async (method: string) => {
      if (method === 'Accessibility.getFullAXTree') {
        return { nodes: [{ role: { value: 'button' }, name: { value: 'Attach' }, backendDOMNodeId: 7 }] }
      }
      if (method === 'DOM.setFileInputFiles') throw new Error('Node is not a file input element')
      return {}
    })

    const cdp = new BrowserCDP(wc as any)
    await cdp.getAccessibilitySnapshot()

    await expect(cdp.setFileInputFiles('@e1', ['C:/tmp/a.bin'])).rejects.toThrow(
      'Failed to set files on @e1',
    )
  })

  it('targets a hidden input by selector, which has no ref at all', async () => {
    const sent: Array<{ method: string; params?: any }> = []
    const wc = createMockWebContents(async (method: string, params?: any) => {
      sent.push({ method, params })
      if (method === 'DOM.getDocument') return { root: { nodeId: 1 } }
      if (method === 'DOM.querySelector') return { nodeId: 99 }
      if (method === 'DOM.setFileInputFiles') return {}
      if (method === 'Runtime.evaluate') return { result: { value: null } }
      return {}
    })

    const cdp = new BrowserCDP(wc as any)
    const geometry = await cdp.setFileInputFilesBySelector('input.dz-hidden-input', ['C:/tmp/a.bin'])

    const set = sent.find((c) => c.method === 'DOM.setFileInputFiles')
    expect(set?.params).toEqual({ files: ['C:/tmp/a.bin'], nodeId: 99 })
    // The node came from the selector, not from a ref: no snapshot was needed.
    expect(sent.some((c) => c.method === 'Accessibility.getFullAXTree')).toBe(false)
    expect(geometry).toBeNull()
  })

  it('names the selector when nothing matches it', async () => {
    const wc = createMockWebContents(async (method: string) => {
      if (method === 'DOM.getDocument') return { root: { nodeId: 1 } }
      if (method === 'DOM.querySelector') return { nodeId: 0 }
      return {}
    })

    const cdp = new BrowserCDP(wc as any)
    await expect(
      cdp.setFileInputFilesBySelector('input[type=file]', ['C:/tmp/a.bin']),
    ).rejects.toThrow('No element matches "input[type=file]"')
  })
})

describe('BrowserCDP — dropFilesAt', () => {
  it('sends dragEnter → dragOver → drop with the paths, so Chromium builds DataTransfer.files', async () => {
    const sent: Array<{ method: string; params?: any }> = []
    const wc = createMockWebContents(async (method: string, params?: any) => {
      sent.push({ method, params })
      return {}
    })

    const cdp = new BrowserCDP(wc as any)
    await cdp.dropFilesAt(120, 80, ['C:/tmp/a.pdf'])

    const drags = sent.filter((c) => c.method === 'Input.dispatchDragEvent')
    expect(drags.map((c) => c.params.type)).toEqual(['dragEnter', 'dragOver', 'drop'])
    expect(drags[0]!.params.data.files).toEqual(['C:/tmp/a.pdf'])
    expect(drags[0]!.params).toMatchObject({ x: 120, y: 80 })
  })
})
