# kywai Colab para el PC

Una ventana propia que **solo abre kywai Colab**: se inicia sesión con la cuenta de kywai Cloud y salen tus pizarras y las que
te compartieron, sincronizadas en vivo. No es la app de kywai: no trae agentes, chat ni espacio, solo esta página.

Es la misma web de `cuenta.kywai.app/cuenta/pizarras` (ver el apartado «kywai Colab» del MANUAL), así que no duplica código:
lo que cambie en el lienzo llega aquí sin tocar nada (la ventana carga la página del portal cada vez que se abre).

- Es una ventana de **Tauri** (Rust): usa el navegador que ya trae el sistema y la página no puede llamar a nada del equipo.
- La sesión se guarda en el equipo (30 días, como en la web). Si al abrir no hay conexión sale una página con «Reintentar»
  (`pagina/index.html`); si se corta con la pizarra abierta, la propia pizarra reconecta sola.
- Solo deja navegar dentro por el portal y los proveedores de «Entrar con…» (`src/reglas.rs`); los demás enlaces se abren
  en el navegador.
- Sin cámara, micrófono ni ubicación. Lo que exportas va a la carpeta Descargas.

## Probarla

Hace falta Rust y lo que [pide Tauri en cada sistema](https://v2.tauri.app/start/prerequisites/).

```
cd colab-app
cargo test   # las reglas
cargo run
```

Para probar contra un portal local: `KYWAI_COLAB_URL=http://localhost:5050/cuenta/pizarras cargo run` (solo https o localhost).

## Instalador

Desde `colab-app`, después de `npm ci` en la raíz: `npx tauri build`. Sale en `colab-app/target/release/bundle/`. **Aún no hay
instaladores publicados**: falta decidir dónde se publican (Releases de Yiku21/kywai) y, en Mac y Windows, la firma y
notarización.
