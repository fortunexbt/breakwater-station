export function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error('Missing game resource')
  return value
}
export const $ = (id: string) => required(document.getElementById(id))
export const canvas = required(document.querySelector('canvas'))
