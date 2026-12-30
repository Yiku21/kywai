//! kywai 2.0, escritorio: la ventana es de Tauri y todo lo demás lo hace el núcleo de kywai, que corre aparte sin
//! pantalla y sirve la interfaz y su API por HTTP en 127.0.0.1 (el mismo acceso web que usan el navegador y el móvil).
//!
//! El núcleo es el código de kywai (src/main) compilado para Node (`npm run build:nucleo`), arrancado con
//! `--headless`. Delante va una puerta en Rust (pasarela.rs):
//! la ventana habla con ella, y lo que no está portado pasa al núcleo. Cuando no pase nada, el núcleo sobra.

use std::fs;
use std::io::Write;
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

mod actualizar;
mod atajos;
mod bajar;
mod capa;
mod escape;
mod origen;
mod pasarela;
#[cfg(any(windows, test))]
mod relevo;
mod ventana;

use tauri::{AppHandle, Manager, RunEvent, Url, WebviewWindow};

use origen::{es_espacio, DOMINIO_NUBE, HOST_EQUIPO, HOST_ESPACIO, HOST_PORTAL, HOST_VOLVER};

/// La carpeta de datos que crea el núcleo dentro de la que le damos (src/main/dataDir.ts: DATA_FOLDER_NAME).
const CARPETA_NUCLEO: &str = "AI Cowork";
/// Donde el núcleo deja el código de acceso al arrancar sin pantalla (src/main/headless.ts: ACCESS_FILE).
const ARCHIVO_ACCESO: &str = "acceso-servidor.txt";
/// El espacio de kywai Cloud que abre la ventana, si se eligió «Usar kywai Cloud en esta app» (src/main/nubeCliente.ts).
const ARCHIVO_NUBE: &str = "nube-cliente.json";
/// Lo más que esperamos a que el núcleo conteste antes de dar el arranque por fallido.
const ESPERA_MAX: Duration = Duration::from_secs(120);

/// El proceso del núcleo, para cerrarlo con la ventana.
struct Nucleo(Mutex<Option<Child>>);

/// Cómo llamar al núcleo desde aquí: su puerto, el archivo de su código de acceso y el código del arranque.
struct Llamada(Mutex<Option<(u16, PathBuf, String)>>);

/// Capacidad en memoria del último origen principal propio; una web anterior no puede reutilizar la suya.
struct Ordenes(Mutex<Option<(String, String)>>);

/// Lo que pide «Manos libres» al núcleo: encender o apagar el logo y, si viene, el pase para enlazar este PC.
fn argumentos_manos(url: &Url) -> String {
    let mut on = false;
    let mut origen = String::new();
    let mut pase = String::new();
    for (k, v) in url.query_pairs() {
        match k.as_ref() {
            "on" => on = v == "1",
            "origin" => origen = v.chars().take(200).collect(),
            "pass" => pase = v.chars().take(128).collect(),
            _ => {}
        }
    }
    if on && !origen.is_empty() && !pase.is_empty() {
        format!("[true,{},{}]", serde_json_str(&origen), serde_json_str(&pase))
    } else {
        format!("[{on}]")
    }
}

/// «Usar los modelos de este ordenador»: encender (con el pase), apagar o, sin `on`, solo preguntar cómo está.
fn argumentos_modelos(url: &Url) -> String {
    if url.query_pairs().any(|(k, _)| k == "on") {
        argumentos_manos(url)
    } else {
        "[]".into()
    }
}

/// El JSON del cuerpo de una respuesta HTTP del núcleo, venga entero o a trozos (chunked). Se vuelve a escribir con
/// serde_json: así a la página solo le llega JSON bien formado.
fn json_de_respuesta(r: &str) -> Option<String> {
    let cuerpo = &r[r.find("\r\n\r\n")? + 4..];
    let v: serde_json::Value = serde_json::from_str(cuerpo.get(cuerpo.find('{')?..=cuerpo.rfind('}')?)?).ok()?;
    Some(v.to_string())
}

/// POST a `/api/call/<metodo>` del núcleo con su código de acceso (como hace la ventana). Devuelve el estado HTTP.
fn llamar_nucleo(puerto: u16, codigo: &str, metodo: &str, args: &str) -> std::io::Result<u16> {
    let r = pedir_nucleo(puerto, codigo, metodo, args)?;
    Ok(r.split_whitespace().nth(1).and_then(|c| c.parse().ok()).unwrap_or(0))
}

/// Lo mismo, con la respuesta entera (cabeceras y cuerpo).
fn pedir_nucleo(puerto: u16, codigo: &str, metodo: &str, args: &str) -> std::io::Result<String> {
    use std::io::Read;
    let cuerpo = format!("{{\"args\":{args}}}");
    let mut s = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], puerto)), Duration::from_secs(3))?;
    s.set_read_timeout(Some(Duration::from_secs(30)))?;
    write!(
        s,
        "POST /api/call/{metodo} HTTP/1.1\r\nHost: 127.0.0.1:{puerto}\r\nAuthorization: Bearer {codigo}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{cuerpo}",
        cuerpo.len()
    )?;
    let mut r = String::new();
    let _ = s.read_to_string(&mut r);
    Ok(r)
}

/// Windows: mete el núcleo en un «Job Object» que muere con esta ventana. Si kywai.exe se cierra de golpe (Administrador
/// de tareas, Stop-Process, un cuelgue), Windows cierra el núcleo y todo lo que lanzó; sin esto quedaban huérfanos.
/// El job no se cierra nunca a propósito: su asa se libera sola cuando termina este proceso, y eso mata a los hijos.
#[cfg(windows)]
fn atar_a_la_ventana(hijo: &Child) -> Result<(), String> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    // SAFETY: llamadas a la API de Windows con punteros a datos locales válidos durante la llamada.
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() {
            return Err("CreateJobObjectW falló".into());
        }
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let ok = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        if ok == 0 {
            return Err("SetInformationJobObject falló".into());
        }
        if AssignProcessToJobObject(job, hijo.as_raw_handle() as _) == 0 {
            return Err("AssignProcessToJobObject falló".into());
        }
    }
    Ok(())
}

#[cfg(not(windows))]
fn atar_a_la_ventana(_hijo: &Child) -> Result<(), String> {
    Ok(())
}

/// Un puerto libre en 127.0.0.1: así no chocamos con el acceso web de otro kywai abierto en este equipo.
fn puerto_libre() -> std::io::Result<u16> {
    let l = TcpListener::bind("127.0.0.1:0")?;
    Ok(l.local_addr()?.port())
}

/// ¿Están libres `p` y el siguiente (ahí abre el núcleo su versión HTTPS propia)?
fn par_libre(p: u16) -> bool {
    p < u16::MAX
        && TcpListener::bind(("127.0.0.1", p)).is_ok()
        && TcpListener::bind(("127.0.0.1", p + 1)).is_ok()
}

/// Archivo (en la carpeta de datos del núcleo) con el puerto de la vez anterior.
const ARCHIVO_PUERTO: &str = "puerto.txt";

