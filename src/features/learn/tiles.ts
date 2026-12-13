import type { CSSProperties } from 'react'
import { tileBackground, type TileName } from '../../domain/learn.ts'

/** Style for a .glass-tile in one of the tile colours. */
export function tileStyle(name: TileName): CSSProperties {
  return { '--tile': tileBackground(name) } as CSSProperties
}
