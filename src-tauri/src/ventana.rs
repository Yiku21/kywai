//! Que la ventana de kywai no desaparezca mientras se actualiza (24 dic 2026).
//!
//! Al «Instalar y reiniciar», kywai se cierra y se vuelve a abrir; antes la ventana se iba sin más. Ahora hay siempre
//! una en el mismo sitio y del mismo tamaño, con la pantalla de carga (cargando/index.html): la nueva se abre encima,
//! avisa cuando ya se ve (crea el archivo `lista`) y solo entonces se cierra la anterior.
//!
//! En Windows hay un paso más: mientras el instalador escribe, la ventana es del ayudante de relevo.rs (`mientras`).

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use tauri::webview::PageLoadEvent;
use tauri::window::Color;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Theme, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry};

/// Variables con las que la kywai que se cierra le dice a la nueva dónde ponerse y qué archivo crear al verse.
const VAR_SITIO: &str = "KYWAI_VENTANA_SITIO";
const VAR_LISTA: &str = "KYWAI_VENTANA_LISTA";
/// Lo más que se espera a que se vea la ventana nueva antes de cerrar la de antes.
pub const ESPERA_VENTANA: Duration = Duration::from_secs(8);
/// Lo que se le da a la ventana nueva para pintarse antes de cerrar la anterior.
const PINTARSE: Duration = Duration::from_millis(300);
/// Si la página de carga no avisa de que ha cargado, la ventana se enseña igual.
const ENSENAR_IGUAL: Duration = Duration::from_secs(3);

/// Dónde está una ventana, en píxeles de verdad.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Sitio {
    x: i32,
    y: i32,
    ancho: u32,
    alto: u32,
    /// `n` normal, `m` maximizada, `f` pantalla completa.
    modo: char,
}

impl Sitio {
    /// El de una ventana a la vista. None si está minimizada u oculta: ahí no hay nada que mantener.
    pub fn de(w: &WebviewWindow) -> Option<Self> {
        if w.is_minimized().unwrap_or(false) || !w.is_visible().unwrap_or(true) {
            return None;
        }
        let (p, t) = (w.outer_position().ok()?, w.inner_size().ok()?);
        let modo = if w.is_fullscreen().unwrap_or(false) {
            'f'
        } else if w.is_maximized().unwrap_or(false) {
            'm'
        } else {
            'n'
        };
        Some(Self { x: p.x, y: p.y, ancho: t.width, alto: t.height, modo })
    }

    pub fn texto(&self) -> String {
        format!("{},{},{},{},{}", self.x, self.y, self.ancho, self.alto, self.modo)
    }

    pub fn leer(texto: &str) -> Option<Self> {
        let v: Vec<&str> = texto.split(',').collect();
        let [x, y, ancho, alto, modo] = v[..] else { return None };
        let s = Self {
            x: x.parse().ok()?,
            y: y.parse().ok()?,
            ancho: ancho.parse().ok()?,
            alto: alto.parse().ok()?,
            modo: modo.parse().ok().filter(|m| matches!(m, 'n' | 'm' | 'f'))?,
        };
        (s.ancho >= 200 && s.alto >= 200).then_some(s)
    }

    /// Maximizada o a pantalla completa solo se copia la pantalla: el tamaño al restaurarla es el de siempre.
    fn poner(&self, w: &WebviewWindow) {
        let _ = w.set_position(PhysicalPosition::new(self.x, self.y));
        let _ = match self.modo {
            'm' => w.maximize(),
            'f' => w.set_fullscreen(true),
            _ => w.set_size(PhysicalSize::new(self.ancho, self.alto)),
        };
    }
}

/// Lo que dejó dicho la kywai anterior, si esta se abre para seguir donde estaba su ventana.
pub struct Relevo {
    sitio: Sitio,
    lista: PathBuf,
}

/// Lee y borra las variables, para que no lleguen al núcleo ni a lo que lance. Llamar al empezar, antes de crear hilos.
pub fn relevo() -> Option<Relevo> {
    let sitio = std::env::var(VAR_SITIO).ok();
    let lista = std::env::var_os(VAR_LISTA);
    std::env::remove_var(VAR_SITIO);
    std::env::remove_var(VAR_LISTA);
    Some(Relevo { sitio: Sitio::leer(&sitio?)?, lista: lista?.into() })
}