/// Puerto para el núcleo: libre él y el siguiente, y fuera de los puertos que el sistema reparte solo (desde 49152),
/// para que ninguna conexión de salida se quede el siguiente mientras arranca. Repite el de la vez anterior si está
/// libre: así los enlaces de «Acceso desde otros dispositivos» (Órbita, el portátil) siguen valiendo tras reiniciar.
fn puerto_nucleo(anterior: Option<u16>) -> std::io::Result<u16> {
    if let Some(p) = anterior.filter(|p| (47820..48820).contains(p) && par_libre(*p)) {
        return Ok(p);
    }
    let inicio = 47820 + (std::process::id() % 500) as u16 * 2;
    for i in 0..600u16 {
        let p = 47820 + (inicio - 47820 + i * 2) % 1000;
        if par_libre(p) {
            return Ok(p);
        }
    }
    puerto_libre()
}

/// El puerto que se usó la vez anterior, si se guardó.
fn puerto_guardado(datos: &Path) -> Option<u16> {
    fs::read_to_string(datos.join(ARCHIVO_PUERTO)).ok()?.trim().parse().ok()
}

/// Archivo (en la carpeta de datos del núcleo) con el puerto de la puerta (la dirección que abre la ventana).
const ARCHIVO_PUERTA: &str = "puerta.txt";

/// Lo que escribe `registrar` cuando abre la puerta; de ahí sacamos el puerto de antes de que existiera puerta.txt.
const AVISO_PUERTA: &str = "puerta en Rust en el puerto ";

/// El puerto de la puerta de la vez anterior: el de puerta.txt o, si aún no existe (versiones anteriores), el último
/// que quedó apuntado en ventana.log.
fn puerta_guardada(datos: &Path) -> Option<u16> {
    if let Some(p) = fs::read_to_string(datos.join(ARCHIVO_PUERTA)).ok().and_then(|t| t.trim().parse().ok()) {
        return Some(p);
    }
    let log = fs::read_to_string(datos.join("ventana.log")).ok()?;
    log.lines().rev().find_map(|l| {
        let resto = &l[l.find(AVISO_PUERTA)? + AVISO_PUERTA.len()..];
        resto.split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()
    })
}

/// Puerto de la puerta. La ventana guarda sus ajustes (idioma, atajos, vista…) por dirección, y 127.0.0.1:<puerto>
/// es otra dirección si cambia el puerto: con uno nuevo en cada arranque, al actualizar o reiniciar se perdían. Por eso
/// repite el de la vez anterior si está libre; si no, uno fijo entre los del núcleo y los que reparte el sistema.
fn elegir_puerto_puerta(anterior: Option<u16>) -> std::io::Result<u16> {
    let libre = |p: u16| p > 1024 && TcpListener::bind(("127.0.0.1", p)).is_ok();
    if let Some(p) = anterior.filter(|p| libre(*p)) {
        return Ok(p);
    }
    (48830..49150u16).find(|p| libre(*p)).map_or_else(puerto_libre, Ok)
}

/// Espera a que se quede libre un puerto, como mucho `max`.
fn esperar_puerto(p: u16, max: Duration) {
    let desde = Instant::now();
    while desde.elapsed() < max && TcpListener::bind(("127.0.0.1", p)).is_err() {
        thread::sleep(Duration::from_millis(100));
    }
}

/// Carpeta del repo de kywai (en desarrollo, la de encima de src-tauri). KYWAI_REPO la cambia.
fn carpeta_repo() -> PathBuf {
    std::env::var_os("KYWAI_REPO")
        .map(PathBuf::from)
        .unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")).join(".."))
}

/// Windows: Tauri da la carpeta de recursos como `\\?\D:\...`, y Node no arranca un script con esa ruta (EISDIR en
/// lstat 'D:'). La quitamos: `\\?\UNC\servidor\...` pasa a `\\servidor\...` y `\\?\D:\...` a `D:\...`.
fn sin_prefijo_largo(ruta: &Path) -> PathBuf {
    let texto = ruta.to_string_lossy();
    if let Some(resto) = texto.strip_prefix(r"\\?\UNC\") {
        PathBuf::from(format!(r"\\{resto}"))
    } else if let Some(resto) = texto.strip_prefix(r"\\?\") {
        PathBuf::from(resto)
    } else {
        ruta.to_path_buf()
    }
}
/// Instalado (`npm run instalador`): el Node y el núcleo que lleva dentro, en <recursos>/nucleo/node y
/// <recursos>/nucleo/app (scripts/empaquetar-nucleo.mjs). Devuelve (node, carpeta de la app) si están los dos.
fn nucleo_empaquetado(recursos: &Path) -> Option<(PathBuf, PathBuf)> {
    let base = sin_prefijo_largo(recursos).join("nucleo");
    let node = base
        .join("node")
        .join(if cfg!(windows) { "node.exe" } else { "node" });
    let app = base.join("app");
    (node.is_file() && app.join("out").join("nucleo").join("index.js").is_file())
        .then_some((node, app))
}

/// La orden que arranca el núcleo: el que viene instalado con kywai 2.0 (nucleo_empaquetado). Si no, en desarrollo, el núcleo para Node (`npm run
/// build:nucleo` deja out/nucleo/index.js) con el `node` del sistema (KYWAI_NODE lo cambia).
fn orden_nucleo(recursos: Option<&Path>) -> Result<Command, String> {
    if let Some((node, app)) = recursos.and_then(nucleo_empaquetado) {
        let mut c = Command::new(node);
        c.arg(app.join("out").join("nucleo").join("index.js"))
            .arg("--headless")
            .env("KYWAI_TAURI", "1")
            // whatsNew.ts: es la app instalada (enseña «Novedades» al actualizarse; en desarrollo no).
            .env("KYWAI_INSTALADA", "1")
            // sistema.ts: la carpeta de la app (out/renderer, package.json) es esta y no la de encima de index.js.
            .env("KYWAI_REPO", &app)
            .current_dir(&app);
        return Ok(c);
    }
    let repo = carpeta_repo();
    let nucleo = repo.join("out").join("nucleo").join("index.js");
    if nucleo.exists() {
        let node = std::env::var_os("KYWAI_NODE").unwrap_or_else(|| "node".into());
        let mut c = Command::new(node);
        // KYWAI_TAURI=1: el núcleo sabe que su ventana es esta y no la de un navegador (KYWAI_TAURI en src/main).
        c.arg(&nucleo)
            .arg("--headless")
            .env("KYWAI_TAURI", "1")
            .current_dir(&repo);
        return Ok(c);
    }
    Err(format!(
        "No encuentro el núcleo (out/nucleo/index.js) en {}. Ejecuta «npm run build:nucleo» en el repo.",
        repo.display()
    ))
}

/// El ejecutable de esta app para abrirla al iniciar sesión: en Linux la AppImage (no la carpeta donde se monta).
fn exe_de_kywai() -> std::ffi::OsString {
    std::env::var_os("APPIMAGE")
        .filter(|a| !a.is_empty())
        .or_else(|| std::env::current_exe().ok().map(PathBuf::into_os_string))
        .unwrap_or_default()
}

