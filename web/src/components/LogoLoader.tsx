import { useId } from 'react'

type Variant = 'sunrise' | 'shimmer'

const REAR = 'M617 306 L648 317 Q679 328 666 352 L603 472 Q595 489 574 489 L417 489 L530 476 Q553 474 566 445 Z'
const SKY = 'M370 117 L610 192 Q642 202 632 234 L560 431 Q549 461 522 465 L269 418 Q247 414 252 392 Z'
const LETTER = 'M243 57 L369 66 Q377 66 373 74 L246 385 Q234 411 268 419 L360 345 Q373 335 387 347 L460 416 L493 390 Q504 382 514 392 L559 432 Q548 464 518 471 L136 490 Q92 490 100 446 L205 84 Q215 58 243 57 Z'
const PEAK_A = 'M377 342 L460 416 L493 390 L501 469 L378 420 Z'
const PEAK_B = 'M505 387 L559 432 Q548 464 518 471 L478 471 L460 416 Z'
const PEAK_C = 'M377 342 L373 386 L460 416 L495 468 L377 420 Z'

/** 品牌加载动效：sunrise 用于首屏/大图，shimmer 用于列表内联 */
export function LogoLoader({
  size = 40, variant = 'sunrise', label,
}: {
  size?: number
  variant?: Variant
  label?: string
}) {
  const uid = useId().replace(/:/g, '')
  const gid = (n: string) => `ll-${uid}-${n}`
  return (
    <span className="logo-loader" data-variant={variant} style={{ width: size, height: size }} role="img" aria-label={label ?? '载入中'}>
      <svg viewBox="56 -51 656 656">
        <defs>
          <linearGradient id={gid('rear')} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#EEE2FF" /><stop offset="1" stopColor="#BDB0F6" />
          </linearGradient>
          <linearGradient id={gid('sky')} x1=".25" y1="0" x2=".48" y2="1">
            <stop stopColor="#8588E6" /><stop offset=".45" stopColor="#AEA0E8" />
            <stop offset=".76" stopColor="#F4C9D1" /><stop offset="1" stopColor="#FFF0D8" />
          </linearGradient>
          <linearGradient id={gid('letter')} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#3C407A" /><stop offset="1" stopColor="#62558F" />
          </linearGradient>
          <linearGradient id={gid('peak')} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#66619D" /><stop offset="1" stopColor="#A38BC1" />
          </linearGradient>
          <linearGradient id={gid('glint')} x1="-0.6" y1="0" x2="1.6" y2="0">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".95" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
            {variant === 'shimmer' ? (
              <>
                <animate attributeName="x1" values="-0.9;1.9" dur="1.6s" repeatCount="indefinite" />
                <animate attributeName="x2" values="0.1;2.9" dur="1.6s" repeatCount="indefinite" />
              </>
            ) : null}
          </linearGradient>
          <clipPath id={gid('sil')}><path d={LETTER} /></clipPath>
        </defs>

        <g className="ll-rear"><path d={REAR} fill={`url(#${gid('rear')})`} /></g>
        <g className="ll-sky"><path d={SKY} fill={`url(#${gid('sky')})`} /></g>
        <g className="ll-sun"><circle cx="518" cy="247" r="40" fill="#FFF1DC" /></g>
        <g className="ll-letter"><path d={LETTER} fill={`url(#${gid('letter')})`} /></g>
        <g clipPath={`url(#${gid('sil')})`}>
          <path d={PEAK_A} fill={`url(#${gid('peak')})`} />
          <path d={PEAK_B} fill="#8A76B4" opacity=".75" />
          <path d={PEAK_C} fill="#A28AC4" opacity=".33" />
        </g>

        {variant === 'shimmer' ? (
          <g className="ll-glint">
            <path d={REAR} fill={`url(#${gid('glint')})`} />
            <path d={SKY} fill={`url(#${gid('glint')})`} />
            <circle cx="518" cy="247" r="40" fill={`url(#${gid('glint')})`} />
            <path d={LETTER} fill={`url(#${gid('glint')})`} />
          </g>
        ) : null}
      </svg>
    </span>
  )
}
