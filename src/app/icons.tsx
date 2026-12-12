// Custom icons drawn in Lucide's style (24px grid).

type IconProps = { size?: number; strokeWidth?: number; className?: string }

/** A 3×3 matrix with the last cell missing, as in the matrix puzzles. */
export function ThinkIcon({ size = 24, strokeWidth = 2, className }: IconProps) {
  // Heavier strokes (the active tab) get slightly larger cells, so the icon reads as "bolder".
  const cell = strokeWidth > 2 ? 5 : 4.5
  const offset = (7 - cell) / 2
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={1.75 + offset + (i % 3) * 7} y={1.75 + offset + Math.floor(i / 3) * 7} width={cell} height={cell} rx="1.2" />
      ))}
    </svg>
  )
}
