export const PAGE_SIZE_OPTIONS = [8, 12, 16, 20, 24]
export const CARD_GRID_GAP = 'gap-5'

const LAYOUTS = {
  8: { columns: 3, gridClass: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3', previewHeight: 'h-40', padding: 'p-5' },
  12: { columns: 4, gridClass: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4', previewHeight: 'h-24', padding: 'p-5' },
  16: { columns: 5, gridClass: 'grid-cols-2 md:grid-cols-4 xl:grid-cols-5', previewHeight: 'h-20', padding: 'p-3' },
  20: { columns: 5, gridClass: 'grid-cols-2 md:grid-cols-4 xl:grid-cols-5', previewHeight: 'h-16', padding: 'p-3' },
  24: { columns: 6, gridClass: 'grid-cols-3 md:grid-cols-4 xl:grid-cols-6', previewHeight: 'h-16', padding: 'p-3' },
}

export function pageLayoutFor(perPage) {
  return LAYOUTS[perPage] || LAYOUTS[12]
}
