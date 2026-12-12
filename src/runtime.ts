// A static build can live under any URL prefix. Keep demo state in memory,
// even when other projects under the same origin already use localStorage.
export const demoBuild = import.meta.env?.MODE === 'demo'
export const assetBase = import.meta.env?.BASE_URL ?? '/'
export function readLocal(key: string) {
  return demoBuild ? null : localStorage.getItem(key)
}
export function writeLocal(key: string, value: string) {
  if (!demoBuild) localStorage.setItem(key, value)
}