/// Windows anima cada ventana que se abre o se cierra. En un relevo hay dos o tres seguidas en el mismo sitio, y con esa
/// animación se veía como si kywai se cerrara y se abriera (26 dic 2026). Aquí se quita, y la ventana nueva se tapa
/// hasta que está pintada: el cambio de una a otra no se nota. En los demás sistemas no hace nada.
mod relevo_limpio {
    use tauri::WebviewWindow;

    #[cfg(windows)]
    fn poner(w: &WebviewWindow, cual: i32, si: bool) {
        use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
        let Ok(h) = w.hwnd() else { return };
        let v = i32::from(si);
        // SAFETY: el valor vive durante la llamada y su tamaño es el de un BOOL. Con una ventana ya cerrada solo da error.
        unsafe { DwmSetWindowAttribute(h.0 as _, cual as u32, std::ptr::from_ref(&v).cast(), 4) };
    }

    pub fn sin_animacion(_w: &WebviewWindow, _si: bool) {
        #[cfg(windows)]
        poner(_w, windows_sys::Win32::Graphics::Dwm::DWMWA_TRANSITIONS_FORCEDISABLED, _si);
    }

    /// Tapada, la ventana se pinta entera sin que se vea.
    pub fn tapar(_w: &WebviewWindow, _si: bool) {
        #[cfg(windows)]
        poner(_w, windows_sys::Win32::Graphics::Dwm::DWMWA_CLOAK, _si);
    }
}
pub use relevo_limpio::sin_animacion;

/// La orden que abre kywai en `sitio` y crea `lista` cuando ya se ve.
pub fn con_relevo(orden: &mut Command, sitio: &Sitio, lista: &Path) {
    let _ = fs::remove_file(lista);
    orden.env(VAR_SITIO, sitio.texto()).env(VAR_LISTA, lista);
}

/// Espera a que exista `lista`. Si quien tiene que crearlo ya no está (`sigue` da false), no espera más.
pub fn esperar(lista: &Path, max: Duration, mut sigue: impl FnMut() -> bool) -> bool {
    let desde = Instant::now();
    while desde.elapsed() < max {
        if lista.exists() {
            return true;
        }
        if !sigue() {
            return false;
        }
        thread::sleep(Duration::from_millis(40));
    }
    false
}

/// La pantalla de carga: `` (abriendo kywai), `guardando`, `instalando` o `reabriendo` (los pasos de actualizar).
/// `idioma`: el que se veía en kywai la última vez (recordar_apariencia); sin él, la página usa el del sistema.
fn pagina(paso: &str, idioma: Option<&str>) -> String {
    let mut p = "index.html".to_string();
    if let Some(i) = idioma {
        p += &format!("?idioma={i}");
    }
    if !paso.is_empty() {
        p += &format!("#{paso}");
    }
    p
}

/// Lleva una ventana que enseñaba la interfaz a la pantalla de carga, dibujando `ventana` (recordar_ventana).
pub fn cargar(w: &WebviewWindow, paso: &str, ventana: &str) {
    let base = if cfg!(windows) { "http://tauri.localhost" } else { "tauri://localhost" };
    let idioma = idioma_guardado(w.app_handle());
    if let Ok(u) = Url::parse(&format!("{base}/{}", pagina(&format!("{paso}={ventana}"), idioma.as_deref()))) {
        let _ = w.navigate(u);
    }
}

/// Cambia de paso sin volver a cargar la página.
pub fn paso(w: &WebviewWindow, paso: &str) {
    let _ = w.eval(format!("window.kywaiPaso && window.kywaiPaso('{paso}')"));
}

/// Dónde estaba el usuario al actualizar y el contorno de esa vista (src/renderer/src/lib/dondeEstaba.ts).
const ARCHIVO_VENTANA: &str = "ventana.txt";
/// Lo dibuja en la pantalla de carga y en la interfaz mientras no pinta.
const DIBUJO: &str = include_str!("../cargando/dibujo.js");

/// Solo medidas y nombres de vistas: va dentro de un guion y de una dirección.
fn ventana_valida(t: &str) -> bool {
    !t.is_empty() && t.len() < 8000 && t.chars().all(|c| c.is_ascii_alphanumeric() || "|,;.-".contains(c))
}