/// Arranca el núcleo sin pantalla, con su propia carpeta de datos y el puerto que le damos. Su salida va a nucleo.log.
fn arrancar_nucleo(datos: &Path, puerto: u16, recursos: Option<&Path>) -> Result<Child, String> {
    let mut orden = orden_nucleo(recursos)?;
    fs::create_dir_all(datos).map_err(|e| format!("No pude crear {}: {e}", datos.display()))?;
    let log = fs::File::create(datos.join("nucleo.log"))
        .map_err(|e| format!("No pude crear nucleo.log: {e}"))?;
    let log_err = log.try_clone().map_err(|e| e.to_string())?;
    orden
        .env("KYWAI_HEADLESS", "1")
        .env("KYWAI_PUERTO", puerto.to_string())
        // inicioSesion.ts: «Abrir kywai al iniciar sesión» abre esta app (la AppImage en Linux), no el núcleo.
        .env("KYWAI_EXE", exe_de_kywai())
        // Carpeta de datos aparte (src/main/dataDir.ts): nunca tocar la del kywai que ya tienes instalado.
        .env("KYWAI_APPDATA_PRUEBAS", datos)
        .stdin(Stdio::null())
        .stdout(Stdio::from(log))
        .stderr(Stdio::from(log_err));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        orden.creation_flags(CREATE_NO_WINDOW);
    }
    orden
        .spawn()
        .map_err(|e| format!("No pude arrancar el núcleo: {e}"))
}

/// Espera a que el núcleo deje su código de acceso y conteste en el puerto. Devuelve el código.
fn esperar_nucleo(app: &AppHandle, acceso: &Path, puerto: u16) -> Result<String, String> {
    let inicio = Instant::now();
    let dir = SocketAddr::from(([127, 0, 0, 1], puerto));
    while inicio.elapsed() < ESPERA_MAX {
        if let Some(n) = app.try_state::<Nucleo>() {
            if let Some(hijo) = n.0.lock().unwrap().as_mut() {
                if let Ok(Some(estado)) = hijo.try_wait() {
                    return Err(format!(
                        "El núcleo se cerró al arrancar ({estado}). Mira nucleo.log."
                    ));
                }
            }
        }
        let codigo = fs::read_to_string(acceso)
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        if !codigo.is_empty()
            && TcpStream::connect_timeout(&dir, Duration::from_millis(300)).is_ok()
        {
            return Ok(codigo);
        }
        thread::sleep(Duration::from_millis(250));
    }
    Err("El núcleo tardó demasiado en arrancar. Mira nucleo.log.".into())
}

/// Dice en la pantalla de carga (cargando/index.html) por qué kywai no se ha podido abrir.
fn avisar(win: &WebviewWindow, texto: &str) {
    let js = format!(
        "window.kywaiAviso && window.kywaiAviso({});",
        serde_json_str(texto)
    );
    let _ = win.eval(&js);
}

/// Un texto como literal de JavaScript (sin traer serde_json solo para esto).
fn serde_json_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '<' => out.push_str("\\u003c"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// Por donde la ventana entra en el espacio con un pase nuevo (NUBE_ENTRAR en src/main/webServer.ts).
const ENTRAR_NUBE: &str = "/__kywai/entrar-nube";

/// El código de acceso vigente: el de su archivo (cambia con «Generar otro código») o, si no está, el del arranque.
fn codigo_vigente(acceso: &Path, arranque: String) -> String {
    fs::read_to_string(acceso).map(|t| t.trim().to_string()).ok().filter(|t| !t.is_empty()).unwrap_or(arranque)
}

/// El espacio guardado en `nube-cliente.json`, si lo hay y es de kywai Cloud.
fn espacio_guardado(archivo: &Path) -> Option<Url> {
    let texto = fs::read_to_string(archivo).ok()?;
    let datos: serde_json::Value = serde_json::from_str(&texto).ok()?;
    let url = Url::parse(datos.get("origin")?.as_str()?).ok()?;
    (es_espacio(&url) && matches!(url.path(), "" | "/") && url.query().is_none()).then_some(url)
}

/// Lo que se mete en cada página de la ventana: en tu espacio de kywai Cloud, un botón «Este equipo» para volver.
fn guion_este_equipo() -> String {
    format!(
        r#"(function () {{
  if (window.top !== window) return;
  if (window.top === window) {{
    // Si un marco ajeno intenta navegar el marco superior, no dispone de allow-top-navigation.
    var aislar = function (raiz) {{
      if (!raiz) return;
      var iframes = raiz.querySelectorAll ? raiz.querySelectorAll('iframe') : [];
      for (var i = 0; i < iframes.length; i++) {{
        var f = iframes[i];
        if (!f.hasAttribute('sandbox')) f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-presentation');
      }}
    }};
    aislar(document);
    if (document.addEventListener) document.addEventListener('DOMContentLoaded', function () {{ aislar(document); }});
    if (window.MutationObserver) {{
      var observador = new MutationObserver(function (cambios) {{
        for (var i = 0; i < cambios.length; i++) {{
          for (var j = 0; j < cambios[i].addedNodes.length; j++) aislar(cambios[i].addedNodes[j]);
        }}
      }});
      observador.observe(document.documentElement || document, {{ subtree: true, childList: true }});
    }}
  }}
  // Esta ventana entiende los avisos de «Manos libres» (kywai-equipo.invalid): sin esto, la página no los manda (una
  // ventana más vieja enseñaría «no se encuentra la página»).
  window.__KYWAI_MANOS__ = 1;
  // …y «Usar los modelos de este ordenador» (kywai-equipo.invalid/modelos), que contesta en window.__kywaiModelos.
  window.__KYWAI_MODELOS__ = 1;
  // …y abrir los ajustes del micrófono de este ordenador (kywai-equipo.invalid/microfono).
  window.__KYWAI_AJUSTES_MICRO__ = 1;
  var h = location.hostname;
  // En tu espacio y en Mi cuenta (donde se inicia sesión para abrirlo).
  var espacio = h.slice(-{largo}) === '.{dominio}';
  if (location.protocol !== 'https:' || (!espacio && h !== '{portal}')) return;
  // La interfaz de tu espacio sabe así que está dentro de la app (y puede usar tu ordenador, p. ej. «Manos libres»).
  window.__KYWAI_EN_APP__ = true;
  // …y que esta app se actualiza junto con tu espacio: «Actualizar ahora» pone al día los dos (actualizar-app.invalid).
  window.__KYWAI_APP_ACTUALIZA__ = true;
  // En tu espacio, nada encima de la pantalla: «Volver a este equipo» está en Ajustes → General → Tus datos.
  // El botón flotante queda solo en Mi cuenta, para salir si no quieres iniciar sesión.
  if (espacio) {{ window.__KYWAI_NUBE_EN_LA_APP__ = true; return; }}
  var l = (navigator.language || 'es').slice(0, 2).toLowerCase();
  var tx = {{ es: 'Este equipo', en: 'This computer', pt: 'Este computador', fr: 'Cet ordinateur', hi: 'यह कंप्यूटर', zh: '这台电脑' }}[l] || 'This computer';
  var ti = {{ es: 'Volver a usar kywai en este equipo', en: 'Use kywai on this computer again', pt: 'Voltar a usar o kywai neste computador', fr: 'Revenir à kywai sur cet ordinateur', hi: 'इस कंप्यूटर पर kywai फिर से इस्तेमाल करें', zh: '回到在这台电脑上使用 kywai' }}[l] || 'Use kywai on this computer again';
  function poner() {{
    if (document.getElementById('kywai-este-equipo')) return;
    var a = document.createElement('a');
    a.id = 'kywai-este-equipo';
    a.href = 'https://{volver}/';
    a.addEventListener('click', function (e) {{ e.preventDefault(); window.__KYWAI_ORDEN_NATIVA__(a.href); }});
    a.textContent = '← ' + tx;
    a.title = ti;
    a.setAttribute('style', 'position:fixed;left:12px;bottom:12px;z-index:2147483647;padding:6px 12px;border-radius:999px;font:500 12px/1.4 system-ui,sans-serif;color:#f4f4f5;background:rgba(24,24,27,.82);border:1px solid rgba(255,255,255,.14);text-decoration:none;backdrop-filter:blur(6px)');
    document.body.appendChild(a);
  }}
  if (document.body) poner(); else document.addEventListener('DOMContentLoaded', poner);
}})();"#,
        largo = DOMINIO_NUBE.len() + 1,
        dominio = DOMINIO_NUBE,
        volver = HOST_VOLVER,
        portal = HOST_PORTAL,
    )
}

