//! Windows: instalar una versión nueva sin poder quedarse sin app (24 dic 2026).
//!
//! El instalador escribe encima de la kywai instalada y no sabe volver atrás: si se corta, falla o el antivirus quita
//! kywai.exe, la persona se quedaba sin app. Ahora la de antes se guarda al lado (`kywai.anterior`): al terminar la
//! descarga se copian sus dos programas y, con kywai ya cerrada, la carpeta `nucleo` se aparta cambiándola de sitio.
//! Copiar sus 26.000 archivos tardaba de 2 a 5 minutos en «Preparando la instalación» (27 dic 2026) y ya solo se
//! hace si Windows no deja apartarla. El kywai.exe de la copia lanza el instalador, comprueba el resultado y, si algo
//! falta, devuelve la de antes. Lo que la persona guarde en la carpeta de kywai no se copia ni se toca. Si se apaga el equipo a medias, lo arregla la siguiente vez que se abre kywai
//! (`al_abrir`, por la marca `kywai.instalando`). La copia se borra al abrir la versión nueva.
//!
//! En Mac no hace falta: el actualizador de Tauri cambia una .app por otra en un solo paso y deshace si falla.

use std::ffi::OsString;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;

use crate::ventana::Sitio;

const INSTALAR: &str = "--kywai-instalar";
const RECUPERAR: &str = "--kywai-recuperar";
/// Lo que tiene que estar para dar por buena una instalación.
const IMPRESCINDIBLES: [&str; 3] = ["kywai.exe", "nucleo/node/node.exe", "nucleo/app/package.json"];
/// Lo que pone el instalador en la carpeta: estos programas y la carpeta `NUCLEO`. Lo demás es de la persona.
const PROGRAMAS: [&str; 2] = ["kywai.exe", "uninstall.exe"];
const NUCLEO: &str = "nucleo";

fn al_lado(carpeta: &Path, fin: &str) -> PathBuf {
    let mut n = carpeta.file_name().unwrap_or_default().to_os_string();
    n.push(fin);
    carpeta.with_file_name(n)
}
pub fn copia(carpeta: &Path) -> PathBuf {
    al_lado(carpeta, ".anterior")
}
fn marca(carpeta: &Path) -> PathBuf {
    al_lado(carpeta, ".instalando")
}

fn completa(carpeta: &Path) -> bool {
    IMPRESCINDIBLES
        .iter()
        .all(|f| fs::metadata(carpeta.join(f)).is_ok_and(|m| m.is_file() && m.len() > 0))
}

/// Crea las carpetas de `de` en `a` y apunta los archivos que hay que copiar.
fn listar(de: &Path, a: &Path, archivos: &mut Vec<(PathBuf, PathBuf)>) -> io::Result<()> {
    fs::create_dir_all(a)?;
    for e in fs::read_dir(de)? {
        let e = e?;
        let destino = a.join(e.file_name());
        if e.file_type()?.is_dir() {
            listar(&e.path(), &destino, archivos)?;
        } else {
            archivos.push((e.path(), destino));
        }
    }
    Ok(())
}

/// Varios a la vez: son más de 25.000 archivos pequeños y, de uno en uno, Windows tardaba casi 2 minutos.
fn copiar(de: &Path, a: &Path) -> io::Result<()> {
    let mut archivos = Vec::new();
    listar(de, a, &mut archivos)?;
    let siguiente = AtomicUsize::new(0);
    let hilos = thread::available_parallelism().map_or(4, |n| n.get()).clamp(2, 8);
    thread::scope(|s| {
        let trabajos: Vec<_> = (0..hilos)
            .map(|_| {
                s.spawn(|| -> io::Result<()> {
                    while let Some((de, a)) = archivos.get(siguiente.fetch_add(1, Ordering::Relaxed)) {
                        if let Err(e) = fs::copy(de, a) {
                            // Que los demás hilos no sigan: la copia ya no vale.
                            siguiente.store(archivos.len(), Ordering::Relaxed);
                            return Err(e);
                        }
                    }
                    Ok(())
                })
            })
            .collect();
        let hechos: Vec<_> = trabajos.into_iter().map(|t| t.join().unwrap_or_else(|_| Err(io::Error::other("la copia se cortó")))).collect();
        hechos.into_iter().collect()
    })
}

