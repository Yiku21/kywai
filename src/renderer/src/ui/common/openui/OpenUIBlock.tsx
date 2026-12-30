// Una respuesta interactiva en el chat: el bloque ```openui que escribe un agente, dibujado con las piezas de kywai
// (kywaiLibrary.tsx). Se carga aparte (React.lazy desde MarkdownView) para que el chat no pese más si nadie lo usa.
// Si el bloque no se entiende o algo falla al dibujarlo, sale tal cual como código: nunca se pierde lo que escribió.
import './guard'
import { useCallback, useState, type ReactNode } from 'react'
import { Renderer, type ActionEvent, type ParseResult } from '@openuidev/react-lang'
import { useComposer } from '../../left/composerStore'
import { useCowork } from '@/store/cowork'
import { kywaiLibrary } from './kywaiLibrary'
import { chatActionOf } from './actions'
import { BlockGuard } from './BlockGuard'
import s from './OpenUIBlock.module.css'

/** Un botón pide mandar un mensaje: va por el cuadro del chat, como si lo escribiera quien usa la app. */
function runAction(event: ActionEvent): void {
  const a = chatActionOf(event)
  if (!a) return
  if (a.kind === 'open') {
    window.open(a.url, '_blank', 'noopener,noreferrer')
    return
  }
  useCowork.getState().setLeftTab('chat')
  const composer = useComposer.getState()
  composer.requestSend(a.text, composer.text)
}

export default function OpenUIBlock({ code, fallback }: { code: string; fallback: ReactNode }) {
  const [empty, setEmpty] = useState(false)
  const onParse = useCallback((r: ParseResult | null) => setEmpty(!r?.root), [])
  return (
    <BlockGuard fallback={fallback}>
      {empty && fallback}
      <div className={s.block} hidden={empty} data-openui="">
        <Renderer response={code} library={kywaiLibrary} onAction={runAction} onParseResult={onParse} />
      </div>
    </BlockGuard>
  )
}
