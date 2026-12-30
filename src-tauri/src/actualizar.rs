//! kywai 2.0 se actualiza desde la Release «kywai-2» del escaparate (latest.json, firmado con la llave del equipo).
//!
//! Como pidió el equipo (15 dic 2026): mira sola si hay versión nueva (al abrirse y cada hora) y avisa; la descarga
//! cuando pulsas «Descargar actualización» (⚙ → Buscar actualizaciones, con su barra) y la instala cuando pulsas
//! «Instalar y reiniciar»: el instalador va en silencio, sin ventanas, y kywai se vuelve a abrir sola al final.
//! Si la cierras con una versión ya descargada, se instala en silencio al cerrar.
//!
//! La interfaz habla con esto navegando a dos direcciones que nunca existen (`HOST_DESCARGAR` y `HOST_INSTALAR`,
//! que lib.rs intercepta), y lee cómo va en `actualizacion.json` (carpeta de datos del núcleo; lo lee
//! src/main/selfUpdate.ts, `leerDescargaKywai2`).
//!
//! Solo funciona en los instaladores (tauri.instalador.json trae `plugins.updater` con la llave pública y la
//! dirección). Sin esa configuración (desarrollo, banco) no hace nada.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Archivo con el estado que lee el núcleo.
pub const ARCHIVO_ESTADO: &str = "actualizacion.json";
/// Las direcciones que pide la interfaz (descargar, instalar y la app desde tu espacio). Viven en origen.rs, que
/// decide qué páginas pueden pedirlas.
pub use crate::origen::{HOST_APP, HOST_DESCARGAR, HOST_INSTALAR};
/// Cada cuánto se vuelve a mirar si hay versión nueva.
const VOLVER_A_MIRAR: Duration = Duration::from_secs(60 * 60);
const REINTENTAR_DESCARGA: Duration = Duration::from_secs(10 * 60);
/// Sin recibir nada en este tiempo, la conexión se da por cortada. Sin esto, una descarga parada esperaba para
/// siempre sin dar error.
const SIN_RECIBIR: Duration = Duration::from_secs(30);
/// Una descarga cortada se vuelve a pedir sola estas veces seguidas antes de decir que falló.
const INTENTOS_SEGUIDOS: u32 = 3;
const ENTRE_INTENTOS: Duration = Duration::from_secs(3);

/// Lo que comparten la vuelta de fondo y los botones.
struct Estado {
    /// La consulta manual y la de cada hora comparten el mismo archivo.
    consulta: tokio::sync::Mutex<()>,
    /// La versión ya descargada, lista para instalar.
    lista: Mutex<Option<(Update, Vec<u8>)>>,
    /// Se pulsó «Descargar actualización».
    descargar: AtomicBool,
    /// Fallos seguidos desde que se pidió la descarga.
    fallos: AtomicU32,
    /// Despierta la vuelta de fondo (para no esperar a la hora).
    aviso: tokio::sync::Notify,
    ruta: PathBuf,
}

/// ¿Trae este ejecutable la configuración del actualizador?
pub fn configurado<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.config().plugins.0.contains_key("updater")
}

/// El JSON de `actualizacion.json`. `estado`: disponible · descargando · lista · instalando · error.
pub fn estado_json(
    version: &str,
    estado: &str,
    recibido: u64,
    total: Option<u64>,
    error: Option<&str>,
) -> String {
    serde_json::json!({
        "version": version,
        "estado": estado,
        "recibido": recibido,
        "total": total,
        "error": error,
    })
    .to_string()
}

fn escribir(ruta: &Path, texto: &str) {
    if let Some(carpeta) = ruta.parent() {
        let _ = fs::create_dir_all(carpeta);
    }
    // Se escribe aparte y se cambia de nombre: el núcleo nunca lee un archivo a medias.
    let tmp = ruta.with_extension("json.tmp");
    if fs::write(&tmp, texto).is_ok() {
        let _ = fs::rename(&tmp, ruta);
    }
}