fn copiar_programas(de: &Path, a: &Path) -> io::Result<()> {
    for f in PROGRAMAS {
        if de.join(f).is_file() {
            fs::copy(de.join(f), a.join(f))?;
        }
    }
    Ok(())
}

/// Deja listo al ayudante: copia al lado los programas de la kywai instalada. Se hace con kywai abierta, al acabar la
/// descarga. La carpeta `nucleo`, que está en uso, la guarda `apartar` cuando kywai ya se ha cerrado.
pub fn preparar(carpeta: &Path) -> io::Result<()> {
    if !completa(carpeta) {
        return Err(io::Error::other("a la versión instalada le faltan archivos"));
    }
    let fin = copia(carpeta);
    // `.anterior.tmp` lo dejaban a medias las versiones hasta la 2.496.0.
    for d in [&fin, &al_lado(carpeta, ".anterior.tmp")] {
        if d.exists() {
            fs::remove_dir_all(d)?;
        }
    }
    fs::create_dir_all(&fin)?;
    copiar_programas(carpeta, &fin)
}

/// Con kywai cerrada, aparta su `nucleo` a la copia. Cambiar una carpeta de sitio en el mismo disco es un solo paso: se
/// hace entero o no se hace. Si algo la tiene cogida (un proceso que se cierra, el antivirus) se reintenta y, si no hay
/// manera, se copia.
fn apartar(carpeta: &Path, intentos: u32, pausa: Duration) -> io::Result<()> {
    let (de, a) = (carpeta.join(NUCLEO), copia(carpeta).join(NUCLEO));
    for _ in 0..intentos {
        if fs::rename(&de, &a).is_ok() {
            return Ok(());
        }
        thread::sleep(pausa);
    }
    let a_medias = copia(carpeta).join("nucleo.tmp");
    let _ = fs::remove_dir_all(&a_medias);
    copiar(&de, &a_medias)?;
    fs::rename(&a_medias, &a)
}

/// Devuelve la versión guardada a su sitio. Reintenta: el antivirus o un proceso que se cierra pueden tener un archivo.
fn devolver(carpeta: &Path, intentos: u32, pausa: Duration) -> bool {
    let guardada = copia(carpeta);
    if !completa(&guardada) {
        return false;
    }
    let (de, a) = (guardada.join(NUCLEO), carpeta.join(NUCLEO));
    let una_vez = || -> io::Result<()> {
        fs::create_dir_all(carpeta)?;
        // Los programas primero: si se corta aquí, la copia sigue entera y se puede volver a empezar.
        copiar_programas(&guardada, carpeta)?;
        // Lo que dejó a medias el instalador se quita; si no se deja, se copia encima.
        let _ = fs::remove_dir_all(&a);
        if !a.exists() && fs::rename(&de, &a).is_ok() {
            return Ok(());
        }
        copiar(&de, &a)
    };
    for _ in 0..intentos {
        if una_vez().is_ok() && completa(carpeta) {
            return true;
        }
        thread::sleep(pausa);
    }
    false
}

/// Instala con `lanzar` (true si el instalador terminó bien) y, si la nueva no queda completa, devuelve la de antes.
/// La marca solo se quita cuando hay una kywai entera en su sitio. Devuelve si quedó la nueva.
fn relevar(carpeta: &Path, pid: u32, lanzar: impl FnOnce() -> bool, pausa: Duration) -> bool {
    let _ = fs::write(marca(carpeta), pid.to_string());
    // Al recuperar, la de antes ya está guardada. Sin ella no se instala: es la que vuelve si algo falla.
    if !completa(&copia(carpeta)) && apartar(carpeta, 20, pausa / 3).is_err() {
        // `nucleo` sigue en su sitio: la instalada no se ha tocado.
        let _ = fs::remove_file(marca(carpeta));
        return false;
    }
    let mut bien = lanzar();
    if bien {
        // Un momento para que el antivirus diga lo suyo antes de darla por buena.
        thread::sleep(pausa);
        bien = completa(carpeta);
    }
    if bien || devolver(carpeta, 20, pausa) {
        let _ = fs::remove_file(marca(carpeta));
    }
    bien
}

#[derive(Debug, PartialEq, Eq)]
enum AlAbrir {
    /// Nada pendiente.
    Seguir,
    /// Se está instalando ahora mismo: esta ventana sobra.
    Esperar,
    /// Una instalación se cortó: hay que devolver la de antes.
    Recuperar,
}

