//! Atajos de teclado globales de kywai 2.0:
//!
//! - **Dictado** (Ctrl+Alt+Espacio, o `KYWAI_DICTADO_ATAJO`; «off» lo apaga): en cualquier aplicación, una pulsación
//!   empieza a grabar y otra termina. La ventana graba, el núcleo pasa la voz a texto y lo pega donde estaba el cursor
//!   (src/renderer/src/lib/dictation.ts y src/main/dictation.ts).
//! - **Pulsar para hablar** con kywai en segundo plano: durante una llamada la interfaz pide mirar su tecla
//!   (https://atajo-hablar.invalid/?tecla=…). Aquí se ve cuándo se pulsa y cuándo se suelta, en cualquier aplicación.
//!
//! La ventana se entera con un evento del navegador: `kywai-dictado` (start/stop) y `kywai-hablar` (down/up).

use std::sync::Mutex;

use tauri::{AppHandle, Manager, Runtime, Url};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// La interfaz pide mirar la tecla de «Pulsar para hablar» navegando aquí (vive en origen.rs, que decide quién puede).
pub use crate::origen::HOST_HABLAR;

/// El atajo de dictado por defecto: libre en macOS, Windows y Linux.
pub const ATAJO_DICTADO: &str = "Control+Alt+Space";

/// Lo que está registrado ahora.
#[derive(Default)]
pub struct Atajos {
    dictado: Mutex<Option<Shortcut>>,
    dictando: Mutex<bool>,
    hablar: Mutex<Option<Shortcut>>,
    /// Se avisó de «pulsada» fuera de kywai: la suelta se avisa aunque kywai ya tenga el foco.
    sostenida: Mutex<bool>,
}

/// El atajo de dictado según `KYWAI_DICTADO_ATAJO` (como dictationShortcut en src/main/dictation.ts).
pub fn atajo_dictado(valor: Option<&str>) -> Option<String> {
    let v = valor.map(str::trim).unwrap_or("");
    if v.is_empty() {
        return Some(ATAJO_DICTADO.into());
    }
    if ["off", "no", "0", "false", "apagado"]
        .iter()
        .any(|x| v.eq_ignore_ascii_case(x))
    {
        return None;
    }
    Some(v.into())
}

/// Los nombres de tecla de la interfaz (src/shared/pushToTalk.ts) que el lector de atajos de Tauri no conoce.
pub fn a_tauri(accel: &str) -> String {
    accel
        .split('+')
        .map(|p| match p.trim() {
            "Up" => "ArrowUp",
            "Down" => "ArrowDown",
            "Left" => "ArrowLeft",
            "Right" => "ArrowRight",
            "Meta" | "Cmd" | "Command" => "Super",
            "Ctrl" => "Control",
            "Option" | "AltGr" => "Alt",
            "Return" => "Enter",
            "Esc" => "Escape",
            "Plus" => "Equal",
            otra => otra,
        })
        .collect::<Vec<_>>()
        .join("+")
}

/// El evento que recibe la ventana, en JavaScript.
pub fn evento_js(nombre: &str, detalle: &str) -> String {
    format!("window.dispatchEvent(new CustomEvent({nombre:?},{{detail:{detalle:?}}}))")
}

fn avisar<R: Runtime>(app: &AppHandle<R>, nombre: &str, detalle: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(&evento_js(nombre, detalle));
    }
}

/// Registra el atajo de dictado al arrancar.
pub fn empezar<R: Runtime>(app: &AppHandle<R>) {
    app.manage(Atajos::default());
    let Some(texto) = atajo_dictado(std::env::var("KYWAI_DICTADO_ATAJO").ok().as_deref()) else {
        return;
    };
    match a_tauri(&texto).parse::<Shortcut>() {
        Ok(sc) => match app.global_shortcut().register(sc) {
            Ok(()) => *app.state::<Atajos>().dictado.lock().unwrap() = Some(sc),
            Err(e) => eprintln!("[atajos] dictado: no se pudo registrar {texto}: {e}"),
        },
        Err(e) => eprintln!("[atajos] dictado: atajo no válido {texto}: {e}"),
    }
}

