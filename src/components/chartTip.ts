import { colors } from '../theme/tokens'

/** kompakter Tooltip, oben fixiert, damit er das Diagramm nicht verdeckt */
export const TIP = {
  position: { y: -4 },
  offset: 8,
  cursor: { stroke: colors.label, strokeWidth: 1, strokeDasharray: '3 3' },
  wrapperStyle: { zIndex: 5, pointerEvents: 'none' as const },
  contentStyle: { background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 8, fontSize: 12, padding: '4px 8px', lineHeight: 1.35, boxShadow: '0 6px 18px -6px rgba(0, 0, 0, 0.45)' },
  labelStyle: { color: colors.label, fontSize: 11, marginBottom: 0 },
  itemStyle: { padding: 0, color: colors.text },
  separator: ' ',
}
export const BAR_TIP = { ...TIP, cursor: { fill: colors.line, opacity: 0.5 } }
