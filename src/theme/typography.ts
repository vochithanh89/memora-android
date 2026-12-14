export const TYPOGRAPHY = {
  display: { fontSize: 30, fontWeight: '700', lineHeight: 36 },
  h1: { fontSize: 24, fontWeight: '700', lineHeight: 32 },
  h2: { fontSize: 20, fontWeight: '700', lineHeight: 28 },
  h3: { fontSize: 18, fontWeight: '600', lineHeight: 24 },
  bodyLarge: { fontSize: 16, fontWeight: '400', lineHeight: 24 },
  body: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  bodySmall: { fontSize: 12, fontWeight: '400', lineHeight: 16 },
  caption: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
  button: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
} as const

export const TYPOGRAPHY_CLASSES = {
  display: 'text-[30px] font-bold leading-9 text-foreground',
  h1: 'text-2xl font-bold leading-8 text-foreground',
  h2: 'text-xl font-bold leading-7 text-foreground',
  h3: 'text-lg font-semibold leading-6 text-foreground',
  bodyLarge: 'text-base leading-6 text-foreground',
  body: 'text-sm leading-5 text-foreground',
  bodySmall: 'text-xs leading-4 text-muted',
  caption: 'text-[11px] font-semibold leading-3.5 text-muted',
  button: 'text-[15px] font-semibold leading-5',
} as const
