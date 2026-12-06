export function slugifyHeading(value: string): string
export function anchorKey(fragment: string): string
export function headingIds(headings: Array<string | { text: string; id?: string }>): string[]
export function resolveAnchor(fragment: string, ids: string[]): string | null
