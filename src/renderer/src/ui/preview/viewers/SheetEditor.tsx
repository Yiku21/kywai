// Editor de hojas de cálculo de la vista previa, con Univer (github.com/dream-num/univer, Apache-2.0): fórmulas,
// celdas combinadas, varias hojas, copiar y pegar como en Excel. Pesa: se carga solo al pulsar «Editar».
// Lo editado se guarda como copia junto al original (ver sheetEdit.ts: Univer no abre ni guarda Excel sin su parte de
// pago, así que la conversión es nuestra y los colores y formatos del original no pasan).
import { useEffect, useRef, useState } from 'react'
import { Check, LoaderCircle, Save, X } from 'lucide-react'
import { api } from '@/lib/api'
import { lang, t } from '@/lib/i18n'
import type { PreviewItem } from '@/lib/preview'
import { cx, errorText } from '../../common/util'
import u from '../../common/ui.module.css'
import { bookToUniver, copyName, readBookForEdit, saveFormatFor, toBase64, tooBigToEdit, univerToBook, writeBook, type UBook } from './sheetEdit'
import { ViewerBusy, ViewerFail } from './shared'
import '@univerjs/preset-sheets-core/lib/index.css'
import s from './viewers.module.css'

type FWorkbookLike = { save(): unknown }
type Loaded = { dispose(): void; workbook(): FWorkbookLike | null }

/** El idioma de Univer que corresponde al de kywai. */
async function univerLocale(): Promise<{ type: string; pack: Record<string, unknown> }> {
  const l = lang()
  // Univer no trae hindi: en hindi, la hoja sale en inglés.
  if (l === 'en' || l === 'hi') return { type: 'enUS', pack: (await import('@univerjs/preset-sheets-core/locales/en-US')).default }
  if (l === 'fr') return { type: 'frFR', pack: (await import('@univerjs/preset-sheets-core/locales/fr-FR')).default }
  if (l === 'pt') return { type: 'ptBR', pack: (await import('@univerjs/preset-sheets-core/locales/pt-BR')).default }
  if (l === 'zh') return { type: 'zhCN', pack: (await import('@univerjs/preset-sheets-core/locales/zh-CN')).default }
  return { type: 'esES', pack: (await import('@univerjs/preset-sheets-core/locales/es-ES')).default }
}

async function mount(el: HTMLElement, data: UBook): Promise<Loaded> {
  const [{ createUniver, mergeLocales }, { UniverSheetsCorePreset }, loc] = await Promise.all([
    import('@univerjs/presets'),
    import('@univerjs/preset-sheets-core'),
    univerLocale()
  ])
  const { univer, univerAPI } = createUniver({
    locale: loc.type as never,
    locales: { [loc.type]: mergeLocales(loc.pack) },
    presets: [UniverSheetsCorePreset({ container: el })]
  })
  univerAPI.createWorkbook({ ...data, locale: loc.type } as never)
  return {
    dispose: () => univer.dispose(),
    workbook: () => univerAPI.getActiveWorkbook() as FWorkbookLike | null
  }
}

type State = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

export default function SheetEditor({ item, data, onClose }: { item: PreviewItem; data: ArrayBuffer | string; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const loaded = useRef<Loaded | null>(null)
  const [state, setState] = useState<State>({ status: 'loading' })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const format = saveFormatFor(item.name)

  useEffect(() => {
    let alive = true
    let mounted: Loaded | null = null
    ;(async () => {
      const X = await import('xlsx')
      const wb = readBookForEdit(X, data)
      if (tooBigToEdit(X, wb)) throw new Error(t('Esta hoja es demasiado grande para editarla aquí (más de 5.000 filas o 200 columnas). Ábrela con Excel.'))
      const book = bookToUniver(X, wb, item.name, 'esES')
      if (!alive || !host.current) return
      mounted = await mount(host.current, book)
      if (!alive) {
        mounted.dispose()
        return
      }
      loaded.current = mounted
      setState({ status: 'ready' })
    })().catch((e) => alive && setState({ status: 'error', message: errorText(e) }))
    return () => {
      alive = false
      loaded.current = null
      // Univer pinta con su propio React: se suelta después de que el nuestro termine de desmontar.
      if (mounted) setTimeout(() => mounted?.dispose(), 0)
    }
  }, [data, item.name])

  const save = async (): Promise<void> => {
    const wbApi = loaded.current?.workbook()
    if (!wbApi || !api?.saveSheetCopy) return
    setSaving(true)
    setSaveError(null)
    try {
      const X = await import('xlsx')
      const bytes = writeBook(X, univerToBook(X, wbApi.save() as UBook), format)
      const a = await api.saveSheetCopy(item.projectId, item.relPath, copyName(item.name, format), toBase64(bytes))
      setSaved(a.name)
    } catch (e) {
      setSaveError(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={s.sheet}>
      <div className={s.sheetBar}>
        <span className={s.sheetBarNote}>
          {saved
            ? t('Guardado como «{name}», en Resultados. El original no se ha tocado.', { name: saved })
            : t('Se guarda como copia, sin los colores ni los formatos del original.')}
        </span>
        {saveError && <span className={s.sheetBarError} role="alert">{saveError}</span>}
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={onClose}>
          <X size={14} aria-hidden="true" /> {t('Cerrar editor')}
        </button>
        <button type="button" className={cx(u.btn, u.btnPrimary, u.btnSm)} onClick={() => void save()} disabled={state.status !== 'ready' || saving || !api?.saveSheetCopy}>
          {saving ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : saved ? <Check size={14} aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}{' '}
          {t('Guardar copia')}
        </button>
      </div>
      {state.status === 'loading' && <ViewerBusy label={t('Abriendo el editor…')} />}
      {state.status === 'error' && <ViewerFail message={state.message} />}
      <div ref={host} className={s.sheetEditor} hidden={state.status === 'error'} />
    </div>
  )
}