fn que_hacer(carpeta: &Path, vivo: impl Fn(u32) -> bool) -> AlAbrir {
    let Ok(texto) = fs::read_to_string(marca(carpeta)) else {
        return AlAbrir::Seguir;
    };
    if texto.trim().parse().is_ok_and(vivo) {
        AlAbrir::Esperar
    } else if completa(&copia(carpeta)) {
        AlAbrir::Recuperar
    } else {
        AlAbrir::Seguir
    }
}

/// `--kywai-instalar <pid> <carpeta> <instalador> <0|1> [sitio de la ventana]` o `--kywai-recuperar <pid> <carpeta>`.
#[derive(Debug, PartialEq, Eq)]
struct Orden {
    pid: u32,
    carpeta: PathBuf,
    instalador: Option<PathBuf>,
    reabrir: bool,
    /// Dónde estaba la ventana, para que siga ahí mientras se instala (ventana.rs).
    sitio: Option<Sitio>,
}

fn leer_orden(args: &[OsString]) -> Option<Orden> {
    let pid = args.get(1)?.to_str()?.parse().ok()?;
    let carpeta = PathBuf::from(args.get(2)?);
    if args[0] == INSTALAR {
        let instalador = Some(PathBuf::from(args.get(3)?));
        let sitio = args.get(5).and_then(|a| Sitio::leer(a.to_str()?));
        Some(Orden { pid, carpeta, instalador, reabrir: args.get(4)? == "1", sitio })
    } else if args[0] == RECUPERAR {
        Some(Orden { pid, carpeta, instalador: None, reabrir: true, sitio: None })
    } else {
        None
    }
}

#[cfg(windows)]
mod windows {
    use super::*;
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use crate::ventana;
    use windows_sys::Win32::Foundation::{CloseHandle, WAIT_TIMEOUT};
    use windows_sys::Win32::System::Threading::{
        OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE,
    };
    use windows_sys::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;

    /// El archivo que crea el ayudante, junto al instalador, cuando su ventana ya se ve.
    const VENTANA_AYUDANTE: &str = "ventana";
    /// Lo que espera cada ventana a que se vea la siguiente. La primera vez que se abre un kywai.exe, el antivirus lo mira
    /// entero y WebView2 prepara su carpeta: con un tope corto (eran 8 y 20 s) la ventana se iba antes de tiempo. Si la
    /// otra se cierra, no se espera.
    const ESPERA_RELEVO: Duration = Duration::from_secs(60);

    /// Espera hasta `ms` a que termine un proceso. Devuelve si sigue vivo.
    fn sigue_vivo(pid: u32, ms: u32) -> bool {
        // SAFETY: el asa se comprueba y se cierra aquí mismo.
        unsafe {
            let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
            if h.is_null() {
                return false;
            }
            let r = WaitForSingleObject(h, ms);
            CloseHandle(h);
            r == WAIT_TIMEOUT
        }
    }

    fn carpeta_instalada() -> Option<PathBuf> {
        let carpeta = std::env::current_exe().ok()?.parent()?.to_path_buf();
        // Solo la puesta por el instalador (no la de desarrollo).
        carpeta.join("uninstall.exe").is_file().then_some(carpeta)
    }

    /// Lo primero al arrancar. Si este proceso es el ayudante, o hay una instalación en marcha o cortada, no vuelve.
    pub fn al_abrir() {
        let args: Vec<OsString> = std::env::args_os().skip(1).collect();
        if args.first().is_some_and(|a| a == INSTALAR || a == RECUPERAR) {
            if let Some(o) = leer_orden(&args) {
                empezar_a_ayudar(o);
            }
            std::process::exit(0);
        }
        let Some(carpeta) = carpeta_instalada() else {
            return;
        };
        match que_hacer(&carpeta, |pid| sigue_vivo(pid, 0)) {
            AlAbrir::Seguir => {
                // La copia ya cumplió (o se descargó algo que no llegó a instalarse): fuera, sin frenar el arranque.
                thread::spawn(move || {
                    thread::sleep(Duration::from_secs(5));
                    let _ = fs::remove_file(marca(&carpeta));
                    let _ = fs::remove_dir_all(copia(&carpeta));
                });
            }
            AlAbrir::Esperar => std::process::exit(0),
            AlAbrir::Recuperar => {
                let hecho = Command::new(copia(&carpeta).join("kywai.exe"))
                    .arg(RECUPERAR)
                    .arg(std::process::id().to_string())
                    .arg(&carpeta)
                    .spawn();
                if hecho.is_ok() {
                    std::process::exit(0);
                }
            }
        }
    }

