import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { citasAEnlaces, leerEnlaceCita, type AFondoCita, type AFondoDetalle, type AFondoMapa, type AFondoOrigen } from '@shared/aFondo'
import { api } from '@/lib/api'
import { locale, t } from '@/lib/i18n'
import { descargarBlob } from '../space/pizarra/pizarraUtil'
import { ancho, comoImagen, dibujarSuelto } from './Diagrama'
import { nombreDe } from './nombreDe'

/** Dibuja un diagrama; null si no se puede. */
type Dibujar = (codigo: string) => Promise<string | null>

const MERMAID = /^[ \t]*(`{3,}|~{3,})mermaid[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm
const plano = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(plano).join('') : '')

/** Las líneas citadas en la web de GitHub, tal como estaban al explicarlas; null si el código no es de allí. */
export function enGitHub(origen: AFondoOrigen, commit: string | undefined, c: AFondoCita): string | null {
  const m = origen.tipo === 'repo' && commit ? /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(origen.valor) : null
  if (!m) return null
  const lineas = c.desde ? `#L${c.desde}${c.hasta && c.hasta > c.desde ? `-L${c.hasta}` : ''}` : ''
  return `https://github.com/${m[1]}/blob/${commit}/${c.ruta.split('/').map(encodeURIComponent).join('/')}${lineas}`
}

// Con los colores del sistema: claro u oscuro según quien lo abra, y en papel, claro.
const ESTILO = `
:root{color-scheme:light dark}
*{box-sizing:border-box}
body{margin:0;background:Canvas;color:CanvasText;font:16px/1.65 system-ui,sans-serif}
nav{position:fixed;inset:0 auto 0 0;width:280px;padding:28px 20px;overflow:auto;border-right:1px solid color-mix(in srgb,CanvasText 15%,Canvas)}
nav ol{margin:0;padding-left:24px}nav li{margin:8px 0}nav a{color:inherit;text-decoration:none}nav a:hover{text-decoration:underline}
main{max-width:820px;margin-left:max(280px,calc(50vw - 270px));padding:40px 32px 80px}
h1{font-size:32px;line-height:1.2;margin:0 0 6px}h2{font-size:22px;margin:32px 0 8px}h3{font-size:18px}
main>section{margin-top:56px;padding-top:32px;border-top:1px solid color-mix(in srgb,CanvasText 15%,Canvas)}
main>section>h2:first-child{font-size:28px;line-height:1.25;margin:0 0 6px}
.suave{color:color-mix(in srgb,CanvasText 65%,Canvas);margin-top:0}
code,pre{font-family:ui-monospace,monospace;font-size:.88em}
code{padding:1px 5px;border-radius:5px;background:color-mix(in srgb,CanvasText 8%,Canvas);overflow-wrap:anywhere}
pre{padding:14px;overflow:auto;border-radius:10px;background:color-mix(in srgb,CanvasText 6%,Canvas)}pre code{padding:0;background:none}
.cita{font:.8em ui-monospace,monospace;padding:1px 6px;border:1px solid color-mix(in srgb,CanvasText 22%,Canvas);border-radius:6px;color:inherit;text-decoration:none;overflow-wrap:anywhere}
figure{margin:20px 0;padding:16px;overflow:auto;border-radius:10px;color-scheme:light;background:Canvas;border:1px solid color-mix(in srgb,CanvasText 15%,Canvas);text-align:center}
figure img{max-width:100%;height:auto}
.tabla{overflow:auto}table{border-collapse:collapse}th,td{padding:6px 12px;border:1px solid color-mix(in srgb,CanvasText 20%,Canvas);text-align:left;vertical-align:top}
@media(max-width:900px){nav{position:static;width:auto;border-right:0}main{margin:0;padding:24px 20px}}
@media print{:root{color-scheme:light}nav{position:static;width:auto;border:0}main{max-width:none;margin:0;padding:0}main>section{break-before:page;border:0;margin:0;padding:0}figure,table{break-inside:avoid}pre{white-space:pre-wrap}}
`

