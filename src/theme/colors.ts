import { useColorScheme, vars } from 'nativewind'

export type ThemePalette = {
  background: string
  surface: string
  primary: string
  primaryForeground: string
  primarySoft: string
  foreground: string
  muted: string
  border: string
  success: string
  warning: string
  destructive: string
}

export const LIGHT_COLORS: ThemePalette = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  primary: '#2563EB',
  primaryForeground: '#FFFFFF',
  primarySoft: '#EFF6FF',
  foreground: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  warning: '#D97706',
  destructive: '#DC2626',
}

export const DARK_COLORS: ThemePalette = {
  background: '#09090B',
  surface: '#18181B',
  primary: '#60A5FA',
  primaryForeground: '#09090B',
  primarySoft: '#27272A',
  foreground: '#FAFAFA',
  muted: '#A1A1AA',
  border: '#3F3F46',
  success: '#4ADE80',
  warning: '#FBBF24',
  destructive: '#F87171',
}

function hexToRgbChannels(hex: string): string {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `${r} ${g} ${b}`
}

function buildThemeVarMap(palette: ThemePalette): Record<string, string> {
  return {
    '--color-background': hexToRgbChannels(palette.background),
    '--color-surface': hexToRgbChannels(palette.surface),
    '--color-primary': hexToRgbChannels(palette.primary),
    '--color-primary-foreground': hexToRgbChannels(palette.primaryForeground),
    '--color-primary-soft': hexToRgbChannels(palette.primarySoft),
    '--color-foreground': hexToRgbChannels(palette.foreground),
    '--color-muted': hexToRgbChannels(palette.muted),
    '--color-border': hexToRgbChannels(palette.border),
    '--color-success': hexToRgbChannels(palette.success),
    '--color-warning': hexToRgbChannels(palette.warning),
    '--color-destructive': hexToRgbChannels(palette.destructive),
  }
}

export const LIGHT_THEME_VARS = vars(buildThemeVarMap(LIGHT_COLORS))
export const DARK_THEME_VARS = vars(buildThemeVarMap(DARK_COLORS))

export function getThemeColors(scheme: 'light' | 'dark' | undefined): ThemePalette {
  return scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS
}

export function useThemeColors(): ThemePalette {
  const { colorScheme } = useColorScheme()
  return getThemeColors(colorScheme)
}
