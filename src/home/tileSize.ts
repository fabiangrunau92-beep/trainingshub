import { createContext, useContext } from 'react'
import type { WidgetSize } from '../store/homeStore'

/** Breite der Kachel, in der ein Baustein gerade steht; außerhalb der Startseite immer voll */
export const TileSize = createContext<WidgetSize>('full')
export const useTileSize = () => useContext(TileSize)
