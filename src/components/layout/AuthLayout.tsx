import { useEffect, useState, type ReactNode } from 'react'
import logo from '../../assets/pocch-logo-dark.png'
import authPanel from '../../assets/auth-panel.jpg'
import { cn } from '../../lib/cn'

const slides = [
  {
    title: 'Every meal tracked.\nEvery payment clear.',
    body: 'Run kitchens, staff wallets, and finance from one place.',
  },
  {
    title: 'Staff discounts\nyou can trust.',
    body: 'Set daily limits, packs, and grants — with a full activity history.',
  },
  {
    title: 'From counter\nto cash-up.',
    body: 'Cash, card, and online payments stay reconciled in one view.',
  },
]

export function AuthLayout({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const [slide, setSlide] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => {
      setSlide((current) => (current + 1) % slides.length)
    }, 5200)
    return () => window.clearInterval(id)
  }, [])

  const active = slides[slide]

  return (
    <div
      className={cn(
        'flex min-h-svh items-center justify-center bg-auth-shell p-4 sm:p-6 lg:p-8',
        className,
      )}
    >
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-auth-panel shadow-md lg:min-h-[38rem] lg:grid-cols-2">
        {/* Brand panel */}
        <aside className="relative hidden overflow-hidden p-8 text-auth-text lg:flex lg:flex-col">
          <img
            src={authPanel}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover animate-fade"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(165deg,color-mix(in_srgb,var(--brand)_42%,transparent)_0%,color-mix(in_srgb,#0a0a0a_55%,transparent)_42%,#0a0a0a_100%)]"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--brand-soft)_35%,transparent),transparent_55%)]"
          />

          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-start justify-between gap-4">
              <img
                src={logo}
                alt="Pocch"
                className="h-10 w-auto object-contain object-left animate-fade"
              />
            </div>

            <div className="mt-auto max-w-md pb-1">
              <h2
                key={slide}
                className="font-display text-[2.35rem] leading-[1.12] tracking-tight text-balance whitespace-pre-line animate-rise"
              >
                {active.title}
              </h2>
              <p
                key={`body-${slide}`}
                className="mt-4 text-sm leading-relaxed text-white/75 animate-rise animate-delay-1"
              >
                {active.body}
              </p>

              <div className="mt-8 flex items-center gap-2" role="tablist" aria-label="Highlights">
                {slides.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    role="tab"
                    aria-selected={index === slide}
                    aria-label={`Slide ${index + 1}`}
                    onClick={() => setSlide(index)}
                    className={cn(
                      'h-1 rounded-full transition-all duration-500',
                      index === slide
                        ? 'w-8 bg-white'
                        : 'w-4 bg-white/35 hover:bg-white/55',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Form panel */}
        <section className="relative flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-12">
          <div className="mb-8 flex justify-center lg:hidden">
            <img
              src={logo}
              alt="Pocch"
              className="h-10 w-auto object-contain"
            />
          </div>
          {children}
        </section>
      </div>
    </div>
  )
}
