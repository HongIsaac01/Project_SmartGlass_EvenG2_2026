import {
  type EvenAppBridge,
  type EvenHubEvent,
  CreateStartUpPageContainer,
  EventSourceType,
  OsEventTypeList,
  TextContainerProperty,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk'
import type { Gesture, GlassesState, GlassesViewModel, Side } from './GlassesViewModel'

const NAME = 'main'
const GESTURE: Partial<Record<number, Gesture>> = {
  [OsEventTypeList.CLICK_EVENT]: 'tap',
  [OsEventTypeList.DOUBLE_CLICK_EVENT]: 'double',
  [OsEventTypeList.SCROLL_TOP_EVENT]: 'up',
  [OsEventTypeList.SCROLL_BOTTOM_EVENT]: 'down',
  [OsEventTypeList.LONG_PRESS_EVENT]: 'hold',
  [OsEventTypeList.LONG_PRESS_RELEASE_EVENT]: 'release',
}
const sideOf = (src?: EventSourceType): Side =>
  src === EventSourceType.TOUCH_EVENT_FROM_GLASSES_L ? 'L'
    : src === EventSourceType.TOUCH_EVENT_FROM_GLASSES_R || src === EventSourceType.TOUCH_EVENT_FROM_RING ? 'R' : undefined

// View: one full-screen text container updated in place; maps temple input to ViewModel gestures.
export function bindGlassesView(bridge: EvenAppBridge, vm: GlassesViewModel) {
  let started = false
  let shown = ''
  let queue = Promise.resolve()
  let lastSys = { g: '', at: 0 }
  let pendingText = 0

  // Serialize SDK calls so updates never interleave.
  const run = (fn: () => Promise<unknown>) => { queue = queue.then(fn).then(() => {}, e => console.error(e)) }

  function render(s: GlassesState) {
    if (s.text === shown) return
    shown = s.text
    if (started) {
      return run(() => bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: NAME, content: s.text })))
    }
    started = true
    run(async () => {
      const r = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
        containerTotalNum: 1,
        textObject: [new TextContainerProperty({
          xPosition: 0, yPosition: 0, width: 576, height: 288,
          borderWidth: 0, paddingLength: 6,
          containerID: 1, containerName: NAME, content: s.text, isEventCapture: 1,
        })],
      }))
      if (r !== 0) console.error('createStartUpPageContainer failed:', r)
    })
  }

  bridge.onEvenHubEvent((e: EvenHubEvent) => {
    // sysEvent says which temple (left/right) was used; textEvent does not.
    // The same press can arrive on both: textEvent waits briefly and yields to a matching sysEvent.
    const sys = e.sysEvent
    const sg = sys?.eventType !== undefined ? GESTURE[sys.eventType] : undefined
    if (sg) {
      clearTimeout(pendingText)
      lastSys = { g: sg, at: Date.now() }
      return vm.input(sg, sideOf(sys!.eventSource))
    }
    const text = e.textEvent
    const tg = text ? GESTURE[text.eventType ?? OsEventTypeList.CLICK_EVENT] : undefined // CLICK (0) may arrive as undefined
    if (!tg || (tg === lastSys.g && Date.now() - lastSys.at < 300)) return
    clearTimeout(pendingText)
    pendingText = window.setTimeout(() => vm.input(tg, undefined), 80)
  })

  vm.subscribe(render) // first render creates the startup page exactly once
}
