import { colors } from '../theme/tokens'

/** kompakter Tooltip, oben fixiert, damit er das Diagramm nicht verdeckt */
export const TIP = {
  position: { y: -4 },
  offset: 8,
  cursor: { stroke: colors.label, strokeWidth: 1, strokeDasharray: '3 3' },
  wrapperStyle: { zIndex: 5, pointerEvents: 'none' as const },
  contentStyle: { background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 8, fontSize: 11, padding: '2px 6px', lineHeight: 1.3 },
  labelStyle: { color: colors.label, fontSize: 11, marginBottom: 0 },
  itemStyle: { padding: 0, color: colors.text },
  separator: ' ',
}
export const BAR_TIP = { ...TIP, cursor: { fill: colors.line, opacity: 0.5 } }
