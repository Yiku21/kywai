//! La capa encima de la pantalla de «Manos libres» en Windows y Linux (en el Mac la pinta el núcleo con Cocoa,
//! src/main/pantallaEncimaMac.ts). Es una ventana de Tauri transparente del tamaño de la pantalla principal: siempre
//! encima, sin barra ni sombra, fuera de la barra de tareas, que deja pasar los clics y no sale en las capturas.
//! Pinta `cargando/capa.html` (igual que `layerPage()` de pantallaEncima.ts):
//! la respuesta del Agente kywai, sus señales (círculo, recuadro, flecha, paso), su cursor, la píldora de estado y el
//! logo de kywai mientras te escucha.
//!
//! El núcleo deja las órdenes en `capa-ordenes.json` de su carpeta de datos (cada una con un número que crece); aquí se
//! mira el archivo cada poco y se pasan las nuevas a la página. Sin nada que enseñar durante un rato, la ventana se
//! cierra; la siguiente orden la vuelve a abrir.

use std::path::PathBuf;
#[cfg(not(target_os = "macos"))]
use std::{fs, thread, time::Instant};
use std::time::Duration;

use tauri::AppHandle;
#[cfg(not(target_os = "macos"))]
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

/// El archivo de órdenes (src/main/pantallaEncima.ts: TAURI_LAYER_FILE).
pub const ARCHIVO: &str = "capa-ordenes.json";
#[cfg(not(target_os = "macos"))]
const ETIQUETA: &str = "capa";
#[cfg_attr(target_os = "macos", allow(dead_code))]
const CADA: Duration = Duration::from_millis(150);

/// Una orden nueva para la página: su texto JSON y lo que dura en pantalla.
#[derive(Debug, PartialEq)]
pub struct Orden {
    pub json: String,
    pub ms: u64,
}

/// Las órdenes con número mayor que `ultimo`, en orden, y el número más alto visto.
pub fn nuevas(texto: &str, ultimo: u64) -> (Vec<Orden>, u64) {
    let mut max = ultimo;
    let mut out = Vec::new();
    let Ok(serde_json::Value::Array(lista)) = serde_json::from_str::<serde_json::Value>(texto) else {
        return (out, max);
    };
    for o in lista {
        let Some(seq) = o.get("seq").and_then(|v| v.as_u64()) else { continue };
        if seq <= ultimo {
            continue;
        }
        let tipo = o.get("kind").and_then(|v| v.as_str()).unwrap_or("");
        if !matches!(tipo, "mark" | "say" | "clear" | "escucha" | "cursor" | "estado") {
            continue;
        }
        max = max.max(seq);
        let ms = o.get("ms").and_then(|v| v.as_u64()).unwrap_or(0).min(120_000);
        let limpio = serde_json::json!({ "kind": tipo, "data": o.get("data").cloned().unwrap_or(serde_json::Value::Null), "ms": ms });
        out.push(Orden { json: limpio.to_string(), ms });
    }
    (out, max)
}

/// La primera vez que se lee el archivo al arrancar: lo que ya había es de antes (no se repite).
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn numero_mas_alto(texto: &str) -> u64 {
    nuevas(texto, 0).1
}

#[cfg(not(target_os = "macos"))]
fn abrir(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    if let Some(w) = app.get_webview_window(ETIQUETA) {
        return Some(w);
    }
    let monitor = app.primary_monitor().ok().flatten()?;
    let escala = monitor.scale_factor();
    let tam = monitor.size().to_logical::<f64>(escala);
    let pos = monitor.position().to_logical::<f64>(escala);
    let w = WebviewWindowBuilder::new(app, ETIQUETA, WebviewUrl::App("capa.html".into()))
        .title("kywai")
        .position(pos.x, pos.y)
        .inner_size(tam.width, tam.height)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .visible_on_all_workspaces(true)
        .content_protected(true)
        .build()
        .ok()?;
    let _ = w.set_ignore_cursor_events(true);
    // La página tarda un momento en cargar: las primeras órdenes esperan a que exista window.kywai.
    thread::sleep(Duration::from_millis(400));
    Some(w)
}

/// En el Mac la capa la pinta el núcleo con Cocoa (y una ventana transparente de Tauri pediría la API privada).
#[cfg(target_os = "macos")]
pub fn empezar(_app: &AppHandle, _carpeta: PathBuf) {}

/// Mira el archivo de órdenes de la carpeta de datos del núcleo y pinta lo nuevo.
#[cfg(not(target_os = "macos"))]
pub fn empezar(app: &AppHandle, carpeta: PathBuf) {
    let app = app.clone();
    let archivo = carpeta.join(ARCHIVO);
    thread::spawn(move || {
        let mut ultimo = fs::read_to_string(&archivo).map(|t| numero_mas_alto(&t)).unwrap_or(0);
        let mut hasta = Instant::now();
        loop {
            thread::sleep(CADA);
            let ahora = Instant::now();
            if let Ok(texto) = fs::read_to_string(&archivo) {
                let (lista, max) = nuevas(&texto, ultimo);
                // El núcleo empezó de nuevo (números más bajos): se toma lo suyo desde ahora.
                if lista.is_empty() && max == ultimo && numero_mas_alto(&texto) < ultimo {
                    ultimo = numero_mas_alto(&texto);
                }
                if !lista.is_empty() {
                    ultimo = max;
                    if let Some(w) = abrir(&app) {
                        for o in lista {
                            hasta = hasta.max(ahora + Duration::from_millis(o.ms + 2_000));
                            let _ = w.eval(format!("window.kywai && window.kywai({})", o.json));
                        }
                    }
                }
            }
            // Sin nada en pantalla un rato: se cierra (no se queda una ventana invisible para siempre).
            if ahora > hasta {
                if let Some(w) = app.get_webview_window(ETIQUETA) {
                    let _ = w.destroy();
                }
            }
        }
    });
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn solo_las_nuevas_y_limpias() {
        let t = r#"[{"seq":5,"kind":"say","data":"hola","ms":6000},{"seq":6,"kind":"mark","data":{"forma":"circulo","x":1,"y":2},"ms":9000},{"seq":7,"kind":"rm -rf","data":1,"ms":1}]"#;
        let (l, max) = nuevas(t, 5);
        assert_eq!(max, 6);
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].ms, 9000);
        assert!(l[0].json.contains("\"circulo\""));
        assert_eq!(nuevas("no es json", 3), (vec![], 3));
    }

    #[test]
    fn el_cursor_y_el_estado_pasan() {
        let (l, _) = nuevas(r#"[{"seq":1,"kind":"cursor","data":{"x":10,"y":20,"accion":"clic"},"ms":20000},{"seq":2,"kind":"estado","data":{"texto":"Pensando","fase":"piensa"},"ms":30000}]"#, 0);
        assert_eq!(l.len(), 2);
        assert!(l[0].json.contains("\"cursor\""));
    }

    #[test]
    fn el_logo_de_escucha_pasa() {
        let (l, _) = nuevas(r#"[{"seq":1,"kind":"escucha","data":{"on":true},"ms":45000}]"#, 0);
        assert_eq!(l.len(), 1);
        assert!(l[0].json.contains("\"escucha\""));
    }
}