/// Registra el plugin y empieza a mirar en segundo plano. `registrar` apunta lo que pasa en ventana.log; `datos` es
/// la carpeta de datos del núcleo (donde queda `actualizacion.json`).
pub fn empezar<R: Runtime>(
    app: &AppHandle<R>,
    datos: PathBuf,
    registrar: impl Fn(&str) + Send + Sync + 'static,
) {
    let ruta = datos.join(ARCHIVO_ESTADO);
    // Lo de la vez anterior ya no vale (o ya se instaló).
    let _ = fs::remove_file(&ruta);
    if !configurado(app) {
        return;
    }
    if let Err(e) = app.plugin(tauri_plugin_updater::Builder::new().build()) {
        registrar(&format!("actualizaciones: no pude cargar el plugin: {e}"));
        return;
    }
    app.manage(Estado {
        consulta: tokio::sync::Mutex::new(()),
        lista: Mutex::new(None),
        descargar: AtomicBool::new(false),
        fallos: AtomicU32::new(0),
        aviso: tokio::sync::Notify::new(),
        ruta,
    });
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            let Some(espera) = vuelta(&app, &registrar).await else {
                // Ya descargada: queda esperando a «Instalar y reiniciar» o a que se cierre kywai.
                return;
            };
            let Some(e) = app.try_state::<Estado>() else {
                return;
            };
            tokio::select! {
                _ = tokio::time::sleep(espera) => {}
                _ = e.aviso.notified() => {}
            }
        }
    });
}

/// «Descargar actualización»: la busca y descarga ya, sin esperar a la hora.
pub fn pedir_descarga<R: Runtime>(app: &AppHandle<R>) {
    if let Some(e) = app.try_state::<Estado>() {
        e.fallos.store(0, Ordering::SeqCst);
        // El fallo de antes ya no cuenta: quien espera a esta descarga no debe leerlo como suyo.
        if let Some(d) = estado_actual(app).filter(fallida) {
            anotar_consulta(&e.ruta, d["version"].as_str());
        }
        e.descargar.store(true, Ordering::SeqCst);
        e.aviso.notify_one();
    }
}

/// ¿Hay una versión descargada lista para «Instalar y reiniciar»?
pub fn hay_lista<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.try_state::<Estado>()
        .is_some_and(|e| e.lista.lock().unwrap().is_some())
}

/// Lo que hay ahora en `actualizacion.json` (None si no hay versión nueva o aún no se ha mirado).
pub fn estado_actual<R: Runtime>(app: &AppHandle<R>) -> Option<serde_json::Value> {
    let e = app.try_state::<Estado>()?;
    let texto = fs::read_to_string(&e.ruta).ok()?;
    serde_json::from_str(&texto).ok()
}

/// ¿Falló la descarga después de todos los intentos?
pub fn fallida(estado: &serde_json::Value) -> bool {
    estado["estado"] == "error"
}

/// Cuánto esperar tras el fallo número `fallos`, y si ya hay que decirlo.
fn tras_fallo(fallos: u32) -> (Duration, bool) {
    if fallos < INTENTOS_SEGUIDOS {
        (ENTRE_INTENTOS, false)
    } else {
        (REINTENTAR_DESCARGA, true)
    }
}

/// Consultar el manifiesto del sistema y arquitectura de este equipo sin pedir la descarga.
async fn consultar<R: Runtime>(app: &AppHandle<R>) -> Result<Option<Update>, String> {
    // `read_timeout` cuenta desde lo último recibido: una conexión lenta que sigue bajando no se corta.
    let updater = app
        .updater_builder()
        .configure_client(|c| c.connect_timeout(SIN_RECIBIR).read_timeout(SIN_RECIBIR))
        .build()
        .map_err(|e| e.to_string())?;
    tokio::time::timeout(Duration::from_secs(12), updater.check())
        .await
        .map_err(|_| "Se agotó el tiempo de consulta".to_string())?
        .map_err(|e| e.to_string())
}