    /// Con la ventana a la vista si la había. La ventana es solo para mirar: la instalación sigue aunque falle.
    fn empezar_a_ayudar(o: Orden) {
        let dir = o.instalador.as_ref().and_then(|i| i.parent()).map(Path::to_path_buf);
        let (Some(sitio), Some(dir)) = (o.sitio.clone(), dir) else {
            return ayudar(o, &|_| {});
        };
        // La misma aplicación para la barra de tareas, aunque este kywai.exe sea el de la copia.
        let id: Vec<u16> = "app.kywai.escritorio\0".encode_utf16().collect();
        // SAFETY: el texto acaba en cero y vive durante la llamada.
        unsafe { SetCurrentProcessExplicitAppUserModelID(id.as_ptr()) };
        ventana::mientras(crate::contexto, sitio, dir.join(VENTANA_AYUDANTE), move |paso| ayudar(o, paso));
    }

    /// Lo que hace el ayudante, en el mismo ventana.log que kywai: si algo se ve mal al actualizar, ahí está el porqué.
    fn apuntar(texto: &str) {
        if let Some(d) = std::env::var_os("APPDATA") {
            crate::registrar(&Path::new(&d).join("app.kywai.escritorio").join("nucleo"), &format!("ayudante: {texto}"));
        }
    }

    fn ayudar(o: Orden, paso: &dyn Fn(&str)) {
        // Que se cierre la kywai que lo pidió, para que suelte sus archivos.
        let cerrada = !sigue_vivo(o.pid, 90_000);
        apuntar(&format!("instalo (la de antes {})", if cerrada { "ya se cerró" } else { "sigue abierta" }));
        let pausa = Duration::from_secs(3);
        let bien = relevar(
            &o.carpeta,
            std::process::id(),
            || {
                let Some(instalador) = &o.instalador else {
                    return false;
                };
                // /D va el último y sin comillas (así lo pide NSIS), aunque la ruta tenga espacios.
                let mut destino = OsString::from("/D=");
                destino.push(&o.carpeta);
                let bien = Command::new(instalador)
                    .args(["/S", "/UPDATE"])
                    .raw_arg(destino)
                    .status()
                    .is_ok_and(|s| s.success());
                let _ = fs::remove_file(instalador);
                bien
            },
            pausa,
        );
        apuntar(if bien { "la nueva está puesta" } else { "la nueva no quedó completa: vuelve la de antes" });
        if o.reabrir {
            // Si ni siquiera se pudo devolver (disco lleno, archivos retenidos), se abre la copia: funciona igual, y
            // abrir la rota volvería a llamar a este ayudante sin fin.
            let abrir = if marca(&o.carpeta).exists() { copia(&o.carpeta) } else { o.carpeta.clone() };
            let mut orden = Command::new(abrir.join("kywai.exe"));
            orden.current_dir(&abrir);
            let Some(sitio) = &o.sitio else {
                let _ = orden.spawn();
                return;
            };
            paso("reabriendo");
            let lista = std::env::temp_dir().join(format!("kywai-ventana-{}", std::process::id()));
            ventana::con_relevo(&mut orden, sitio, &lista);
            let vista = orden
                .spawn()
                .is_ok_and(|mut nueva| ventana::esperar(&lista, ESPERA_RELEVO, || matches!(nueva.try_wait(), Ok(None))));
            apuntar(if vista { "la nueva ya se ve" } else { "la nueva no llegó a verse a tiempo" });
            let _ = fs::remove_file(&lista);
        }
    }

    pub fn preparar_instalada() -> Result<(), String> {
        let carpeta = carpeta_instalada().ok_or("esta kywai no está instalada")?;
        preparar(&carpeta).map_err(|e| format!("no pude preparar la instalación: {e}"))
    }

