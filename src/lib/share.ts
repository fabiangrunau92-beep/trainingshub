import { Capacitor } from '@capacitor/core'
import { toPng } from 'html-to-image'

/** Element als PNG teilen: nativ über Share-Plugin, im Browser Web-Share oder Download */
export async function shareElement(el: HTMLElement, fileName: string, opt: { transparent?: boolean; ratio?: number } = {}): Promise<'shared' | 'downloaded'> {
  const dataUrl = await toPng(el, { backgroundColor: opt.transparent ? undefined : getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim(), pixelRatio: opt.ratio ?? 2, cacheBust: true })
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: fileName, data: dataUrl.split(',')[1], directory: Directory.Cache })
    await Share.share({ files: [uri], title: 'Fitness Hub' })
    return 'shared'
  }
  const blob = await (await fetch(dataUrl)).blob()
  const file = new File([blob], fileName, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'Fitness Hub' })
    return 'shared'
  }
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = fileName
  a.click()
  return 'downloaded'
}