/** La guía entera en un solo archivo HTML que se abre sin kywai ni internet: páginas escritas, mapa y preguntas. */
export async function guiaEnHtml(g: AFondoDetalle, mapa: AFondoMapa | null, dibujar: Dibujar): Promise<string> {
  const paginas = g.paginas.filter((p) => p.texto)
  const preguntas = g.preguntas.filter((p) => p.respuesta)
  const dibujos = new Map<string, string | null>()
  // De uno en uno: Mermaid no dibuja dos a la vez.
  for (const texto of [...paginas.map((p) => p.texto!), ...preguntas.map((p) => p.respuesta!)])
    for (const m of texto.matchAll(MERMAID)) {
      const codigo = m[2].trim()
      if (!dibujos.has(codigo)) dibujos.set(codigo, await dibujar(codigo).catch(() => null))
    }

  const componentes: Components = {
    // El título de la página ya es un h2.
    h1: ({ children }) => <h3>{children}</h3>,
    h2: ({ children }) => <h3>{children}</h3>,
    h3: ({ children }) => <h4>{children}</h4>,
    a: ({ href, children }) => {
      const cita = leerEnlaceCita(href)
      if (cita) {
        const suyo = nombreDe(cita.ruta)
        const nombre = suyo !== cita.ruta ? suyo : `${cita.ruta}${cita.desde ? `:${cita.desde}${cita.hasta && cita.hasta > cita.desde ? `-${cita.hasta}` : ''}` : ''}`
        const url = g.direcciones?.[cita.ruta] ?? enGitHub(g.origen, g.commit, cita)
        return url ? <a className="cita" href={url} rel="noreferrer noopener">{nombre}</a> : <span className="cita">{nombre}</span>
      }
      return /^https?:/i.test(href ?? '') ? <a href={href} rel="noreferrer noopener">{children}</a> : <>{children}</>
    },
    img: () => null,
    table: ({ node: _n, ...p }) => (
      <div className="tabla">
        <table {...p} />
      </div>
    ),
    pre: ({ children }) => {
      const hijo = (Array.isArray(children) ? children[0] : children) as { props?: { className?: string; children?: ReactNode } } | undefined
      const svg = /language-mermaid/.test(hijo?.props?.className ?? '') ? dibujos.get(plano(hijo?.props?.children).trim()) : null
      return svg ? (
        <figure>
          <img alt={t('Diagrama')} src={comoImagen(svg)} width={ancho(svg)} />
        </figure>
      ) : (
        <pre>{children}</pre>
      )
    }
  }
  const texto = (x: string): ReactNode => (
    <Markdown remarkPlugins={[remarkGfm]} components={componentes}>
      {citasAEnlaces(x)}
    </Markdown>
  )
  const nombres = new Map(mapa?.bloques.map((b) => [b.id, b.nombre || t('(raíz)')]))
  const fecha = new Date(g.actualizado).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

  return `<!doctype html>\n${renderToStaticMarkup(
    <html lang={locale()}>
      <head>
        <meta charSet="utf-8" />
        {/* El texto sale de código que puede ser ajeno: aquí no se ejecuta nada ni se carga nada de fuera. */}
        <meta httpEquiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{g.nombre}</title>
        <style>{ESTILO}</style>
      </head>
      <body>
        <nav>
          <ol>
            {paginas.map((p) => (
              <li key={p.id}>
                <a href={`#${p.id}`}>{p.titulo}</a>
              </li>
            ))}
            {mapa && (
              <li>
                <a href="#mapa">{t('Mapa del código')}</a>
              </li>
            )}
            {preguntas.length > 0 && (
              <li>
                <a href="#preguntas">{t('Preguntas')}</a>
              </li>
            )}
          </ol>
        </nav>
        <main>
          <h1>{g.nombre}</h1>
          <p className="suave">{[g.agente, fecha, g.commit, g.documento?.lector === 'mineru' ? t('Leído con {name}', { name: 'MinerU' }) : undefined, 'kywai'].filter(Boolean).join(' · ')}</p>
          {paginas.map((p) => (
            <section key={p.id} id={p.id}>
              <h2>{p.titulo}</h2>
              <p className="suave">{p.descripcion}</p>
              {texto(p.texto!)}
              {p.dudas && p.dudas.length > 0 && (
                <>
                  <h3>{t('Dudas de quien la comprobó')}</h3>
                  <ul>
                    {p.dudas.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </>
              )}
              {g.origen.tipo === 'tema' && <p className="suave">{p.revisada ? t('Comprobada con sus fuentes por {name}.', { name: p.revisada }) : t('Ningún otro agente pudo comprobarla: mira sus fuentes antes de fiarte.')}</p>}
            </section>
          ))}
          {mapa && (
            <section id="mapa">
              <h2>{t('Mapa del código')}</h2>
              <div className="tabla">
                <table>
                  <thead>
                    <tr>
                      <th>{t('Parte')}</th>
                      <th>{t('Usa')}</th>
                      <th>{t('La usan')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mapa.bloques.map((b) => (
                      <tr key={b.id}>
                        <td>{nombres.get(b.id)}</td>
                        <td>{b.usa.map((x) => nombres.get(x)).join(', ')}</td>
                        <td>{b.usadoPor.map((x) => nombres.get(x)).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {preguntas.length > 0 && (
            <section id="preguntas">
              <h2>{t('Preguntas')}</h2>
              {preguntas.map((p) => (
                <article key={p.id}>
                  <h3>{p.pregunta}</h3>
                  {texto(p.respuesta!)}
                </article>
              ))}
            </section>
          )}
        </main>
      </body>
    </html>
  )}`
}

/** «dueño/repo» → «dueño-repo.html», sin lo que Windows no deja en un nombre. */
export const nombreDeArchivo = (nombre: string): string => `${nombre.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 80) || 'a-fondo'}.html`

export async function descargarGuia(id: string): Promise<void> {
  const g = await api!.aFondoDetalle!(id)
  // Sin mapa (la carpeta ya no está, por ejemplo) lo escrito vale igual.
  const mapa = g.origen.tipo === 'web' || g.origen.tipo === 'documento' || g.origen.tipo === 'tema' ? null : await api!.aFondoMapa!(id).catch(() => null)
  const html = await guiaEnHtml(g, mapa?.bloques.length ? mapa : null, dibujarSuelto)
  descargarBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), nombreDeArchivo(g.nombre))
}