fn en_curso(estado: &Option<serde_json::Value>) -> bool {
    matches!(
        estado.as_ref().and_then(|d| d["estado"].as_str()),
        Some("descargando" | "lista" | "instalando")
    )
}

/// El espacio pregunta por esta app. Una lectura de la caché no confirma que esté al día.
/// No tocar la descarga ni el aviso anterior si falla la consulta.
pub async fn estado_para_la_pagina<R: Runtime>(app: &AppHandle<R>) -> String {
    let actual = app.package_info().version.to_string();
    let Some(e) = app.try_state::<Estado>() else {
        return respuesta_pagina(&actual, false, None);
    };
    let comprobar = async {
        let _turno = e.consulta.lock().await;
        let anterior = estado_actual(app);
        if en_curso(&anterior) || hay_lista(app) {
            return Ok(anterior);
        }
        let nueva = consultar(app).await?;
        Ok::<_, String>(anotar_consulta(&e.ruta, nueva.as_ref().map(|u| u.version.as_str())))
    };
    match tokio::time::timeout(Duration::from_secs(14), comprobar).await {
        Ok(Ok(estado)) => respuesta_pagina(&actual, true, estado),
        _ => serde_json::json!({"actual": actual, "configurado": true, "errorConsulta": true}).to_string(),
    }
}

fn anotar_consulta(ruta: &Path, version: Option<&str>) -> Option<serde_json::Value> {
    if let Some(v) = version {
        let texto = estado_json(v, "disponible", 0, None, None);
        escribir(ruta, &texto);
        serde_json::from_str(&texto).ok()
    } else {
        let _ = fs::remove_file(ruta);
        None
    }
}

pub fn respuesta_pagina(actual: &str, configurado: bool, estado: Option<serde_json::Value>) -> String {
    serde_json::json!({
        "actual": actual,
        "configurado": configurado,
        "descarga": estado,
    })
    .to_string()
}

/// Baja la versión nueva a trozos (bajar.rs) y comprueba su firma. Si el servidor no da trozos, de una vez.
async fn descargar(update: &Update, registrar: &impl Fn(&str), mut al_recibir: impl FnMut(u64, Option<u64>)) -> Result<Vec<u8>, String> {
    // TLS ya está preparado: lo hace el updater al consultar.
    let cliente = reqwest::Client::builder()
        .user_agent("kywai-actualizador")
        .connect_timeout(SIN_RECIBIR)
        .build()
        .map_err(|e| e.to_string())?;
    let bajado = crate::bajar::bajar(cliente, update.download_url.clone(), crate::bajar::REGLAS, |n, total| al_recibir(n, Some(total))).await?;
    let Some(bajado) = bajado else {
        return update.download(|n, total| al_recibir(n as u64, total), || {}).await.map_err(|e| e.to_string());
    };
    if bajado.cambios > 0 {
        registrar(&format!("actualizaciones: {} conexiones lentas o cortadas, cambiadas por otras", bajado.cambios));
    }
    update.verify(&bajado.bytes).map_err(|e| e.to_string())?;
    Ok(bajado.bytes)
}

