// Composition root: build Model -> ViewModels -> Views and wire them together.
import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'
import { createStorage } from './core/storage'
import { scanPairing } from './core/pairing'
import { createRecorder } from './core/recorder'
import { RelayViewModel } from './core/RelayViewModel'
import { PhoneViewModel } from './phone/PhoneViewModel'
import { GlassesViewModel } from '../glasses/GlassesViewModel'
import { bindPhoneView } from './phone/PhoneView'
import { bindGlassesView } from '../glasses/GlassesView'

const bridge = await waitForEvenAppBridge()
const storage = createStorage(bridge)

const saved = await storage.load()
const relay = new RelayViewModel(storage, __RELAY_URL__, saved)
const recorder = createRecorder(bridge)
const phone = new PhoneViewModel(relay, () => scanPairing(bridge), recorder, storage, saved.sttEnabled)
const glasses = new GlassesViewModel(relay, () => bridge.shutDownPageContainer(1), recorder)

bindGlassesView(bridge, glasses)
bindPhoneView(document.querySelector<HTMLElement>('#app')!, phone)
relay.start()