    /// Deja al ayudante instalando. Quien llama tiene que cerrarse justo después.
    pub fn instalar(version: &str, bytes: &[u8], reabrir: bool, sitio: Option<&Sitio>) -> Result<(), String> {
        let carpeta = carpeta_instalada().ok_or("esta kywai no está instalada")?;
        let ayudante = copia(&carpeta).join("kywai.exe");
        if !ayudante.is_file() {
            return Err("falta la copia de la versión de ahora".into());
        }
        let dir = std::env::temp_dir().join(format!("kywai-{version}-{}", std::process::id()));
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let instalador = dir.join("kywai-instalador.exe");
        fs::write(&instalador, bytes).map_err(|e| e.to_string())?;
        let mut hijo = Command::new(ayudante)
            .arg(INSTALAR)
            .arg(std::process::id().to_string())
            .arg(&carpeta)
            .arg(&instalador)
            .arg(if reabrir { "1" } else { "0" })
            .args(sitio.map(Sitio::texto))
            .current_dir(&dir)
            .spawn()
            .map_err(|e| e.to_string())?;
        // Esta ventana se cierra cuando ya se ve la del ayudante, que está en el mismo sitio.
        if sitio.is_some() {
            let desde = std::time::Instant::now();
            let vista = ventana::esperar(&dir.join(VENTANA_AYUDANTE), ESPERA_RELEVO, || matches!(hijo.try_wait(), Ok(None)));
            apuntar(&format!("su ventana {} ({} ms)", if vista { "ya se ve" } else { "no llegó a verse" }, desde.elapsed().as_millis()));
        }
        Ok(())
    }
}
#[cfg(windows)]
pub use windows::{al_abrir, instalar, preparar_instalada};

#[cfg(test)]
mod tests {
    use super::*;

    const YA: Duration = Duration::from_millis(1);

