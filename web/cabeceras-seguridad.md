# Cabeceras de seguridad de kywai.app

La auditoría SEO de heycatch (t_security_headers, 1 dic 2026) pide cuatro cabeceras HTTP en la portada. **GitHub Pages no deja enviar cabeceras propias**, así que desde este repositorio solo se puede poner `<meta name="referrer">` (ya está en la plantilla). Para enviarlas de verdad hace falta un servidor o un proxy delante de la web (por ejemplo Cloudflare, que ya es el DNS del dominio si Yil lo decide). Este archivo no se publica: es la receta.

## Las cuatro cabeceras

```
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' 'unsafe-inline' https://*.heycatch.ai; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; font-src 'self' data:; connect-src 'self' https://*.heycatch.ai https://api.github.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://cuenta.kywai.app
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
```

1. **Empieza con la política en modo «solo informar»** (`Content-Security-Policy-Report-Only`) una semana, mira en la consola del navegador qué bloquearía y ajusta la lista; la web usa scripts propios, HeyCatch y la API de GitHub para las descargas. Cuando no haya avisos, cámbiala a `Content-Security-Policy`.
2. `X-Frame-Options: DENY` y `frame-ancestors 'none'` impiden que otra web meta kywai.app en un marco (la web no se incrusta en ningún sitio).
3. `nosniff` y `Referrer-Policy` no pueden romper nada.

## Cómo ponerlas en Cloudflare (con kywai.app detrás de Cloudflare)

Reglas → Transform Rules → **Modify Response Header** → «Set static» para cada cabecera de arriba, con la condición «Nombre de host igual a kywai.app». No hace falta tocar GitHub Pages.

Sin proxy no hay forma de enviarlas: si no compensa, este hallazgo se queda sin puntos y no pasa nada grave (la web es estática y no maneja datos de usuarios).