/// La puerta de este equipo: la ventana vuelve aquí al pulsar «Este equipo» en la nube.
struct Puerta(Mutex<Option<u16>>);

/// Cierra el núcleo y lo que haya lanzado (agentes, servidores). En Windows, con todo su árbol de procesos.
fn cerrar_nucleo(app: &AppHandle) {
    let Some(n) = app.try_state::<Nucleo>() else {
        return;
    };
    let Some(mut hijo) = n.0.lock().unwrap().take() else {
        return;
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("taskkill")
            .args(["/PID", &hijo.id().to_string(), "/T", "/F"])
            .creation_flags(0x0800_0000)
            .status();
    }
    let _ = hijo.kill();
    let _ = hijo.wait();
}

/// «Instalar y reiniciar»: cierra el núcleo, instala en silencio y vuelve a abrir kywai, con la ventana siempre a la
/// vista (ventana.rs). En Windows instala y reabre el ayudante, y este proceso sale dentro de `instalar`; en Mac y Linux
/// se hace aquí. Si la instalación falla, también se reabre, para que el núcleo vuelva a arrancar.
fn instalar_ya(app: &AppHandle) {
    let win = app.get_webview_window("main");
    let sitio = win.as_ref().and_then(ventana::Sitio::de);
    if let Some(w) = &win {
        ventana::sin_animacion(w, true);
        ventana::recordar_apariencia(w);
        let donde = ventana::recordar_ventana(w);
        ventana::cargar(w, "guardando", &donde);
    }
    if let Ok(d) = app.path().app_data_dir() {
        let como = if sitio.is_some() { "con la ventana a la vista" } else { "sin ventana a la vista" };
        registrar(&d.join("nucleo"), &format!("instalo y reabro, {como}"));
    }
    // Que se vea la pantalla de carga antes de cerrar el núcleo, que es quien sirve la interfaz.
    thread::sleep(Duration::from_millis(1200));
    cerrar_nucleo(app);
    if let Some(w) = &win {
        ventana::paso(w, "instalando");
    }
    if let Some(t) = actualizar::instalar(app, true, sitio.as_ref()) {
        if let Ok(d) = app.path().app_data_dir() {
            registrar(&d.join("nucleo"), &t);
        }
    }
    if sitio.is_some_and(|s| ventana::abrir_otra(app, &s)) {
        std::process::exit(0);
    }
    #[cfg(target_os = "macos")]
    if ventana::abrir_otra_sin_sitio(app) {
        std::process::exit(0);
    }
    app.restart();
}

/// Contesta a la página de tu espacio cómo va la actualización de esta app (`window.__kywaiEstadoApp`).
async fn contestar_estado(app: &AppHandle) {
    let estado = actualizar::estado_para_la_pagina(app).await;
    if let Some(w) = app.get_webview_window("main") {
        let js = format!(
            "window.__kywaiEstadoApp && window.__kywaiEstadoApp({})",
            estado
        );
        let _ = w.eval(&js);
    }
}

/// Ya hay una «Actualizar ahora» de la app en marcha (descargando para instalar al terminar).
static ACTUALIZANDO_APP: AtomicBool = AtomicBool::new(false);
/// Sin versión nueva a la vista en este tiempo, se deja (no había nada que poner).
const SIN_VERSION_NUEVA: Duration = Duration::from_secs(30);
/// Lo más que se espera a que termine la descarga.
const DESCARGA_MAXIMA: Duration = Duration::from_secs(30 * 60);

/// «Actualizar ahora» desde tu espacio: descarga la versión nueva de esta app y, en cuanto está, la instala en
/// silencio y kywai se vuelve a abrir sola (en tu espacio). Si no hay versión nueva, no hace nada.
fn actualizar_app_sola(app: &AppHandle) {
    if ACTUALIZANDO_APP.swap(true, Ordering::SeqCst) {
        return;
    }
    if !actualizar::hay_lista(app) {
        actualizar::pedir_descarga(app);
        let desde = Instant::now();
        loop {
            thread::sleep(Duration::from_secs(1));
            if actualizar::hay_lista(app) {
                break;
            }
            let estado = actualizar::estado_actual(app);
            // Si falló, se suelta: la página lo dice y al pulsar otra vez se vuelve a intentar.
            let fallo = estado.as_ref().is_some_and(actualizar::fallida);
            if fallo || (estado.is_none() && desde.elapsed() > SIN_VERSION_NUEVA) || desde.elapsed() > DESCARGA_MAXIMA {
                ACTUALIZANDO_APP.store(false, Ordering::SeqCst);
                return;
            }
        }
    }
    instalar_ya(app);
}

/// Fecha y hora UTC para ventana.log.
fn hora() -> String {
    let t = tauri::webview::cookie::time::OffsetDateTime::now_utc();
    format!("{} {:02}:{:02}:{:02}Z", t.date(), t.hour(), t.minute(), t.second())
}

fn registrar(datos: &Path, texto: &str) {
    if let Ok(mut f) = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(datos.join("ventana.log"))
    {
        let _ = writeln!(f, "{} {texto}", hora());
    }
}

/// Qué hacer con un `window.open` o un enlace `target="_blank"` de la interfaz. Sin esto, WebView2 no abre nada.
#[derive(Debug, PartialEq, Eq)]
enum VentanaNueva {
    /// Páginas del propio kywai (127.0.0.1) y ventanas en blanco que la interfaz rellena (vídeo flotante, chat aparte).
    Dentro,
    /// Webs y correo: al navegador o programa de correo del sistema.
    Fuera,
    /// Lo demás (file:, javascript:, programas): nada.
    Nada,
}

fn ventana_nueva(url: &Url) -> VentanaNueva {
    match url.scheme() {
        "about" => VentanaNueva::Dentro,
        "http" | "https"
            if matches!(
                url.host_str(),
                Some("127.0.0.1") | Some("localhost") | Some("[::1]")
            ) =>
        {
            VentanaNueva::Dentro
        }
        // Las ventanas de tu espacio en la nube (chat aparte, vídeo flotante) también dentro: comparten la sesión.
        "https" if es_espacio(url) => VentanaNueva::Dentro,
        "http" | "https" | "mailto" => VentanaNueva::Fuera,
        _ => VentanaNueva::Nada,
    }
}

/// Abre una web o un correo con el programa del sistema (como `comoAbrir` en src/main/sistema.ts).
fn abrir_fuera(url: &Url) {
    let destino = url.as_str();
    // explorer.exe no sirve para webs: con una dirección que lleva «?» (como /conectar?c=…) abre Documentos.
    #[cfg(windows)]
    let r = Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", destino])
        .spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(destino).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = Command::new("xdg-open").arg(destino).spawn();
    if let Err(e) = r {
        eprintln!("[kywai] no pude abrir {destino}: {e}");
    }
}