/// Cada pulsación o suelta de un atajo registrado.
pub fn pulsado<R: Runtime>(app: &AppHandle<R>, sc: &Shortcut, estado: ShortcutState) {
    let Some(a) = app.try_state::<Atajos>() else {
        return;
    };
    if a.dictado.lock().unwrap().as_ref() == Some(sc) {
        if estado == ShortcutState::Pressed {
            let mut d = a.dictando.lock().unwrap();
            *d = !*d;
            avisar(app, "kywai-dictado", if *d { "start" } else { "stop" });
        }
        return;
    }
    if a.hablar.lock().unwrap().as_ref() != Some(sc) {
        return;
    }
    let mut sostenida = a.sostenida.lock().unwrap();
    match estado {
        ShortcutState::Pressed => {
            // Con kywai delante la tecla la lee la propia interfaz (keydown/keyup): aquí solo fuera de kywai.
            let delante = app
                .get_webview_window("main")
                .and_then(|w| w.is_focused().ok())
                .unwrap_or(false);
            if !delante && !*sostenida {
                *sostenida = true;
                avisar(app, "kywai-hablar", "down");
            }
        }
        ShortcutState::Released => {
            if *sostenida {
                *sostenida = false;
                avisar(app, "kywai-hablar", "up");
            }
        }
    }
}

/// La interfaz pide mirar (`?tecla=Control+K`) o dejar de mirar (sin tecla) la tecla de «Pulsar para hablar».
pub fn mirar_hablar<R: Runtime>(app: &AppHandle<R>, url: &Url) {
    let Some(a) = app.try_state::<Atajos>() else {
        return;
    };
    let tecla = url
        .query_pairs()
        .find(|(k, _)| k == "tecla")
        .map(|(_, v)| v.trim().to_string())
        .filter(|v| !v.is_empty());
    let mut actual = a.hablar.lock().unwrap();
    if let Some(viejo) = actual.take() {
        let _ = app.global_shortcut().unregister(viejo);
    }
    if std::mem::take(&mut *a.sostenida.lock().unwrap()) {
        avisar(app, "kywai-hablar", "up");
    }
    let Some(tecla) = tecla else {
        return;
    };
    let Ok(sc) = a_tauri(&tecla).parse::<Shortcut>() else {
        eprintln!("[atajos] hablar: tecla no válida {tecla}");
        return;
    };
    // La misma que el dictado: no se puede tener dos veces.
    if a.dictado.lock().unwrap().as_ref() == Some(&sc) {
        return;
    }
    match app.global_shortcut().register(sc) {
        Ok(()) => *actual = Some(sc),
        Err(e) => eprintln!("[atajos] hablar: no se pudo registrar {tecla}: {e}"),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn dictado_por_defecto_cambiado_o_apagado() {
        assert_eq!(atajo_dictado(None).as_deref(), Some(ATAJO_DICTADO));
        assert_eq!(atajo_dictado(Some("  ")).as_deref(), Some(ATAJO_DICTADO));
        assert_eq!(atajo_dictado(Some("CommandOrControl+Shift+D")).as_deref(), Some("CommandOrControl+Shift+D"));
        assert_eq!(atajo_dictado(Some("OFF")), None);
        assert_eq!(atajo_dictado(Some("apagado")), None);
    }

    #[test]
    fn las_teclas_de_la_interfaz_se_entienden() {
        for t in ["Control+Alt+Space", "CommandOrControl+Shift+K", "F8", "Ctrl+Up", "Alt+Shift+Meta+P"] {
            assert!(a_tauri(t).parse::<Shortcut>().is_ok(), "{t} → {}", a_tauri(t));
        }
        assert_eq!(a_tauri("Ctrl+Up"), "Control+ArrowUp");
    }

    #[test]
    fn el_evento_es_javascript_seguro() {
        assert_eq!(
            evento_js("kywai-hablar", "down"),
            r#"window.dispatchEvent(new CustomEvent("kywai-hablar",{detail:"down"}))"#
        );
    }
}