/// Le pregunta a la interfaz dónde está y lo guarda para la kywai que se abre después. Vacío si no contesta.
pub fn recordar_ventana(w: &WebviewWindow) -> String {
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = w.eval_with_callback(
        "(function () { try { return window.__kywaiVentana ? window.__kywaiVentana() : ''; } catch (e) { return ''; } })()",
        move |r| {
            let _ = tx.send(r);
        },
    );
    let r = rx.recv_timeout(Duration::from_millis(700)).unwrap_or_default();
    let texto = Some(r.trim_matches('"')).filter(|t| ventana_valida(t)).unwrap_or_default().to_string();
    if let Ok(d) = w.app_handle().path().app_data_dir() {
        let _ = fs::write(d.join(ARCHIVO_VENTANA), &texto);
    }
    texto
}

/// Cómo se veía kywai la última vez: `elegida,vista` (p. ej. `oscuro,oscuro`; sin elegir nada, `,claro`). La carga es
/// de otra dirección que la interfaz y no puede leer sus ajustes: sin esto, con el sistema en claro y kywai en oscuro
/// daría un fogonazo blanco al abrir.
const ARCHIVO_APARIENCIA: &str = "apariencia.txt";

/// El idioma en que se veía kywai la última vez: tampoco lo puede leer la carga, y saldría en el del sistema.
const ARCHIVO_IDIOMA: &str = "idioma.txt";

/// Un código de idioma de dos letras: va dentro de una dirección.
fn idioma_valido(t: &str) -> Option<&str> {
    let t = t.trim();
    (t.len() == 2 && t.bytes().all(|b| b.is_ascii_lowercase())).then_some(t)
}

fn idioma_guardado(app: &AppHandle) -> Option<String> {
    let t = fs::read_to_string(app.path().app_data_dir().ok()?.join(ARCHIVO_IDIOMA)).ok()?;
    idioma_valido(&t).map(String::from)
}

/// Los temas de `elegida,vista`: el que se eligió (`None`: el del sistema) y el que se veía.
fn temas(texto: &str) -> Option<(Option<Theme>, Theme)> {
    let tema = |t: &str| match t {
        "claro" => Some(Theme::Light),
        "oscuro" => Some(Theme::Dark),
        _ => None,
    };
    let (elegida, vista) = texto.trim().split_once(',')?;
    Some((tema(elegida), tema(vista)?))
}

fn fondo(t: Theme) -> Color {
    if t == Theme::Dark { Color(0x15, 0x16, 0x18, 255) } else { Color(0xf1, 0xf2, 0xf4, 255) }
}

/// Le pregunta a la interfaz cómo se ve y en qué idioma, y lo apunta para la próxima carga. En otra página no hace nada.
pub fn recordar_apariencia(w: &WebviewWindow) {
    let Ok(datos) = w.app_handle().path().app_data_dir() else {
        return;
    };
    let archivo = datos.join(ARCHIVO_APARIENCIA);
    let v = w.clone();
    let _ = w.eval_with_callback(
        "(function () { try { return (localStorage.getItem('aicowork.apariencia') || '') + ',' + (document.documentElement.dataset.apariencia || '') + ';' + document.documentElement.lang; } catch (e) { return ''; } })()",
        move |r| {
            let r = r.trim_matches('"');
            let (texto, idioma) = r.split_once(';').unwrap_or((r, ""));
            let Some((elegido, visto)) = temas(texto) else {
                return;
            };
            if let Some(i) = idioma_valido(idioma) {
                let _ = fs::write(datos.join(ARCHIVO_IDIOMA), i);
            }
            if fs::read_to_string(&archivo).is_ok_and(|t| t == texto) {
                return;
            }
            let _ = fs::write(&archivo, texto);
            let _ = v.set_theme(elegido);
            let _ = v.set_background_color(Some(fondo(visto)));
        },
    );
}

