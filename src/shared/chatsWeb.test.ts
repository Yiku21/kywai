import { describe, expect, it } from 'vitest'
import { CHATS_WEB, chatWebById, chatWebOf } from './chatsWeb'

describe('chatsWeb', () => {
  it('reconoce los chats web y sus subdominios', () => {
    expect(chatWebOf('https://chat.deepseek.com/a/chat/s/123')?.id).toBe('deepseek')
    expect(chatWebOf('https://chat.qwen.ai/')?.id).toBe('qwen')
    expect(chatWebOf('https://www.kimi.com/chat/abc')?.id).toBe('kimi')
    expect(chatWebOf('https://kimi.com/')?.id).toBe('kimi')
    expect(chatWebOf('https://gemini.google.com/app')?.id).toBe('gemini')
    expect(chatWebOf('https://chat.openai.com/')?.id).toBe('chatgpt')
    expect(chatWebOf('https://claude.ai/new')?.id).toBe('claude')
  })

  it('deja leer lo que no es el chat: documentación y otras webs', () => {
    expect(chatWebOf('https://platform.deepseek.com/api-docs')).toBeNull()
    expect(chatWebOf('https://api-docs.deepseek.com/quick_start/pricing')).toBeNull()
    expect(chatWebOf('https://www.kimi.com/code/docs/en/')).toBeNull()
    expect(chatWebOf('https://www.google.com/search?q=gemini')).toBeNull()
    expect(chatWebOf('https://docs.anthropic.com/')).toBeNull()
    expect(chatWebOf('https://mistral.ai/news')).toBeNull()
  })

  it('no se deja engañar por nombres parecidos ni por esquemas raros', () => {
    expect(chatWebOf('https://chat.deepseek.com.otra.web/')).toBeNull()
    expect(chatWebOf('https://notclaude.ai/')).toBeNull()
    expect(chatWebOf('about:blank')).toBeNull()
    expect(chatWebOf('javascript:alert(1)')).toBeNull()
    expect(chatWebOf('')).toBeNull()
  })

  it('cada chat tiene datos completos y ids únicos', () => {
    const ids = new Set(CHATS_WEB.map((c) => c.id))
    expect(ids.size).toBe(CHATS_WEB.length)
    for (const c of CHATS_WEB) {
      expect(chatWebOf(c.url)?.id).toBe(c.id)
      expect(c.cookieDomain).toBeTruthy()
      expect(c.agentQuery).toBeTruthy()
    }
    expect(chatWebById('deepseek')?.name).toBe('DeepSeek')
    expect(chatWebById('nada')).toBeNull()
    expect(chatWebById(5)).toBeNull()
  })
})
