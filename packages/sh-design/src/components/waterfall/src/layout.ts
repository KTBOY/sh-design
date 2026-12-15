import type { WaterfallItemData, WaterfallItemRect, WaterfallProps } from './waterfall'

type HeightOptions = Pick<
  WaterfallProps,
  'layout' | 'gridRatio' | 'extraHeight' | 'widthKey' | 'heightKey' | 'ratios'
>

const DEFAULT_RATIOS = [1]

export function createCellHeight(
  { layout, gridRatio, extraHeight, widthKey, heightKey, ratios }: HeightOptions,
  colWidth: number
) {
  if (layout === 'grid') {
    const height = Math.round(colWidth * gridRatio) + extraHeight
    return () => height
  }
  const pool = ratios.length ? ratios : DEFAULT_RATIOS
  const fallback = pool.map((ratio) => Math.round(colWidth * ratio) + extraHeight)
  return (item: WaterfallItemData | undefined, index: number) => {
    if (item && typeof item === 'object') {
      const width = Number(item[widthKey])
      const height = Number(item[heightKey])
      if (width > 0 && height > 0) return Math.round((colWidth * height) / width) + extraHeight
    }
    return fallback[index % fallback.length]
  }
}

export function layoutItems(
  items: WaterfallItemData[],
  from: number,
  options: HeightOptions & Pick<WaterfallProps, 'gap'>,
  colWidth: number,
  buckets: WaterfallItemRect[][],
  colHeights: number[]
) {
  if (colWidth <= 0) return 0

  const { layout, gap } = options
  const columns = buckets.length
  const grid = layout === 'grid'
  const heightOf = createCellHeight(options, colWidth)
  const step = colWidth + gap
  const length = items.length
  for (let index = from; index < length; index++) {
    const height = heightOf(grid ? undefined : items[index], index)
    let column = 0
    let y: number
    if (grid) {
      column = index % columns
      y = Math.floor(index / columns) * (height + gap)
    } else {
      // Equal heights preserve the earliest column.
      for (let c = 1; c < columns; c++) {
        if (colHeights[c] < colHeights[column]) column = c
      }
      y = colHeights[column]
    }
    buckets[column].push({ index, x: column * step, y, width: colWidth, height })
    colHeights[column] = y + height + gap
  }
  let max = 0
  for (const height of colHeights) max = Math.max(max, height)
  return Math.max(0, max - gap)
}

export function collectViewportRects(
  buckets: WaterfallItemRect[][],
  start: number,
  end: number,
  previous: WaterfallItemRect[]
) {
  let out = previous
  let count = 0
  for (const bucket of buckets) {
    let lo = 0
    let hi = bucket.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      const { y, height } = bucket[mid]
      if (y + height > start) hi = mid
      else lo = mid + 1
    }
    for (let index = lo; index < bucket.length; index++) {
      const rect = bucket[index]
      if (rect.y >= end) break
      if (out === previous && rect !== previous[count]) out = previous.slice(0, count)
      if (out !== previous) out.push(rect)
      count++
    }
  }
  return out.length === count ? out : out.slice(0, count)
}