/// La ventana con la pantalla de carga: nace oculta y se enseña ya pintada. Con `relevo`, en el sitio de la de antes.
pub fn construir<'a, M: Manager<Wry>>(
    app: &'a M,
    en: &str,
    relevo: Option<Relevo>,
    con: impl FnOnce(WebviewWindowBuilder<'a, Wry, M>) -> WebviewWindowBuilder<'a, Wry, M>,
    al_terminar: impl Fn(&WebviewWindow) + Send + Sync + 'static,
) -> tauri::Result<WebviewWindow> {
    // Solo al seguir a otra: en un arranque normal se abre en Inicio.
    let ventana = relevo.as_ref().and_then(|_| fs::read_to_string(app.path().app_data_dir().ok()?.join(ARCHIVO_VENTANA)).ok()).filter(|t| ventana_valida(t));
    let guion = ventana.map_or_else(|| DIBUJO.to_string(), |v| format!("window.__KYWAI_VENTANA__ = '{v}';\n{DIBUJO}"));
    let visto = app.path().app_data_dir().ok().and_then(|d| fs::read_to_string(d.join(ARCHIVO_APARIENCIA)).ok()).and_then(|t| temas(&t));
    let idioma = idioma_guardado(app.app_handle());
    let base = WebviewWindowBuilder::new(app, "main", WebviewUrl::App(pagina(en, idioma.as_deref()).into()))
        .initialization_script(guion)
        .theme(visto.and_then(|(elegido, _)| elegido))
        .title("kywai")
        .inner_size(1280.0, 820.0)
        .min_inner_size(900.0, 600.0)
        .visible(false);
    let (sitio, lista) = relevo.map(|r| (r.sitio, r.lista)).unzip();
    let hecho = Arc::new(AtomicBool::new(false));
    let ensenar = move |w: WebviewWindow| {
        if hecho.swap(true, Ordering::SeqCst) {
            return;
        }
        let lista = lista.clone();
        thread::spawn(move || {
            let Some(lista) = lista else {
                let _ = w.show();
                let _ = w.set_focus();
                return;
            };
            sin_animacion(&w, true);
            relevo_limpio::tapar(&w, true);
            let _ = w.show();
            // Unos fotogramas para pintarse: tapada en Windows, encima de la de antes en los demás.
            thread::sleep(PINTARSE);
            relevo_limpio::tapar(&w, false);
            let _ = w.set_focus();
            thread::sleep(Duration::from_millis(100));
            let _ = fs::write(&lista, "");
        });
    };
    let al_cargar = ensenar.clone();
    let w = con(base).on_page_load(move |w, p| {
        if p.event() == PageLoadEvent::Finished {
            al_cargar(w.clone());
            al_terminar(&w);
        }
    })
    .build()?;
    // El color de detrás de la página: sin él, al pasar de la carga a la interfaz hay un fogonazo blanco.
    // Linux no siempre sabe el tema del sistema: ahí vale más el que se vio la última vez.
    let tema = match visto {
        Some((Some(t), _)) => t,
        Some((None, t)) if cfg!(target_os = "linux") => t,
        _ => w.theme().unwrap_or(Theme::Light),
    };
    let _ = w.set_background_color(Some(fondo(tema)));
    if let Some(sitio) = sitio {
        sitio.poner(&w);
    }
    let igual = w.clone();
    thread::spawn(move || {
        thread::sleep(ENSENAR_IGUAL);
        ensenar(igual);
    });
    Ok(w)
}

/// La app de Mac (`…/kywai.app`) a la que pertenece un ejecutable. None si no va dentro de una (compilando, por ejemplo).
#[cfg(any(target_os = "macos", test))]
fn app_de_mac(exe: &Path) -> Option<&Path> {
    let app = exe.ancestors().nth(3)?;
    (app.extension()? == "app" && exe.parent()?.ends_with("Contents/MacOS")).then_some(app)
}

/// La orden que le pide a macOS que abra `app`, con los argumentos y las variables de `directa`. Hace falta `-n`: la
/// kywai de antes sigue abierta hasta que se ve la nueva.
#[cfg(any(target_os = "macos", test))]
fn con_open(app: &Path, directa: &Command) -> Command {
    let mut orden = Command::new("/usr/bin/open");
    orden.arg("-n").arg(app);
    for (k, v) in directa.get_envs() {
        if let Some(v) = v {
            let mut par = k.to_os_string();
            par.push("=");
            par.push(v);
            orden.arg("--env").arg(par);
        }
    }
    if directa.get_args().next().is_some() {
        orden.arg("--args").args(directa.get_args());
    }
    orden
}

