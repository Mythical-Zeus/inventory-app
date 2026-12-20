/** Bluetooth scales that use the standard Weight Scale profile (service 0x181D, Weight Measurement 0x2A9D).
 * Scales with their own private protocol (most kitchen and many bench scales) won't show up. */
export const WEIGHT_SERVICE = 0x181d
export const WEIGHT_MEASUREMENT = 0x2a9d

export interface ScaleReading { value: number; unit: 'kg' | 'lb' }

/** Weight Measurement: byte 0 flags (bit 0: 1 = pounds), then the weight as uint16 little-endian
 * in steps of 0.005 kg or 0.01 lb. 0xFFFF means "measurement unsuccessful". */
export function parseWeight(dv: DataView): ScaleReading | undefined {
  if (dv.byteLength < 3) return undefined
  const flags = dv.getUint8(0)
  const raw = dv.getUint16(1, true)
  if (raw === 0xffff) return undefined
  const lb = (flags & 1) === 1
  return lb ? { value: Math.round(raw * 0.01 * 100) / 100, unit: 'lb' } : { value: Math.round(raw * 0.005 * 1000) / 1000, unit: 'kg' }
}

// Just the parts of Web Bluetooth used here (TypeScript has no types for it).
interface Characteristic extends EventTarget { value?: DataView; startNotifications(): Promise<Characteristic> }
interface Device extends EventTarget { name?: string; gatt?: { connected: boolean; connect(): Promise<{ getPrimaryService(s: number): Promise<{ getCharacteristic(c: number): Promise<Characteristic> }> }>; disconnect(): void } }
type Bt = { requestDevice(o: { filters: { services: number[] }[] }): Promise<Device> }
const bt = () => (navigator as Navigator & { bluetooth?: Bt }).bluetooth

export const hasBluetooth = () => typeof navigator !== 'undefined' && !!bt()

/** Picks a scale (Chrome shows its device chooser) and calls onReading for every weight it sends. Returns a stop function. */
export async function connectScale(onReading: (r: ScaleReading) => void, onGone: () => void): Promise<{ name: string; stop: () => void }> {
  const b = bt()
  if (!b) throw new Error('This browser has no Bluetooth')
  const device = await b.requestDevice({ filters: [{ services: [WEIGHT_SERVICE] }] })
  const server = await device.gatt!.connect()
  const ch = await (await server.getPrimaryService(WEIGHT_SERVICE)).getCharacteristic(WEIGHT_MEASUREMENT)
  const onValue = () => { const r = ch.value && parseWeight(ch.value); if (r) onReading(r) }
  ch.addEventListener('characteristicvaluechanged', onValue)
  device.addEventListener('gattserverdisconnected', onGone)
  await ch.startNotifications()
  return {
    name: device.name || 'Scale',
    stop: () => {
      ch.removeEventListener('characteristicvaluechanged', onValue)
      device.removeEventListener('gattserverdisconnected', onGone)
      if (device.gatt?.connected) device.gatt.disconnect()
    },
  }
}
