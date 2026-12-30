import { describe, expect, it } from 'vitest'
import { faltaEnTarjeta } from './tarjetaVaga'

describe('tarjetas vagas del tablero', () => {
  it.each([
    ['Arréglalo', 'referencia'],
    ['arregla eso, por favor', 'referencia'],
    ['Mejorar', 'referencia'],
    ['fix it', 'referencia'],
    ['Corrige ça', 'referencia'],
    ['修一下', 'referencia'],
    ['Arregla el botón', 'fallo'],
    ['Por favor, arregla el menú del móvil.', 'fallo'],
    ['Fix the login page', 'fallo'],
    ['Corrija o menu', 'fallo'],
    ['Corrige le bouton', 'fallo'],
    ['修复按钮', 'fallo'],
    ['बटन ठीक करो', 'fallo'],
    ['Mejora la web', 'mejora'],
    ['Improve the dashboard', 'mejora'],
    ['Améliore la page', 'mejora'],
    ['优化网站', 'mejora'],
    ['वेबसाइट बेहतर करो', 'mejora'],
    ['Haz una app', 'creacion'],
    ['Créame una página web nueva', 'creacion'],
    ['Build a website', 'creacion'],
    ['Crie um site', 'creacion'],
    ['创建一个网站', 'creacion'],
    ['एक वेबसाइट बनाओ', 'creacion']
  ])('pregunta por «%s»', (texto, falta) => {
    expect(faltaEnTarjeta(texto)).toBe(falta)
  })

  it.each([
    // Los tres ejemplos del tablero vacío.
    'Haz la página de precios',
    'Escribe las pruebas del carrito',
    'Revisa la seguridad del inicio de sesión',
    'Arregla el botón de enviar: no hace nada',
    'Arregla el botón que no responde',
    'Arregla las pruebas',
    'Corrige la ortografía del README',
    'Fix the failing tests',
    'Arregla src/app.ts',
    'Arregla el issue #42',
    'Mejora la velocidad de carga',
    'Mejora el contraste del menú',
    'Optimiza las imágenes',
    'Haz una app de recetas',
    'Build a website for my bakery',
    '/arreglar',
    '¿Por qué tarda tanto?',
    'Mejora la portada para que se entienda en cinco segundos qué hace el producto',
    '修复登录报错',
    'Actualiza las dependencias',
    ''
  ])('no molesta con «%s»', (texto) => {
    expect(faltaEnTarjeta(texto)).toBeNull()
  })
})
