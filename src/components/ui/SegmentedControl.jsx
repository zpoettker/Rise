import { useLayoutEffect, useRef, useState } from 'react'

// Pill-shaped radio group. Options are { value, label }, plus optionally
// `icon` (shown instead of the label, which becomes its accessible name and
// tooltip).
//
// The coloured pill slides from option to option. Besides clicking, you can
// press and slide across the options: the pill follows the pointer, and the
// option under it is picked when you let go (so the page only changes once).
// `themed` (the tracker tabs) tints the pill with the colour of the option
// it's on, via that option's [data-tracker] accent scale. `compact` makes it
// fill its share of the row on phones, with bigger buttons (the tabs and
// range share one row there; `className` sets the share).
export function SegmentedControl({
  options,
  value,
  onChange,
  label,
  themed = false,
  compact = false,
  className = '',
}) {
  const groupRef = useRef(null)
  const pillRef = useRef(null)
  const dragging = useRef(false)
  const [preview, setPreview] = useState(null) // the option under the pointer while pressing
  const shown = preview ?? value

  // move the pill onto the selected option (and keep it there if the
  // options change size, e.g. once the font loads). Written straight to the
  // DOM so it can glide with a CSS transition.
  useLayoutEffect(() => {
    const group = groupRef.current
    const pill = pillRef.current
    const place = () => {
      const button = group.querySelector('[data-shown="true"]')
      if (!button) return
      pill.style.left = `${button.offsetLeft}px`
      pill.style.width = `${button.offsetWidth}px`
    }
    place()
    // no glide on the very first placement
    const raf = requestAnimationFrame(() => pill.classList.add('transition-all'))
    const observer = new ResizeObserver(place)
    observer.observe(group)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [shown])

  // the option under the pointer's x position, if any
  const optionAt = (x) => {
    const buttons = [...groupRef.current.querySelectorAll('[role="radio"]')]
    const hit = buttons.find((b) => {
      const r = b.getBoundingClientRect()
      return x >= r.left && x <= r.right
    })
    return hit && options[buttons.indexOf(hit)]
  }

  const follow = (x) => {
    const option = optionAt(x)
    if (option) setPreview(option.value)
  }
  const release = () => {
    if (!dragging.current) return
    dragging.current = false
    if (preview != null && preview !== value) onChange(preview)
    setPreview(null)
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        follow(e.clientX)
      }}
      onPointerMove={(e) => dragging.current && follow(e.clientX)}
      onPointerUp={release}
      onPointerCancel={() => {
        dragging.current = false
        setPreview(null)
      }}
      className={`relative inline-flex touch-pan-y rounded-full border border-line bg-white/60 p-1 select-none ${
        compact ? 'max-sm:flex' : ''
      } ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        data-tracker={themed ? shown : undefined}
        className="absolute inset-y-1 rounded-full bg-accent-400 shadow-soft duration-300 ease-[cubic-bezier(0.3,1.2,0.5,1)]"
      />
      {options.map((option) => {
        const selected = option.value === value
        const lit = option.value === shown // under the pill (white text)
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-shown={lit}
            aria-label={Icon ? option.label : undefined}
            title={Icon ? option.label : undefined}
            // pointer presses are handled on release above; this is the keyboard
            onClick={() => option.value !== value && onChange(option.value)}
            className={`relative flex items-center rounded-full py-1.5 text-sm font-bold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500 ${
              compact ? 'max-sm:flex-1 max-sm:justify-center max-sm:px-0 max-sm:py-2' : ''
            } ${Icon ? 'px-3' : 'px-3.5'} ${lit ? 'text-white' : 'text-ink-soft hover:text-ink'}`}
          >
            {Icon ? (
              <Icon className={compact ? 'size-5 max-sm:size-[22px]' : 'size-5'} />
            ) : (
              option.label
            )}
          </button>
        )
      })}
    </div>
  )
}
