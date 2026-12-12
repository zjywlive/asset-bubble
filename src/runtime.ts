// A static build can live under any URL prefix. Keep demo state in memory,
// even when other projects under the same origin already use localStorage.
export const demoBuild = import.meta.env?.MODE === 'demo'
// Defined only by scripts/portable.mjs for the standalone HTML artifact.
declare const __PORTABLE_SVGS__: Record<string, string>
export const portable = typeof __PORTABLE_SVGS__ !== 'undefined'
export function assetUrl(path: string) {
  return portable ? __PORTABLE_SVGS__[path] : (import.meta.env?.BASE_URL ?? '/') + path
}
export function readLocal(key: string) {
  return demoBuild ? null : localStorage.getItem(key)
}
export function writeLocal(key: string, value: string) {
  if (!demoBuild) localStorage.setItem(key, value)
}