/// Una vuelta: mira y, si se pidió, descarga. Devuelve cuánto esperar para la siguiente, o None si ya está lista.
async fn vuelta<R: Runtime>(app: &AppHandle<R>, registrar: &impl Fn(&str)) -> Option<Duration> {
    let e = app.try_state::<Estado>()?;
    let ruta = e.ruta.clone();
    let turno = e.consulta.lock().await;
    let update = match consultar(app).await {
        Ok(Some(u)) => u,
        Ok(None) => {
            registrar("actualizaciones: ya tienes la última");
            anotar_consulta(&ruta, None);
            return Some(VOLVER_A_MIRAR);
        }
        Err(err) => {
            registrar(&format!("actualizaciones: no pude mirar: {err}"));
            if !e.descargar.load(Ordering::SeqCst) {
                return Some(VOLVER_A_MIRAR);
            }
            // Alguien espera esta descarga: se reintenta y, si no hay manera, se dice.
            let (espera, decirlo) = tras_fallo(e.fallos.fetch_add(1, Ordering::SeqCst) + 1);
            if let Some(v) = estado_actual(app).filter(|_| decirlo).and_then(|d| d["version"].as_str().map(str::to_owned)) {
                escribir(&ruta, &estado_json(&v, "error", 0, None, Some(&err)));
            }
            return Some(espera);
        }
    };
    let version = update.version.clone();
    if !e.descargar.load(Ordering::SeqCst) {
        // Solo avisa: la descarga empieza con «Descargar actualización».
        registrar(&format!("actualizaciones: hay la {version}"));
        anotar_consulta(&ruta, Some(&version));
        return Some(VOLVER_A_MIRAR);
    }
    registrar(&format!("actualizaciones: descargando la {version}"));
    escribir(&ruta, &estado_json(&version, "descargando", 0, None, None));
    drop(turno);
    let empezo = Instant::now();
    let mut recibido: u64 = 0;
    let mut ultima = Instant::now();
    let resultado = descargar(&update, registrar, |trozo, total| {
        recibido += trozo;
        // Como mucho 4 veces por segundo: basta para que la barra se mueva sin gastar disco.
        if ultima.elapsed() >= Duration::from_millis(250) {
            ultima = Instant::now();
            escribir(&ruta, &estado_json(&version, "descargando", recibido, total, None));
        }
    })
    .await;
    match resultado {
        Ok(bytes) => {
            let n = bytes.len() as u64;
            registrar(&format!("actualizaciones: bajada en {} s; preparo la instalación", empezo.elapsed().as_secs()));
            // Ya está todo bajado: que no parezca que sigue bajando mientras se prepara (relevo.rs).
            escribir(&ruta, &estado_json(&version, "descargando", n, Some(n), None));
            // Sin el ayudante preparado no se instala: es quien guarda la versión de ahora y la devuelve si algo falla.
            #[cfg(windows)]
            {
                let copia = tauri::async_runtime::spawn_blocking(crate::relevo::preparar_instalada)
                    .await
                    .unwrap_or_else(|err| Err(err.to_string()));
                if let Err(texto) = copia {
                    registrar(&format!("actualizaciones: {texto}"));
                    escribir(&ruta, &estado_json(&version, "error", n, Some(n), Some(&texto)));
                    return Some(REINTENTAR_DESCARGA);
                }
            }
            registrar(&format!("actualizaciones: la {version} está lista para instalar ({} s en total)", empezo.elapsed().as_secs()));
            *e.lista.lock().unwrap() = Some((update, bytes));
            escribir(&ruta, &estado_json(&version, "lista", n, Some(n), None));
            None
        }
        Err(texto) => {
            registrar(&format!("actualizaciones: falló la descarga: {texto}"));
            let (espera, decirlo) = tras_fallo(e.fallos.fetch_add(1, Ordering::SeqCst) + 1);
            escribir(
                &ruta,
                &if decirlo {
                    estado_json(&version, "error", recibido, None, Some(&texto))
                } else {
                    estado_json(&version, "descargando", 0, None, None)
                },
            );
            Some(espera)
        }
    }
}

