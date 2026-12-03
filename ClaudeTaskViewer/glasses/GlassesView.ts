import {
  type EvenAppBridge,
  type EvenHubEvent,
  CreateStartUpPageContainer,
  ListContainerProperty,
  ListItemContainerProperty,
  RebuildPageContainer,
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
// On real G2 hardware the reported temple is mirrored (user-tested: GLASSES_L arrives from the right temple).
const sideOf = (src?: EventSourceType): Side =>
  src === EventSourceType.TOUCH_EVENT_FROM_GLASSES_R ? 'L'
    : src === EventSourceType.TOUCH_EVENT_FROM_GLASSES_L || src === EventSourceType.TOUCH_EVENT_FROM_RING ? 'R' : undefined

// View: one full-screen text container updated in place; maps temple input to ViewModel gestures.
export function bindGlassesView(bridge: EvenAppBridge, vm: GlassesViewModel) {
  let started = false
  let shown = ''
  let queue = Promise.resolve()

  // Serialize SDK calls so updates never interleave.
  const run = (fn: () => Promise<unknown>) => { queue = queue.then(fn).then(() => {}, e => console.error(e)) }

  const textPage = (content: string) => ({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({
      xPosition: 0, yPosition: 0, width: 576, height: 288,
      borderWidth: 0, paddingLength: 6,
      containerID: 1, containerName: NAME, content, isEventCapture: 1,
    })],
  })
  // Native list: the firmware moves the highlight on swipe and reports the row on tap.
  const listPage = (header: string, items: string[], tall = false) => ({
    containerTotalNum: 2,
    textObject: [new TextContainerProperty({
      xPosition: 0, yPosition: 0, width: 576, height: tall ? 200 : 40,
      borderWidth: 0, paddingLength: 6,
      containerID: 1, containerName: 'header', content: header, textColor: tall ? 4 : 3, isEventCapture: 0,
    })],
    listObject: [new ListContainerProperty({
      xPosition: 0, yPosition: tall ? 200 : 40, width: 576, height: tall ? 88 : 248,
      borderWidth: 0, paddingLength: 4,
      containerID: 2, containerName: 'sessions', isEventCapture: 1,
      itemContainer: new ListItemContainerProperty({ itemCount: items.length, itemWidth: 560, isItemSelectBorderEn: 1, itemName: items }),
    })],
  })
  const show = (page: ReturnType<typeof textPage> | ReturnType<typeof listPage>) => run(async () => {
    if (!started) {
      started = true
      const r = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page))
      if (r !== 0) console.error('createStartUpPageContainer failed:', r)
    } else if (!await bridge.rebuildPageContainer(new RebuildPageContainer(page))) console.error('rebuildPageContainer failed')
  })

  let shownList = false
  function render(s: GlassesState) {
    const key = s.items ? `${s.text}\n${s.items.join('\n')}` : s.text
    if (key === shown) return
    shown = key
    if (s.items) { shownList = true; return show(listPage(s.text, s.items, s.tall)) } // lists can't update in place
    if (!started || shownList) {
      // Rebuild with a placeholder (its limit is low and Korean text is 3 bytes/char), then fill in place (2,000 limit).
      shownList = false
      show(textPage(' '))
    }
    run(() => bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: NAME, content: s.text })))
  }

  // The same press can arrive twice: on sysEvent (knows left/right) and on textEvent/listEvent
  // (knows the list row). Hold each briefly and merge them into one input.
  let held: { g: Gesture; side: Side; index?: number } | null = null
  let timer = 0
  const flush = () => { if (held) vm.input(held.g, held.side, held.index); held = null }
  bridge.onEvenHubEvent((e: EvenHubEvent) => {
    const sys = e.sysEvent
    const sg = sys?.eventType !== undefined ? GESTURE[sys.eventType] : undefined
    if (sg === 'hold' || sg === 'release') return vm.input(sg, sideOf(sys!.eventSource)) // never duplicated, no delay
    const ev = e.listEvent ?? e.textEvent
    const g = sg ?? (ev ? GESTURE[ev.eventType ?? OsEventTypeList.CLICK_EVENT] : undefined) // CLICK (0) may arrive as undefined
    if (!g) return
    const side = sg ? sideOf(sys!.eventSource) : undefined
    const index = e.listEvent ? e.listEvent.currentSelectItemIndex ?? 0 : undefined // row 0 may arrive as undefined
    if (held?.g === g) { held.side ??= side; held.index ??= index; return } // second half of the same press
    flush()
    held = { g, side, index }
    clearTimeout(timer)
    timer = window.setTimeout(flush, 120)
  })

  vm.subscribe(render) // first render creates the startup page exactly once
}