/// Lanza la kywai nueva. Devuelve cómo saber si sigue viva, o None si no se pudo abrir.
///
/// En Mac la abre el sistema, como desde el Dock. Si la lanza la de antes, macOS no da la de antes por cerrada mientras
/// viva la nueva (`lsappinfo`: «exited-with-subordinates»), las cuenta como dos y el Dock pone otro icono en cada
/// actualización (29 dic 2026). Si el sistema no puede, se lanza directamente: mejor un icono de más que ninguna.
fn lanzar(mut orden: Command) -> Option<Box<dyn FnMut() -> bool>> {
    #[cfg(target_os = "macos")]
    if let Some(app) = app_de_mac(Path::new(orden.get_program())) {
        if con_open(app, &orden).status().is_ok_and(|s| s.success()) {
            // Ya no es hija de esta: solo queda esperar a que se vea.
            return Some(Box::new(|| true));
        }
    }
    let mut hija = orden.spawn().ok()?;
    Some(Box::new(move || matches!(hija.try_wait(), Ok(None))))
}

/// La orden que abre otra kywai igual que esta.
fn orden_otra(app: &AppHandle) -> Option<Command> {
    let mut orden = Command::new(tauri::process::current_binary(&app.env()).ok()?);
    orden.args(app.env().args_os.into_iter().skip(1));
    Some(orden)
}

/// Abre otra kywai donde está esta y espera a que se vea. Quien llama se cierra justo después. Devuelve si se abrió.
pub fn abrir_otra(app: &AppHandle, sitio: &Sitio) -> bool {
    let Some(mut orden) = orden_otra(app) else {
        return false;
    };
    if let Some(w) = app.get_webview_window("main") {
        paso(&w, "reabriendo");
    }
    // El turno de «ya hay una abierta», que solo puede tener una (los atajos del teclado los pide la nueva más tarde).
    tauri_plugin_single_instance::destroy(app);
    let lista = std::env::temp_dir().join(format!("kywai-ventana-{}", std::process::id()));
    con_relevo(&mut orden, sitio, &lista);
    let Some(sigue) = lanzar(orden) else {
        return false;
    };
    esperar(&lista, ESPERA_VENTANA, sigue);
    let _ = fs::remove_file(&lista);
    true
}

/// Lo mismo sin ventana a la vista (minimizada u oculta), en Mac: `restart` de Tauri también la lanzaría desde esta.
#[cfg(target_os = "macos")]
pub fn abrir_otra_sin_sitio(app: &AppHandle) -> bool {
    let Some(orden) = orden_otra(app) else {
        return false;
    };
    tauri_plugin_single_instance::destroy(app);
    lanzar(orden).is_some()
}

