import {
  type EvenAppBridge,
  type EvenHubEvent,
  CreateStartUpPageContainer,
  ListContainerProperty,
  ListItemContainerProperty,
  OsEventTypeList,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk'
import type { GlassesState, GlassesViewModel } from './GlassesViewModel'

type Page = Partial<CreateStartUpPageContainer>

// View: renders GlassesState with SDK containers and maps touch input to ViewModel actions.
export function bindGlassesView(bridge: EvenAppBridge, vm: GlassesViewModel) {
  let started = false
  let shownKey = ''
  let queue = Promise.resolve()

  // Serialize SDK calls: rebuilds must not interleave.
  const run = (fn: () => Promise<unknown>) => { queue = queue.then(fn).then(() => {}, e => console.error(e)) }

  async function show(p: Page) {
    if (!started) {
      started = true
      const r = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(p))
      if (r !== 0) console.error('createStartUpPageContainer failed:', r)
    } else if (!(await bridge.rebuildPageContainer(new RebuildPageContainer(p)))) {
      console.error('rebuildPageContainer failed')
    }
  }

  const fullText = (name: string, content: string) => new TextContainerProperty({
    xPosition: 0, yPosition: 0, width: 576, height: 288,
    borderWidth: 0, paddingLength: 6,
    containerID: 1, containerName: name, content, isEventCapture: 1,
  })

  const listPage = (header: string, items: string[]): Page => ({
    containerTotalNum: 2,
    textObject: [new TextContainerProperty({
      xPosition: 0, yPosition: 0, width: 576, height: 40,
      borderWidth: 0, paddingLength: 6,
      containerID: 1, containerName: 'header', content: header, textColor: 3, isEventCapture: 0,
    })],
    listObject: [new ListContainerProperty({
      xPosition: 0, yPosition: 40, width: 576, height: 248,
      borderWidth: 0, paddingLength: 4,
      containerID: 2, containerName: 'sessions', isEventCapture: 1,
      itemContainer: new ListItemContainerProperty({
        itemCount: items.length, itemWidth: 560, isItemSelectBorderEn: 1, itemName: items,
      }),
    })],
  })

  function render(s: GlassesState) {
    if (s.page === 'detail') {
      // Same layout: update in place (flicker-free) instead of rebuilding.
      if (shownKey === 'detail') {
        run(() => bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: 'detail', content: s.text })))
      } else {
        shownKey = 'detail'
        run(() => show({ containerTotalNum: 1, textObject: [fullText('detail', s.text)] }))
      }
      return
    }
    // Lists can't be updated in place: rebuild only when what's shown actually changed.
    const key = s.page === 'list' ? `list:${s.header}\n${s.items.join('\n')}` : `${s.page}:${s.text}`
    if (key === shownKey) return
    shownKey = key
    run(() => show(s.page === 'list' ? listPage(s.header, s.items) : { containerTotalNum: 1, textObject: [fullText(s.page, s.text)] }))
  }

  bridge.onEvenHubEvent((e: EvenHubEvent) => {
    // Long press always arrives on sysEvent, whichever container captures input.
    const sys = e.sysEvent?.eventType
    if (sys === OsEventTypeList.LONG_PRESS_EVENT) return void vm.holdStart()
    if (sys === OsEventTypeList.LONG_PRESS_RELEASE_EVENT) return void vm.holdEnd()

    const list = e.listEvent
    const text = e.textEvent
    // Lists may report double-tap only on sysEvent.
    const type = list?.eventType ?? text?.eventType ?? (sys === OsEventTypeList.DOUBLE_CLICK_EVENT ? sys : null)
    const isClick = type === OsEventTypeList.CLICK_EVENT || (type === undefined && (list || text))

    const isDouble = type === OsEventTypeList.DOUBLE_CLICK_EVENT
    if ((isClick || isDouble) && vm.answer(!isDouble)) return // approval page: tap allow, double-tap deny
    if (isDouble) vm.back()
    else if (list && isClick) vm.open(list.currentSelectItemIndex ?? 0) // index 0 may arrive as undefined
  })

  vm.subscribe(render) // first render creates the startup page exactly once
}
