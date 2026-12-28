import { FRAME_WEIGHT, framePoints, weightOf, wordmark } from '../creator/wordmark'

// A name set like the creator theme's messages, as an image that fits its place.
export function BrandMark({ name }: { name: string }): React.JSX.Element {
  const { letters, width, outer } = wordmark(name)
  const margin = (outer.width - width) / 2
  return (
    <svg className="brand-mark" viewBox={`${-margin} ${-margin} ${outer.width} ${outer.height}`} role="img" aria-label={name} fill="none" stroke="currentColor">
      <polyline points={framePoints(width).map((p) => p.join(',')).join(' ')} strokeWidth={FRAME_WEIGHT} />
      {letters.map(({ x, letter }) => (
        // A picture in the picture cuts the ends of slanted strokes level.
        <svg key={x} x={x} y={0} width={letter.width} height={100} viewBox={`0 0 ${letter.width} 100`}>
          <path d={letter.path} strokeWidth={weightOf(letter)} strokeMiterlimit={12} />
        </svg>
      ))}
    </svg>
  )
}
