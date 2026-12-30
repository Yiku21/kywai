/** El tiempo de wttr.in, resumido para el modelo (ahora y los próximos días). */
export async function weatherFromWttr(lugar: string | null, lang: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const res = await fetchFn(`https://wttr.in/${encodeURIComponent(lugar ?? '')}?format=j1&lang=${encodeURIComponent(lang)}`, { headers: { 'user-agent': 'curl/8' }, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`El servicio del tiempo no contesta (${res.status})`)
  const j = (await res.json()) as {
    current_condition?: Record<string, unknown>[]
    nearest_area?: { areaName?: { value?: string }[]; country?: { value?: string }[] }[]
    weather?: { date?: string; maxtempC?: string; mintempC?: string; maxtempF?: string; mintempF?: string; hourly?: Record<string, unknown>[] }[]
  }
  const desc = (h: Record<string, unknown> | undefined): string => {
    const own = (h?.[`lang_${lang}`] as { value?: string }[] | undefined)?.[0]?.value
    return own || (h?.weatherDesc as { value?: string }[] | undefined)?.[0]?.value || ''
  }
  const c = j.current_condition?.[0]
  const area = j.nearest_area?.[0]
  const where = [area?.areaName?.[0]?.value, area?.country?.[0]?.value].filter(Boolean).join(', ')
  const lines: string[] = []
  if (where) lines.push(`Lugar: ${where} (en EE. UU. di la temperatura en °F; en otros sitios, en °C).`)
  if (c) lines.push(`Ahora: ${desc(c)}, ${c.temp_C} °C / ${c.temp_F} °F (sensación ${c.FeelsLikeC} °C / ${c.FeelsLikeF} °F), humedad ${c.humidity} %, viento ${c.windspeedKmph} km/h.`)
  for (const d of (j.weather ?? []).slice(0, 3)) {
    const hours = d.hourly ?? []
    const rain = Math.max(0, ...hours.map((h) => Number(h.chanceofrain) || 0))
    const snow = Math.max(0, ...hours.map((h) => Number(h.chanceofsnow) || 0))
    lines.push(`${d.date}: ${desc(hours[4] ?? hours[0])}, de ${d.mintempC} a ${d.maxtempC} °C (${d.mintempF}–${d.maxtempF} °F), lluvia ${rain} %${snow ? `, nieve ${snow} %` : ''}.`)
  }
  if (!lines.length) throw new Error('El servicio del tiempo no dio datos')
  return lines.join('\n')
}
