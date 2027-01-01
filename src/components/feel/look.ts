import { colors } from '../../theme/tokens'
import type { FeelId } from '../../utils/feelModel'

/** lesbare Töne für Schrift */
export const FEEL_COLOR: Record<FeelId, string> = { power: colors.strain2, good: colors.recGreen, normal: colors.text, tired: colors.recYellow, exhausted: colors.recRed, stressed: colors.violet }
/** leuchtende Töne für Flächen und Punkte */
export const FEEL_FILL: Record<FeelId, string> = { power: 'var(--g-strain-2)', good: 'var(--g-green)', normal: 'var(--color-label)', tired: 'var(--g-yellow)', exhausted: 'var(--g-red)', stressed: colors.violet }
/** Antworten 0 bis 3: keine Beschwerde bis stark */
export const LEVEL_FILL = ['var(--g-green)', 'var(--g-yellow)', `color-mix(in oklab, var(--g-yellow), var(--g-red))`, 'var(--g-red)']