    fn poner(carpeta: &Path, version: &str) {
        for f in IMPRESCINDIBLES {
            let ruta = carpeta.join(f);
            fs::create_dir_all(ruta.parent().unwrap()).unwrap();
            fs::write(ruta, version).unwrap();
        }
    }
    fn version(carpeta: &Path) -> String {
        fs::read_to_string(carpeta.join("kywai.exe")).unwrap_or_default()
    }
    /// Una kywai 1 instalada, con el ayudante preparado.
    fn instalada(nombre: &str) -> PathBuf {
        let raiz = std::env::temp_dir().join(format!("kywai relevo ñ {nombre}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&raiz);
        let carpeta = raiz.join("kywai");
        poner(&carpeta, "1");
        preparar(&carpeta).unwrap();
        carpeta
    }

    #[test]
    fn si_la_nueva_queda_puesta_se_queda() {
        let c = instalada("bien");
        assert!(relevar(&c, 1, || { poner(&c, "2"); true }, YA));
        assert_eq!(version(&c), "2");
        assert!(!marca(&c).exists());
        assert_eq!(que_hacer(&c, |_| true), AlAbrir::Seguir);
    }

    #[test]
    fn preparar_no_copia_el_nucleo_ni_lo_que_guarda_la_persona() {
        let c = instalada("rapida");
        fs::create_dir_all(c.join("mis cosas")).unwrap();
        fs::write(c.join("mis cosas/nota.md"), "mía").unwrap();
        fs::write(c.join("uninstall.exe"), "1").unwrap();
        preparar(&c).unwrap();
        let mut hay: Vec<_> = fs::read_dir(copia(&c)).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        hay.sort();
        assert_eq!(hay, ["kywai.exe", "uninstall.exe"]);
        // Falle o no, lo de la persona sigue en su sitio y no se duplica.
        for bien in [false, true] {
            assert_eq!(relevar(&c, 1, || { poner(&c, "2"); bien }, YA), bien);
            assert_eq!(fs::read_to_string(c.join("mis cosas/nota.md")).unwrap(), "mía");
            assert!(!copia(&c).join("mis cosas").exists());
            assert_eq!(version(&c), if bien { "2" } else { "1" });
            preparar(&c).unwrap();
        }
    }

    #[test]
    fn el_nucleo_se_aparta_antes_de_instalar_y_no_quedan_archivos_viejos() {
        let c = instalada("aparta");
        fs::write(c.join("nucleo/app/viejo.js"), "1").unwrap();
        assert!(relevar(&c, 1, || {
            assert!(!c.join("nucleo").exists());
            assert!(completa(&copia(&c)));
            poner(&c, "2");
            true
        }, YA));
        assert!(!c.join("nucleo/app/viejo.js").exists());
    }

    #[test]
    fn si_no_se_puede_apartar_se_copia_y_sigue() {
        let c = instalada("sin apartar");
        // Una carpeta con algo donde iba a quedar `nucleo` impide cambiarla de sitio.
        fs::create_dir_all(copia(&c).join("nucleo/estorbo")).unwrap();
        assert!(apartar(&c, 2, YA).is_err());
        assert!(completa(&c));
        // Y si no se puede guardar de ninguna forma, no se instala ni se toca nada.
        assert!(!relevar(&c, 1, || panic!("no debía instalar"), YA));
        assert_eq!(version(&c), "1");
        assert!(!marca(&c).exists());
        // El camino de copiar deja lo mismo.
        let a = c.with_file_name("otra");
        for i in 0..500 {
            fs::write(c.join(format!("nucleo/app/{i}.js")), format!("archivo {i}")).unwrap();
        }
        copiar(&c.join("nucleo"), &a).unwrap();
        for i in 0..500 {
            assert_eq!(fs::read_to_string(a.join(format!("app/{i}.js"))).unwrap(), format!("archivo {i}"));
        }
    }

    #[test]
    fn si_el_antivirus_quita_la_app_vuelve_la_de_antes() {
        let c = instalada("antivirus");
        let bien = relevar(&c, 1, || { poner(&c, "2"); fs::remove_file(c.join("kywai.exe")).unwrap(); true }, YA);
        assert!(!bien);
        assert_eq!(version(&c), "1");
        assert!(!marca(&c).exists());
    }

    #[test]
    fn si_el_instalador_falla_a_medias_vuelve_la_de_antes_entera() {
        let c = instalada("falla");
        assert!(!relevar(&c, 1, || { fs::create_dir_all(c.join("nucleo/app")).unwrap(); fs::write(c.join("nucleo/app/package.json"), "2").unwrap(); false }, YA));
        assert_eq!(fs::read_to_string(c.join("nucleo/app/package.json")).unwrap(), "1");
    }

    #[test]
    fn un_corte_a_medias_se_recupera_al_abrir() {
        let c = instalada("corte");
        fs::write(marca(&c), "77").unwrap();
        // Cortado antes de apartar: la instalada está entera, no hay nada que devolver.
        assert_eq!(que_hacer(&c, |_| false), AlAbrir::Seguir);
        apartar(&c, 1, YA).unwrap();
        fs::create_dir_all(c.join("nucleo/node")).unwrap();
        fs::write(c.join("nucleo/node/node.exe"), "").unwrap();
        assert_eq!(que_hacer(&c, |p| p == 77), AlAbrir::Esperar);
        assert_eq!(que_hacer(&c, |_| false), AlAbrir::Recuperar);
        // Recuperar es relevar sin instalador.
        relevar(&c, 1, || false, YA);
        assert!(completa(&c));
        assert_eq!(que_hacer(&c, |_| false), AlAbrir::Seguir);
    }

    #[test]
    fn si_no_se_puede_devolver_la_marca_y_la_copia_se_quedan() {
        let c = instalada("sin devolver");
        // Un archivo donde iba una carpeta: copiar encima falla siempre.
        relevar(&c, 1, || { fs::remove_dir_all(&c).unwrap(); fs::write(&c, "x").unwrap(); false }, YA);
        assert!(marca(&c).exists());
        assert!(completa(&copia(&c)));
    }

    #[test]
    fn las_ordenes_se_leen_enteras_o_nada() {
        let v = |a: &[&str]| a.iter().map(OsString::from).collect::<Vec<_>>();
        let o = leer_orden(&v(&[INSTALAR, "5", "C:/U/José M/kywai", "C:/T/i.exe", "1"])).unwrap();
        assert_eq!((o.pid, o.reabrir), (5, true));
        assert_eq!(o.instalador, Some(PathBuf::from("C:/T/i.exe")));
        assert_eq!(o.sitio, None);
        let o = leer_orden(&v(&[INSTALAR, "5", "C:/k", "C:/T/i.exe", "1", "10,20,1280,820,n"])).unwrap();
        assert_eq!(o.sitio, Sitio::leer("10,20,1280,820,n"));
        // Un sitio que no se entiende no impide instalar.
        assert!(leer_orden(&v(&[INSTALAR, "5", "C:/k", "C:/T/i.exe", "1", "x"])).unwrap().sitio.is_none());
        assert!(leer_orden(&v(&[INSTALAR, "5", "C:/k"])).is_none());
        assert!(leer_orden(&v(&[RECUPERAR, "5", "C:/k"])).unwrap().instalador.is_none());
    }
}