/// Instala lo descargado en silencio (en Windows, relevo.rs lanza el instalador sin ventanas y comprueba el resultado). Llamar después
/// de cerrar el núcleo, para que no quede ningún archivo en uso. `reabrir`: que kywai se abra sola al terminar (en
/// Windows lo hace el instalador y este proceso sale aquí mismo; en Mac y Linux lo hace quien llama). Devuelve qué
/// pasó para ventana.log, o None si no había nada descargado. Con `sitio`, en Windows el ayudante mantiene ahí la ventana.
pub fn instalar<R: Runtime>(app: &AppHandle<R>, reabrir: bool, sitio: Option<&crate::ventana::Sitio>) -> Option<String> {
    let e = app.try_state::<Estado>()?;
    let (update, bytes) = e.lista.lock().unwrap().take()?;
    escribir(
        &e.ruta,
        &estado_json(&update.version, "instalando", 0, None, None),
    );
    let version = update.version.clone();
    // Los bytes ya vienen con la firma comprobada (`download`). Este proceso sale aquí para soltar sus archivos.
    #[cfg(windows)]
    match crate::relevo::instalar(&version, &bytes, reabrir, sitio) {
        Ok(()) => std::process::exit(0),
        Err(err) => Some(format!("actualizaciones: no pude instalar la {version}: {err}")),
    }
    #[cfg(not(windows))]
    let _ = sitio;
    #[cfg(not(windows))]
    Some(
        match update.restart_after_install(reabrir).install(bytes) {
            Ok(()) => format!("actualizaciones: instalada la {version}"),
            Err(err) => format!("actualizaciones: no pude instalar la {version}: {err}"),
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn consultar_no_reinicia_una_descarga_o_instalacion() {
        for estado in ["descargando", "lista", "instalando"] {
            assert!(en_curso(&Some(serde_json::json!({"estado": estado}))));
        }
        assert!(!en_curso(&None));
        assert!(!en_curso(&Some(serde_json::json!({"estado": "disponible"}))));
    }

    #[test]
    fn una_descarga_cortada_se_reintenta_antes_de_decir_que_fallo() {
        assert_eq!(tras_fallo(1), (ENTRE_INTENTOS, false));
        assert_eq!(tras_fallo(2), (ENTRE_INTENTOS, false));
        assert_eq!(tras_fallo(3), (REINTENTAR_DESCARGA, true));
        assert_eq!(tras_fallo(4), (REINTENTAR_DESCARGA, true));
        assert!(fallida(&serde_json::json!({"estado": "error"})));
        assert!(!fallida(&serde_json::json!({"estado": "descargando"})));
    }

    #[test]
    fn la_consulta_renueva_el_aviso_sin_descargar_y_quita_el_anterior() {
        let dir = std::env::temp_dir().join(format!("kywai-actualizar-{}", std::process::id()));
        let ruta = dir.join(ARCHIVO_ESTADO);
        let v = anotar_consulta(&ruta, Some("2.386.8")).unwrap();
        assert_eq!(v["estado"], "disponible");
        assert_eq!(v["version"], "2.386.8");
        assert_eq!(v["recibido"], 0);
        assert_eq!(v, serde_json::from_slice::<serde_json::Value>(&fs::read(&ruta).unwrap()).unwrap());
        assert!(anotar_consulta(&ruta, None).is_none());
        assert!(!ruta.exists());
        let _ = fs::remove_dir(dir);
    }

    #[test]
    fn estado_json_lleva_lo_que_lee_el_nucleo() {
        let v: serde_json::Value = serde_json::from_str(&estado_json(
            "2.327.0",
            "descargando",
            512,
            Some(2048),
            None,
        ))
        .unwrap();
        assert_eq!(v["version"], "2.327.0");
        assert_eq!(v["estado"], "descargando");
        assert_eq!(v["recibido"], 512);
        assert_eq!(v["total"], 2048);
        assert!(v["error"].is_null());
    }

    #[test]
    fn la_pagina_recibe_version_y_descarga() {
        let d = serde_json::from_str(&estado_json("2.360.0", "lista", 9, Some(9), None)).ok();
        let v: serde_json::Value = serde_json::from_str(&respuesta_pagina("2.359.0", true, d)).unwrap();
        assert_eq!(v["actual"], "2.359.0");
        assert_eq!(v["configurado"], true);
        assert_eq!(v["descarga"]["estado"], "lista");
        let v: serde_json::Value = serde_json::from_str(&respuesta_pagina("2.359.0", false, None)).unwrap();
        assert!(v["descarga"].is_null());
    }
}