/// «Abrir Ajustes del micrófono» desde tu espacio de la nube: el ajuste de privacidad de este ordenador (los mismos que
/// `privacyPaneCommand` en src/shared/micPermission.ts). No usa nada de lo que mande la página.
fn abrir_ajustes_microfono() {
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone").spawn();
    #[cfg(windows)]
    let r = Command::new("explorer.exe").arg("ms-settings:privacy-microphone").spawn();
    #[cfg(any(target_os = "macos", windows))]
    if let Err(e) = r {
        eprintln!("[kywai] no pude abrir los ajustes del micrófono: {e}");
    }
}

/// La configuración de Tauri, también para la ventana del ayudante que instala (relevo.rs).
fn contexto() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut relevo = ventana::relevo();
    // Antes que nada: puede ser el ayudante que instala, o haber una instalación a medias (relevo.rs).
    #[cfg(windows)]
    relevo::al_abrir();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        // Dictado y «Pulsar para hablar» en cualquier aplicación (atajos.rs).
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, sc, ev| atajos::pulsado(app, sc, ev.state()))
                .build(),
        )
        .setup(move |app| {
            app.manage(Ordenes(Mutex::new(None)));
            let relevo = relevo.take();
            // Se abre donde estaba la ventana de la kywai que se acaba de actualizar.
            let sigue = relevo.is_some();
            let win = ventana::construir(app, if sigue { "reabriendo" } else { "" }, relevo, |b| b
                .initialization_script(format!("{}\n{}", origen::guion_ordenes(), guion_este_equipo()))
                .on_navigation({
                    let handle = app.handle().clone();
                    move |url| {
                        let desde = handle
                            .get_webview_window("main")
                            .and_then(|w| w.url().ok());
                        let puerto = handle.try_state::<Puerta>().and_then(|p| *p.0.lock().unwrap());
                        let clave_ordenes = handle.state::<Ordenes>().0.lock().unwrap().as_ref()
                            .filter(|(o, _)| desde.as_ref().is_some_and(|u| u.origin().ascii_serialization() == *o))
                            .map(|(_, clave)| clave.clone()).unwrap_or_default();
                        let nube = handle
                            .path()
                            .app_data_dir()
                            .ok()
                            .map(|d| d.join("nucleo").join(CARPETA_NUCLEO).join(ARCHIVO_NUBE))
                            .unwrap_or_else(|| PathBuf::from(ARCHIVO_NUBE));
                        // El origen de la ventana no identifica al marco que navegó: exigimos además su capacidad.
                        match origen::decidir_navegacion(desde.as_ref(), &url, puerto, espacio_guardado(&nube).as_ref(), &clave_ordenes) {
                            origen::Navegacion::Pagina => return true,
                            origen::Navegacion::Rechazar => return false,
                            origen::Navegacion::Orden => {}
                        }
                        // Caducó la entrada a tu espacio: en vez de pedirte iniciar sesión en Mi cuenta, el núcleo pide
                        // un pase nuevo con la llave de esta app (nubeCliente.ts) y vuelve a entrar.
                        if url.host_str() == Some(HOST_ESPACIO) {
                            let puerto = handle.try_state::<Puerta>().and_then(|p| *p.0.lock().unwrap());
                            let Some(puerto) = puerto else { return false };
                            let handle = handle.clone();
                            thread::spawn(move || {
                                if let (Some(w), Ok(u)) = (
                                    handle.get_webview_window("main"),
                                    Url::parse(&format!("http://127.0.0.1:{puerto}{ENTRAR_NUBE}")),
                                ) {
                                    let _ = w.navigate(u);
                                }
                            });
                            return false;
                        }
                        // «Pulsar para hablar» con kywai en segundo plano: mirar (o dejar) su tecla.
                        if url.host_str() == Some(atajos::HOST_HABLAR) {
                            let handle = handle.clone();
                            let url = url.clone();
                            thread::spawn(move || atajos::mirar_hablar(&handle, &url));
                            return false;
                        }
                        // ⚙ → Buscar actualizaciones: «Descargar actualización» e «Instalar y reiniciar».
                        if url.host_str() == Some(actualizar::HOST_DESCARGAR) {
                            actualizar::pedir_descarga(&handle);
                            return false;
                        }
                        // Tu espacio de kywai Cloud: cómo va esta app y «Actualizar ahora» para los dos a la vez.
                        if url.host_str() == Some(actualizar::HOST_APP) {
                            let handle = handle.clone();
                            if url.path() == "/todo" {
                                thread::spawn(move || actualizar_app_sola(&handle));
                            } else if url.path() == "/estado" {
                                tauri::async_runtime::spawn(async move { contestar_estado(&handle).await });
                            }
                            return false;
                        }
                        if url.host_str() == Some(actualizar::HOST_INSTALAR) {
                            if actualizar::hay_lista(&handle) {
                                let handle = handle.clone();
                                thread::spawn(move || instalar_ya(&handle));
                            }
                            return false;
                        }
                        // «Usar los modelos de este ordenador» (Modelos → Modelos locales de tu espacio): lo hace el núcleo
                        // de este equipo y se contesta a la página que lo pidió.
                        if url.host_str() == Some(HOST_EQUIPO) && url.path() == "/modelos" {
                            let datos = handle.try_state::<Llamada>().and_then(|l| l.0.lock().unwrap().clone());
                            let handle = handle.clone();
                            let args = argumentos_modelos(url);
                            thread::spawn(move || {
                                let r = datos.and_then(|(puerto, acceso, codigo)| {
                                    pedir_nucleo(puerto, &codigo_vigente(&acceso, codigo), "equipoModelos", &args).ok()
                                });
                                let json = r.and_then(|r| json_de_respuesta(&r)).unwrap_or_else(|| "null".into());
                                if let Some(w) = handle.get_webview_window("main") {
                                    let _ = w.eval(format!("window.__kywaiModelos && window.__kywaiModelos({json})"));
                                }
                            });
                            return false;
                        }
                        // «Abrir Ajustes del micrófono» en tu espacio de la nube.
                        if url.host_str() == Some(HOST_EQUIPO) && url.path() == "/microfono" {
                            abrir_ajustes_microfono();
                            return false;
                        }
                        // «Manos libres»: el logo encima de la pantalla y enlazar este PC con tu espacio.
                        if url.host_str() == Some(HOST_EQUIPO) {
                            let datos = handle.try_state::<Llamada>().and_then(|l| l.0.lock().unwrap().clone());
                            // Escape dos veces seguidas lo para (escape.rs), mientras la mano está encendida.
                            escape::mirar(&handle, url.query_pairs().any(|(k, v)| k == "on" && v == "1"));
                            if let Some((puerto, acceso, codigo)) = datos {
                                let args = argumentos_manos(&url);
                                thread::spawn(move || {
                                    let codigo = codigo_vigente(&acceso, codigo);
                                    if let Err(e) = llamar_nucleo(puerto, &codigo, "equipoManos", &args) {
                                        eprintln!("[manos] el núcleo no contestó: {e}");
                                    }
                                });
                            }
                            return false;
                        }
                        if url.host_str() != Some(HOST_VOLVER) {
                            return true;
                        }
                        // «Este equipo» en la nube: se olvida el espacio y se abre la interfaz de este equipo. Lo hace la
                        // ventana, no la puerta: así el código de acceso no sale en ninguna respuesta que se pueda pedir
                        // desde otro programa o desde una web.
                        let puerto = handle.try_state::<Puerta>().and_then(|p| *p.0.lock().unwrap());
                        let datos = handle.try_state::<Llamada>().and_then(|l| l.0.lock().unwrap().clone());
                        if let (Some(puerto), Some((_, acceso, codigo))) = (puerto, datos) {
                            let handle = handle.clone();
                            thread::spawn(move || {
                                // La página que lo pidió ya se comprobó arriba (`orden_permitida`) con la dirección
                                // de ese momento y su capacidad: aquí no se vuelve a leer, que la ventana ya puede estar en otra.
                                let Some(w) = handle.get_webview_window("main") else { return };
                                let _ = fs::remove_file(acceso.with_file_name(ARCHIVO_NUBE));
                                if let Ok(u) = Url::parse(&format!("http://127.0.0.1:{puerto}/?t={}", codigo_vigente(&acceso, codigo))) {
                                    let _ = w.navigate(u);
                                }
                            });
                        }
                        false
                    }
                })
                .on_new_window(|url, _| match ventana_nueva(&url) {
                    VentanaNueva::Dentro => tauri::webview::NewWindowResponse::Allow,
                    VentanaNueva::Fuera => {
                        abrir_fuera(&url);
                        tauri::webview::NewWindowResponse::Deny
                    }
                    VentanaNueva::Nada => tauri::webview::NewWindowResponse::Deny,
                }), {
                    let handle = app.handle().clone();
                    move |w: &WebviewWindow| {
                        let Ok(desde) = w.url() else { return; };
                        let puerto = handle.try_state::<Puerta>().and_then(|p| *p.0.lock().unwrap());
                        let nube = handle.path().app_data_dir().ok()
                            .map(|d| d.join("nucleo").join(CARPETA_NUCLEO).join(ARCHIVO_NUBE));
                        let guardado = nube.as_deref().and_then(espacio_guardado);
                        if !origen::origen_propio(&desde, puerto, guardado.as_ref()) && !es_espacio(&desde) { return; }
                        let origen = desde.origin().ascii_serialization();
                        let estado = handle.state::<Ordenes>();
                        let mut estado = estado.0.lock().unwrap();
                        let clave = match estado.as_ref().filter(|(o, _)| *o == origen) {
                            Some((_, clave)) => clave.clone(),
                            None => match origen::nueva_clave() {
                                Ok(clave) => clave,
                                Err(e) => { eprintln!("[kywai] {e}"); return; }
                            },
                        };
                        *estado = Some((origen, clave.clone()));
                        drop(estado);
                        if let Some(guion) = origen::guion_autorizar(&desde, puerto, guardado.as_ref(), &clave) {
                            let _ = w.eval(&guion);
                        }
                    }
                })?;
            app.manage(Puerta(Mutex::new(None)));
            app.manage(Llamada(Mutex::new(None)));
            if !sigue {
                atajos::empezar(app.handle());
            }
            let datos = app.path().app_data_dir()?.join("nucleo");
            let acceso = datos.join(CARPETA_NUCLEO).join(ARCHIVO_ACCESO);
            let _ = fs::create_dir_all(&datos);
            let como = if sigue { "sigue a la ventana de antes" } else { "arranque normal" };
            registrar(&datos, &format!("kywai {} abierta ({como})", app.package_info().version));
            // El código de la vez anterior no vale: esperamos al que deje este arranque.
            let _ = fs::remove_file(&acceso);
            let datos_act = datos.clone();
            actualizar::empezar(app.handle(), datos.join(CARPETA_NUCLEO), move |t| registrar(&datos_act, t));
            let puerto = puerto_nucleo(puerto_guardado(&datos))?;
            let _ = fs::create_dir_all(&datos);
            let _ = fs::write(datos.join(ARCHIVO_PUERTO), puerto.to_string());
            let handle = app.handle().clone();
            let recursos = app.path().resource_dir().ok();
            match arrancar_nucleo(&datos, puerto, recursos.as_deref()) {
                Ok(hijo) => {
                    registrar(&datos, &format!("núcleo arrancado (pid {}) en el puerto {puerto}", hijo.id()));
                    if let Err(e) = atar_a_la_ventana(&hijo) {
                        registrar(&datos, &format!("aviso: el núcleo no queda atado a la ventana: {e}"));
                    }
                    app.manage(Nucleo(Mutex::new(Some(hijo))));
                }
                Err(e) => {
                    registrar(&datos, &e);
                    // La pantalla de carga aún no ha cargado: damos un momento antes de escribir en ella.
                    let w = win.clone();
                    thread::spawn(move || {
                        thread::sleep(Duration::from_millis(800));
                        avisar(&w, &e);
                    });
                    return Ok(());
                }
            }
            thread::spawn(move || match esperar_nucleo(&handle, &acceso, puerto) {
                Ok(codigo) => {
                    // La ventana va a la puerta en Rust, que pasa al núcleo lo que aún no está portado.
                    // Siempre el mismo puerto si se puede: así la ventana conserva sus ajustes (elegir_puerto_puerta).
                    let anterior = puerta_guardada(&datos);
                    if sigue {
                        // La kywai de antes aún puede tenerlo mientras se cierra: sin él se perderían esos ajustes.
                        if let Some(p) = anterior {
                            esperar_puerto(p, ventana::ESPERA_VENTANA + Duration::from_secs(2));
                        }
                        // Ya no queda otra debajo: minimizar y cerrar vuelven a animarse como siempre.
                        ventana::sin_animacion(&win, false);
                        // Y los atajos del teclado: solo puede tenerlos una.
                        atajos::empezar(&handle);
                    }
                    let mut puerto_puerta = match elegir_puerto_puerta(anterior) {
                        Ok(p) => p,
                        Err(e) => {
                            avisar(&win, &format!("No encuentro un puerto libre: {e}"));
                            return;
                        }
                    };
                    let nucleo = SocketAddr::from(([127, 0, 0, 1], puerto));
                    let nube = datos.join(CARPETA_NUCLEO).join(ARCHIVO_NUBE);
                    let abrir = |p: u16| {
                        let escucha = SocketAddr::from(([127, 0, 0, 1], p));
                        tauri::async_runtime::block_on(pasarela::arrancar_con_acceso(escucha, nucleo, codigo.clone(), Some(acceso.clone())))
                    };
                    let mut abierta = abrir(puerto_puerta);
                    if abierta.is_err() {
                        // Lo cogió otro programa justo ahora: uno cualquiera (esta vez los ajustes de la ventana no siguen).
                        if let Ok(p) = puerto_libre() {
                            registrar(&datos, &format!("el puerto {puerto_puerta} de la puerta está ocupado: uso el {p}"));
                            puerto_puerta = p;
                            abierta = abrir(p);
                        }
                    }
                    if let Err(e) = abierta {
                        registrar(&datos, &format!("no pude abrir la puerta en Rust: {e}"));
                        avisar(&win, &format!("No pude abrir la puerta en Rust: {e}"));
                        return;
                    }
                    let _ = fs::write(datos.join(ARCHIVO_PUERTA), puerto_puerta.to_string());
                    registrar(&datos, &format!("el núcleo contesta; {AVISO_PUERTA}{puerto_puerta}: abro la interfaz"));
                    if let Some(p) = handle.try_state::<Puerta>() {
                        *p.0.lock().unwrap() = Some(puerto_puerta);
                    }
                    if let Some(l) = handle.try_state::<Llamada>() {
                        *l.0.lock().unwrap() = Some((puerto, acceso.clone(), codigo.clone()));
                    }
                    // La capa de «Manos libres» encima de la pantalla (Windows y Linux; en el Mac la pinta el núcleo).
                    capa::empezar(&handle, datos.join(CARPETA_NUCLEO));
                    // El enlace de acceso (?t=…) guarda el código en una cookie y limpia la dirección (webServer.ts).
                    let url = format!("http://127.0.0.1:{puerto_puerta}/?t={codigo}");
                    // «Usar kywai Cloud en esta app»: la ventana abre tu espacio en la nube.
                    let url = match espacio_guardado(&nube) {
                        Some(_) => {
                            registrar(&datos, "abro tu espacio de kywai Cloud (Usar kywai Cloud en esta app)");
                            // El núcleo guarda el código en la cookie y entra con un pase nuevo (sin iniciar sesión).
                            format!("http://127.0.0.1:{puerto_puerta}{ENTRAR_NUBE}?t={codigo}")
                        }
                        None => url,
                    };
                    match Url::parse(&url) {
                        Ok(u) => {
                            if let Err(e) = win.navigate(u) {
                                registrar(&datos, &format!("no pude abrir la interfaz: {e}"));
                                avisar(&win, &format!("No pude abrir la interfaz: {e}"));
                            }
                            thread::sleep(Duration::from_secs(4));
                            ventana::recordar_apariencia(&win);
                        }
                        Err(e) => avisar(&win, &format!("Dirección no válida: {e}")),
                    }
                }
                Err(e) => {
                    registrar(&datos, &e);
                    avisar(&win, &e);
                }
            });
            Ok(())
        })
        .build(contexto())
        .expect("no se pudo crear la app de Tauri")
        .run(|app, ev| {
            // Al dejar la ventana (o volver a ella): cómo se ve ahora, para que la próxima carga salga igual.
            if let RunEvent::WindowEvent { event: tauri::WindowEvent::Focused(_), .. } = &ev {
                if let Some(w) = app.get_webview_window("main") {
                    ventana::recordar_apariencia(&w);
                }
            }
            if let RunEvent::Exit = ev {
                // Sin esta línea antes del siguiente «abierta», es que se cerró de golpe.
                if let Ok(d) = app.path().app_data_dir() {
                    registrar(&d.join("nucleo"), "kywai se cierra");
                }
                cerrar_nucleo(app);
                // Al cerrar con una versión ya descargada: se instala en silencio y no se vuelve a abrir.
                if let Some(t) = actualizar::instalar(app, false, None) {
                    if let Ok(d) = app.path().app_data_dir() {
                        registrar(&d.join("nucleo"), &t);
                    }
                }
            }
        });
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn el_espacio_guardado_es_el_unico_espacio_propio() {
        let dir = std::env::temp_dir().join(format!("kywai-prueba-origen-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let nube = dir.join(ARCHIVO_NUBE);
        let u = |t: &str| Url::parse(t).unwrap();
        let orden = u("https://atajo-hablar.invalid/Control+K");
        fs::write(&nube, r#"{"origin":"https://abc.nube.kywai.app"}"#).unwrap();
        let guardado = espacio_guardado(&nube);
        assert!(origen::orden_permitida(Some(&u("https://abc.nube.kywai.app/chat")), &orden, Some(48830), guardado.as_ref()));
        assert!(!origen::orden_permitida(Some(&u("https://otro.nube.kywai.app/chat")), &orden, Some(48830), guardado.as_ref()));
        // Un archivo con una web que no es de kywai Cloud no hace propia esa web.
        fs::write(&nube, r#"{"origin":"https://ejemplo.com"}"#).unwrap();
        assert!(!origen::orden_permitida(Some(&u("https://ejemplo.com/")), &orden, Some(48830), espacio_guardado(&nube).as_ref()));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn el_codigo_vigente_es_el_del_archivo() {
        let f = std::env::temp_dir().join(format!("kywai-{}.txt", std::process::id()));
        fs::write(&f, " nuevo\n").unwrap();
        assert_eq!(codigo_vigente(&f, "viejo".into()), "nuevo");
        fs::write(&f, "").unwrap();
        assert_eq!(codigo_vigente(&f, "viejo".into()), "viejo");
        let _ = fs::remove_file(&f);
        assert_eq!(codigo_vigente(&f, "viejo".into()), "viejo");
    }

    #[test]
    fn la_puerta_repite_el_puerto_de_antes() {
        let dir = std::env::temp_dir().join(format!("kywai-puerta-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        // Sin nada guardado: ninguno.
        assert_eq!(puerta_guardada(&dir), None);
        // Versiones anteriores: el último que quedó en ventana.log.
        fs::write(
            dir.join("ventana.log"),
            "el núcleo contesta; puerta en Rust en el puerto 51234: abro la interfaz\nalgo\nel núcleo contesta; puerta en Rust en el puerto 52345: abro la interfaz\n",
        )
        .unwrap();
        assert_eq!(puerta_guardada(&dir), Some(52345));
        // puerta.txt manda sobre el log.
        fs::write(dir.join(ARCHIVO_PUERTA), "48900\n").unwrap();
        assert_eq!(puerta_guardada(&dir), Some(48900));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn la_puerta_usa_el_de_antes_si_esta_libre_y_si_no_uno_fijo() {
        // Uno libre: se repite.
        let libre = puerto_libre().unwrap();
        assert_eq!(elegir_puerto_puerta(Some(libre)).unwrap(), libre);
        // Ocupado: otro, dentro del tramo fijo.
        let ocupado = TcpListener::bind("127.0.0.1:0").unwrap();
        let p = ocupado.local_addr().unwrap().port();
        let otro = elegir_puerto_puerta(Some(p)).unwrap();
        assert_ne!(otro, p);
        assert!((48830..49150).contains(&otro), "{otro}");
        // Sin anterior: el primero libre del tramo fijo, el mismo cada vez.
        assert_eq!(elegir_puerto_puerta(None).unwrap(), elegir_puerto_puerta(None).unwrap());
    }

    #[test]
    fn nucleo_empaquetado_pide_node_y_nucleo() {
        let dir = std::env::temp_dir().join(format!("kywai-empaquetado-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let app = dir.join("nucleo").join("app");
        fs::create_dir_all(app.join("out").join("nucleo")).unwrap();
        fs::write(app.join("out").join("nucleo").join("index.js"), "").unwrap();
        // Sin Node todavía: no vale (se usa el del repo).
        assert_eq!(nucleo_empaquetado(&dir), None);
        let node_dir = dir.join("nucleo").join("node");
        fs::create_dir_all(&node_dir).unwrap();
        let node = node_dir.join(if cfg!(windows) { "node.exe" } else { "node" });
        fs::write(&node, "").unwrap();
        assert_eq!(nucleo_empaquetado(&dir), Some((node, app)));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn sin_prefijo_largo_deja_rutas_que_node_entiende() {
        let v = |r: &str| {
            sin_prefijo_largo(Path::new(r))
                .to_string_lossy()
                .into_owned()
        };
        assert_eq!(
            v(r"\\?\D:\kywai\test\kywai 2.0"),
            r"D:\kywai\test\kywai 2.0"
        );
        assert_eq!(v(r"\\?\UNC\servidor\comp\kywai"), r"\\servidor\comp\kywai");
        assert_eq!(v(r"D:\kywai"), r"D:\kywai");
        assert_eq!(v("/usr/lib/kywai"), "/usr/lib/kywai");
    }
    #[test]
    fn ventana_nueva_reparte_bien() {
        let v = |u: &str| ventana_nueva(&Url::parse(u).unwrap());
        assert_eq!(v("https://aistudio.google.com/apikey"), VentanaNueva::Fuera);
        assert_eq!(v("mailto:hola@ejemplo.com"), VentanaNueva::Fuera);
        assert_eq!(v("http://127.0.0.1:47811/chat?c=1"), VentanaNueva::Dentro);
        assert_eq!(v("about:blank"), VentanaNueva::Dentro);
        assert_eq!(
            v("file:///C:/Windows/System32/calc.exe"),
            VentanaNueva::Nada
        );
        assert_eq!(v("javascript:alert(1)"), VentanaNueva::Nada);
    }

    #[test]
    fn solo_espacios_de_kywai_cloud() {
        let e = |u: &str| es_espacio(&Url::parse(u).unwrap());
        assert!(e("https://abc123.nube.kywai.app/"));
        assert!(!e("http://abc123.nube.kywai.app/"));
        assert!(!e("https://abc.nube.kywai.app:8443/"));
        assert!(!e("https://nube.kywai.app/"));
        assert!(!e("https://a.b.nube.kywai.app/"));
        assert!(!e("https://abc.nube.kywai.app.malo.com/"));
        assert!(!e("https://abcnube.kywai.app/"));
        assert_eq!(ventana_nueva(&Url::parse("https://abc.nube.kywai.app/chat").unwrap()), VentanaNueva::Dentro);
    }

    #[test]
    fn al_caducar_la_entrada_pide_otro_pase() {
        let v = |u: &str| origen::vuelve_al_espacio(&Url::parse(u).unwrap());
        assert!(v("https://cuenta.kywai.app/?volver=espacio"));
        assert!(!v("https://cuenta.kywai.app/"));
        assert!(!v("https://cuenta.kywai.app/cuenta?volver=espacio"));
        assert!(!v("http://cuenta.kywai.app/?volver=espacio"));
        assert!(!v("https://malo.example/?volver=espacio"));
        assert!(!v("https://cuenta.kywai.app/?volver=espacio&x=1"));
    }

    #[test]
    fn lee_el_espacio_guardado() {
        let dir = std::env::temp_dir().join(format!("kywai-prueba-nube-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let f = dir.join(ARCHIVO_NUBE);
        assert!(espacio_guardado(&f).is_none());
        fs::write(&f, r#"{"origin":"https://abc.nube.kywai.app","desde":"x"}"#).unwrap();
        assert_eq!(espacio_guardado(&f).unwrap().as_str(), "https://abc.nube.kywai.app/");
        fs::write(&f, r#"{"origin":"https://malo.com"}"#).unwrap();
        assert!(espacio_guardado(&f).is_none());
        fs::write(&f, r#"{"origin":"https://abc.nube.kywai.app/ruta?x=1"}"#).unwrap();
        assert!(espacio_guardado(&f).is_none());
        fs::write(&f, "no es json").unwrap();
        assert!(espacio_guardado(&f).is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn el_boton_este_equipo_solo_en_la_nube() {
        let g = guion_este_equipo();
        assert!(g.contains("'.nube.kywai.app'"));
        assert!(g.contains(&format!("slice(-{})", DOMINIO_NUBE.len() + 1)));
        assert!(g.contains("https://este-equipo.invalid/"));
        assert!(g.contains("h !== 'cuenta.kywai.app'"));
        assert!(g.contains("window.__KYWAI_EN_APP__ = true"));
        assert!(g.contains("window.__KYWAI_MANOS__ = 1"));
        assert!(g.contains("window.__KYWAI_MODELOS__ = 1"));
        assert!(g.contains("window.__KYWAI_APP_ACTUALIZA__ = true"));
        assert!(g.contains("window.top === window"));
        assert!(g.contains("allow-top-navigation"));
        assert!(g.contains("MutationObserver"));
        // En el espacio no hay botón flotante: solo la marca para Ajustes.
        assert!(g.contains("if (espacio) { window.__KYWAI_NUBE_EN_LA_APP__ = true; return; }"));
    }

    #[test]
    fn manos_pasa_el_pase_solo_al_encender() {
        let u = Url::parse("https://kywai-equipo.invalid/manos?on=1&origin=https%3A%2F%2Fab.nube.kywai.app&pass=abc_DEF-123").unwrap();
        assert_eq!(argumentos_manos(&u), r#"[true,"https://ab.nube.kywai.app","abc_DEF-123"]"#);
        let u = Url::parse("https://kywai-equipo.invalid/manos?on=1").unwrap();
        assert_eq!(argumentos_manos(&u), "[true]");
        let u = Url::parse("https://kywai-equipo.invalid/manos?on=0&origin=x&pass=y").unwrap();
        assert_eq!(argumentos_manos(&u), "[false]");
    }

    #[test]
    fn modelos_pregunta_enciende_y_apaga() {
        let args = |t: &str| argumentos_modelos(&Url::parse(t).unwrap());
        assert_eq!(args("https://kywai-equipo.invalid/modelos"), "[]");
        assert_eq!(args("https://kywai-equipo.invalid/modelos?on=0"), "[false]");
        assert_eq!(args("https://kywai-equipo.invalid/modelos?on=1&origin=https%3A%2F%2Fab.nube.kywai.app&pass=abc"), r#"[true,"https://ab.nube.kywai.app","abc"]"#);
    }

    #[test]
    fn json_de_la_respuesta_del_nucleo() {
        assert_eq!(json_de_respuesta("HTTP/1.1 200 OK\r\nX: {a}\r\n\r\n{\"on\":true}").as_deref(), Some(r#"{"on":true}"#));
        assert_eq!(json_de_respuesta("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\nb\r\n{\"on\":true}\r\n0\r\n\r\n").as_deref(), Some(r#"{"on":true}"#));
        assert_eq!(json_de_respuesta("HTTP/1.1 500 X\r\n\r\n"), None);
        assert_eq!(json_de_respuesta("HTTP/1.1 200 OK\r\n\r\n{alert(1)}"), None);
    }

    #[test]
    fn texto_seguro_para_js() {
        assert_eq!(serde_json_str("hola"), "\"hola\"");
        assert_eq!(serde_json_str("a\"b\\c\n"), "\"a\\\"b\\\\c\\n\"");
        assert_eq!(serde_json_str("</script>"), "\"\\u003c/script>\"");
    }

    #[test]
    fn puerto_libre_da_un_puerto() {
        let p = puerto_libre().unwrap();
        assert!(p > 0);
    }

    #[test]
    fn puerto_nucleo_deja_libre_el_siguiente() {
        let p = puerto_nucleo(None).unwrap();
        assert!((47820..48820).contains(&p));
        assert!(TcpListener::bind(("127.0.0.1", p)).is_ok());
        assert!(TcpListener::bind(("127.0.0.1", p + 1)).is_ok());
    }

    #[test]
    fn puerto_nucleo_repite_el_anterior_si_esta_libre() {
        let p = puerto_nucleo(None).unwrap();
        assert_eq!(puerto_nucleo(Some(p)).unwrap(), p);
        // Uno fuera del rango no se repite.
        assert!((47820..48820).contains(&puerto_nucleo(Some(80)).unwrap()));
    }
}