/// Hace `trabajo` con una ventana a la vista en `sitio`, y sale al terminar. El trabajo manda: si la ventana no se
/// puede abrir, o la cierran, sigue igual hasta el final. `trabajo` recibe cómo cambiar el paso que se enseña.
#[cfg(any(windows, test))]
#[cfg_attr(test, allow(dead_code))]
pub fn mientras(
    contexto: impl FnOnce() -> tauri::Context<Wry>,
    sitio: Sitio,
    lista: PathBuf,
    trabajo: impl FnOnce(&dyn Fn(&str)) + Send + 'static,
) {
    use std::sync::Mutex;
    use tauri::{RunEvent, WindowEvent};
    let ventana: Arc<Mutex<Option<AppHandle>>> = Arc::default();
    let puesta = ventana.clone();
    let (aviso, sin_ventana) = (lista.clone(), lista.clone());
    let hilo = thread::spawn(move || {
        trabajo(&|en| {
            if let Some(w) = ventana.lock().unwrap().as_ref().and_then(|a| a.get_webview_window("main")) {
                paso(&w, en);
            }
        });
        if let Some(a) = ventana.lock().unwrap().as_ref() {
            a.exit(0);
        }
    });
    // Un fallo de Tauri al arrancar es un «panic» en este hilo: no puede llevarse por delante la instalación.
    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let app = tauri::Builder::default()
            .setup(move |app| {
                *puesta.lock().unwrap() = Some(app.handle().clone());
                // Datos aparte: la carpeta de WebView2 de kywai la va a abrir la nueva mientras esta sigue a la vista.
                let datos = std::env::temp_dir().join("kywai-ventana-webview");
                if construir(app, "instalando", Some(Relevo { sitio, lista }), |b| b.data_directory(datos), |_| {}).is_err() {
                    // Sin ventana: que la de antes no se quede esperándola.
                    let _ = fs::write(&sin_ventana, "");
                }
                Ok(())
            })
            .build(contexto());
        if let Ok(app) = app {
            app.run(|app, ev| match ev {
                RunEvent::WindowEvent { event: WindowEvent::CloseRequested { api, .. }, .. } => {
                    api.prevent_close();
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.hide();
                    }
                }
                RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
                _ => {}
            });
        }
    }));
    // Aquí se llega sin ventana (no se pudo abrir) o al acabar: que nadie se quede esperándola.
    let _ = fs::write(&aviso, "");
    let _ = hilo.join();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn el_sitio_va_y_vuelve() {
        let s = Sitio { x: -1920, y: 30, ancho: 1280, alto: 820, modo: 'm' };
        assert_eq!(Sitio::leer(&s.texto()), Some(s));
    }

    #[test]
    fn en_mac_la_nueva_la_abre_el_sistema() {
        let exe = Path::new("/Applications/kywai.app/Contents/MacOS/kywai");
        let app = app_de_mac(exe).unwrap();
        assert_eq!(app, Path::new("/Applications/kywai.app"));
        assert_eq!(app_de_mac(Path::new("/src-tauri/target/debug/kywai")), None);
        assert_eq!(app_de_mac(Path::new("/x.app/a/b/kywai")), None);

        let textos = |c: &Command| c.get_args().map(|a| a.to_string_lossy().into_owned()).collect::<Vec<_>>();
        let mut directa = Command::new(exe);
        assert_eq!(textos(&con_open(app, &directa)), ["-n", "/Applications/kywai.app"]);
        directa.arg("--uno").env(VAR_SITIO, "0,0,1280,820,n").env_remove("OTRA");
        let orden = con_open(app, &directa);
        assert_eq!(orden.get_program(), "/usr/bin/open");
        assert_eq!(textos(&orden), ["-n", "/Applications/kywai.app", "--env", "KYWAI_VENTANA_SITIO=0,0,1280,820,n", "--args", "--uno"]);
    }

    #[test]
    fn la_apariencia_guardada() {
        assert_eq!(temas("oscuro,oscuro"), Some((Some(Theme::Dark), Theme::Dark)));
        assert_eq!(temas(",claro\n"), Some((None, Theme::Light)));
        for t in ["", ",", "oscuro,", "null"] {
            assert_eq!(temas(t), None, "{t}");
        }
    }

    #[test]
    fn la_carga_sale_en_el_idioma_de_kywai() {
        assert_eq!(pagina("", None), "index.html");
        assert_eq!(pagina("", Some("es")), "index.html?idioma=es");
        assert_eq!(pagina("instalando", Some("hi")), "index.html?idioma=hi#instalando");
        assert_eq!(idioma_valido("es\n"), Some("es"));
        for t in ["", "e", "ES", "es&x", "#a", "null"] {
            assert_eq!(idioma_valido(t), None, "{t}");
        }
    }

    #[test]
    fn la_ventana_guardada_no_cuela_codigo() {
        assert!(ventana_valida("chats|tasks||1280,820|0,67,1280,0,0;20,80,200,300,12"));
        for t in ["", "null'", "a';alert(1)//", "a b", "<x>"] {
            assert!(!ventana_valida(t), "{t}");
        }
    }

    #[test]
    fn un_sitio_raro_no_vale() {
        for t in ["", "1,2,3", "0,0,10,10,n", "0,0,900,600,z", "a,0,900,600,n", "0,0,900,600,n,1"] {
            assert_eq!(Sitio::leer(t), None, "{t}");
        }
    }

    #[test]
    fn se_espera_a_la_ventana_solo_hasta_el_tope() {
        let f = std::env::temp_dir().join(format!("kywai-lista-{}", std::process::id()));
        let _ = fs::remove_file(&f);
        assert!(!esperar(&f, Duration::from_millis(60), || true));
        fs::write(&f, "").unwrap();
        assert!(esperar(&f, Duration::from_millis(60), || true));
        let _ = fs::remove_file(&f);
        // Si la otra kywai se ha ido, no se espera.
        assert!(!esperar(&f, Duration::from_secs(60), || false));
        let _ = fs::remove_file(&f);
    }
}
