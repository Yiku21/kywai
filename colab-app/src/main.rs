//! kywai Colab para el PC: una ventana que solo abre las pizarras. Es la misma página que la web
//! (cuenta.kywai.app/cuenta/pizarras): se inicia sesión con la cuenta de kywai Cloud y salen tus pizarras y las que te
//! compartieron, sincronizadas en vivo. Nada de la app de kywai ni de sus agentes: solo esta página, que no puede llamar
//! a ninguna orden de Tauri (sin permisos en tauri.conf.json).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod reglas;

use reglas::{es_dentro, es_externa, es_propia, pagina_inicial, sitio_libre};
use std::process::Command;
use tauri::webview::{Color, DownloadEvent, NewWindowResponse, PermissionKind, PermissionResponse};
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

/// Abre una web o un correo con el programa del sistema.
fn abrir_fuera(url: &Url) {
    if !es_externa(url) {
        return;
    }
    let destino = url.as_str();
    #[cfg(windows)]
    let r = Command::new("rundll32.exe").args(["url.dll,FileProtocolHandler", destino]).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(destino).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = Command::new("xdg-open").arg(destino).spawn();
    if let Err(e) = r {
        eprintln!("[kywai Colab] no pude abrir el navegador: {e}");
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .setup(|app| {
            let inicial = pagina_inicial(std::env::var("KYWAI_COLAB_URL").ok().as_deref());
            // Se empieza en la página propia: comprueba que el portal contesta y va a él, o enseña «Reintentar».
            let mut propia = Url::parse("tauri://localhost/index.html")?;
            propia.query_pairs_mut().append_pair("ir", inicial.as_str());
            let entrada = format!("index.html?{}", propia.query().unwrap_or_default());
            let (navega, nueva) = (inicial.clone(), inicial);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App(entrada.into()))
                .title("kywai Colab")
                .inner_size(1280.0, 820.0)
                .min_inner_size(720.0, 480.0)
                .background_color(Color(6, 10, 18, 255))
                .on_navigation(move |url| {
                    let vale = es_propia(url) || es_dentro(url, &navega);
                    if !vale {
                        abrir_fuera(url);
                    }
                    vale
                })
                .on_new_window(move |url, _| {
                    if es_dentro(&url, &nueva) {
                        return NewWindowResponse::Allow;
                    }
                    abrir_fuera(&url);
                    NewWindowResponse::Deny
                })
                // Las pizarras no necesitan cámara, micrófono, ubicación ni avisos del sistema.
                .on_permission_request(|_, permiso| match permiso {
                    PermissionKind::Camera
                    | PermissionKind::Microphone
                    | PermissionKind::Geolocation
                    | PermissionKind::Notifications => PermissionResponse::Deny,
                    _ => PermissionResponse::Default,
                })
                // Lo que se exporta de una pizarra va a la carpeta Descargas.
                .on_download(|w, evento| {
                    if let DownloadEvent::Requested { destination, .. } = evento {
                        let carpeta = w.path().download_dir().ok();
                        if let Some(libre) = sitio_libre(destination, carpeta.as_deref(), |p| p.exists()) {
                            *destination = libre;
                        }
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("no se pudo abrir kywai Colab");
}
