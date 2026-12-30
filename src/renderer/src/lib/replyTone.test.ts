import { describe, expect, it } from 'vitest'
import { replyTone } from './replyTone'

describe('tono de la respuesta', () => {
  it('ve las malas noticias y las disculpas', () => {
    expect(replyTone('No, todavía no te entregué el reporte sobre las ventas de NVIDIA de este año; quedó pendiente.')).toBe('negativa')
    expect(replyTone('Lo siento, no pude abrir el archivo.')).toBe('negativa')
    expect(replyTone('La tarea falló al compilar.')).toBe('negativa')
    expect(replyTone("Sorry, I couldn't finish the report yet.")).toBe('negativa')
    expect(replyTone('Infelizmente não consegui baixar o vídeo.')).toBe('negativa')
    expect(replyTone("Désolé, je n'ai pas pu envoyer le message.")).toBe('negativa')
    expect(replyTone('抱歉，报告还没完成。')).toBe('negativa')
    expect(replyTone('माफ़ कीजिए, रिपोर्ट अभी तक नहीं बनी।')).toBe('negativa')
    expect(replyTone('No terminé el informe.')).toBe('negativa')
  })

  it('no confunde una buena noticia con una mala', () => {
    expect(replyTone('Listo, aquí tienes el reporte de ventas.')).toBe('neutra')
    expect(replyTone('Hecho. Terminé todo; perdón por la demora.')).toBe('neutra')
    expect(replyTone('Done! Here is the summary.')).toBe('neutra')
    expect(replyTone('Hola, ¿en qué te ayudo hoy?')).toBe('neutra')
    expect(replyTone('Nota: el informe incluye las ventas de noviembre.')).toBe('neutra')
    expect(replyTone('')).toBe('neutra')
    expect(replyTone(undefined)).toBe('neutra')
  })
})
