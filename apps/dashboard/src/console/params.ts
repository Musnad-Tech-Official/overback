export type Query = Record<string, string | string[] | undefined>
export type PageProps = { searchParams: Promise<Query> }
export function read(query: Query, key: string) {
  const value = query[key]
  return typeof value === 'string' ? value.trim() : ''
}
export function pageNumber(raw: string) {
  return /^[1-9]\d{0,3}$/.test(raw) ? Number(raw) : 1
}
