//! `kywai-reglas`: las reglas de comandos de kywai fuera del núcleo.
//!
//! - Gancho PreToolUse de Claude Code: `kywai-reglas --reglas <archivo.json> [--avisos <archivo.jsonl>]`, con la
//!   entrada del gancho por stdin. Escribe en stdout la decisión (deny / ask) o nada, y apunta en el archivo de
//!   avisos cada comando que encajó con una regla, para que kywai lo cuente en el chat.
//!   Con `--avisos-dir <carpeta>`, el archivo es `<carpeta>/<KYWAI_LLAMADA>.jsonl` (una llamada de kywai, una lista).
//! - Las de fábrica: `kywai-reglas --fabrica` escribe `{"reglas": […]}` (lo que Ajustes muestra al empezar).
//! - Consulta: `kywai-reglas --reglas <archivo.json> --consola bash|powershell --comando "<comando>"` escribe la
//!   decisión en JSON (para otros agentes y para probar reglas en Ajustes).
//!
//! - Archivos asignados: con `--reparto-dir <carpeta>`, el gancho lee `<carpeta>/<KYWAI_PROYECTO>.json` y frena las
//!   escrituras (Write, Edit…) en archivos de otra tarea en marcha (KYWAI_TAREA es la propia).
//!
//! - Con `--ahorro-dir <carpeta>`, el mismo programa vigila los bucles (bucles.rs): `--gancho antes` va en PreToolUse de
//!   todas las herramientas y `--gancho despues` en PostToolUse. Así no arranca Node en cada herramienta: solo cuando un
//!   comando de Bash deja una salida larga, con `--recortar-con <node> --recortar <kywai-ahorro.cjs>`.
//!
//! Sin archivo de reglas, o si no se puede leer, valen las de fábrica: un archivo roto no debe abrir la puerta.

use reglas_comandos::bucles::{self, Sesion, Veredicto};
use reglas_comandos::reparto::{Reparto, gancho_reparto};
use reglas_comandos::{Consola, Reglas, decidir, gancho, motivo, predeterminadas};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

/// Por debajo de esto no se recorta nada (MIN_CHARS de outputSqueeze.ts).
const MINIMO_RECORTE: usize = 3000;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let valor = |nombre: &str| {
        args.iter()
            .position(|a| a == nombre)
            .and_then(|i| args.get(i + 1))
            .cloned()
    };
    let reglas = valor("--reglas")
        .and_then(|ruta| std::fs::read_to_string(ruta).ok())
        .and_then(|texto| serde_json::from_str::<Reglas>(&texto).ok())
        .map(|r| r.reglas)
        .unwrap_or_else(predeterminadas);

    if args.iter().any(|a| a == "--fabrica") {
        println!("{}", serde_json::json!({ "reglas": predeterminadas() }));
        return;
    }

    if let Some(comando) = valor("--comando") {
        let consola = if valor("--consola").as_deref() == Some("powershell") {
            Consola::Powershell
        } else {
            Consola::Bash
        };
        let d = decidir(&comando, consola, &reglas);
        let salida = serde_json::json!({
            "accion": d.accion,
            "regla": d.regla,
            "programa": d.tramo.as_ref().map(|t| t.programa.clone()),
            "motivo": motivo(&d, &reglas),
        });
        println!("{salida}");
        return;
    }

    let mut bytes = Vec::new();
    if std::io::stdin().read_to_end(&mut bytes).is_err() {
        return;
    }
    // Un carácter roto en la entrada no debe saltarse las reglas.
    let texto = String::from_utf8_lossy(&bytes);
    let Ok(entrada) = serde_json::from_str::<serde_json::Value>(&texto) else {
        return;
    };
    let ahorro = valor("--ahorro-dir").map(PathBuf::from);
    if valor("--gancho").as_deref() == Some("despues") {
        if let Some(dir) = ahorro {
            let recortar = valor("--recortar-con").zip(valor("--recortar"));
            if let Some(salida) = despues(&entrada, &bytes, &dir, recortar) {
                println!("{salida}");
            }
        }
        return;
    }
    if let Some(no) = ahorro.and_then(|dir| repetida(&entrada, &dir)) {
        println!("{no}");
        return;
    }
    if let Some(no) = reparto_de(&valor("--reparto-dir"))
        .and_then(|(r, tarea)| gancho_reparto(&entrada, &r, &tarea, cfg!(windows)))
    {
        println!("{no}");
        return;
    }
    let ahora = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64);
    let (salida, aviso) = gancho(&entrada, &reglas, ahora);
    let ruta = valor("--avisos").or_else(|| {
        let carpeta = valor("--avisos-dir")?;
        let nombre = llamada("general");
        Some(
            Path::new(&carpeta)
                .join(format!("{nombre}.jsonl"))
                .to_string_lossy()
                .into_owned(),
        )
    });
    if let (Some(aviso), Some(ruta)) = (aviso, ruta)
        && let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(ruta)
    {
        let _ = writeln!(f, "{aviso}");
    }
    if let Some(salida) = salida {
        println!("{salida}");
    }
}

/// El reparto del proyecto de esta llamada y la tarea propia, si los hay.
fn reparto_de(carpeta: &Option<String>) -> Option<(Reparto, String)> {
    let limpio = |v: &str| -> String {
        v.chars()
            .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
            .take(80)
            .collect()
    };
    let proyecto = limpio(&std::env::var("KYWAI_PROYECTO").ok()?);
    let tarea = std::env::var("KYWAI_TAREA").ok()?;
    if proyecto.is_empty() || tarea.is_empty() {
        return None;
    }
    let texto =
        std::fs::read_to_string(Path::new(carpeta.as_ref()?).join(format!("{proyecto}.json")))
            .ok()?;
    Some((serde_json::from_str(&texto).ok()?, tarea))
}

/// El nombre de esta llamada de kywai (KYWAI_LLAMADA), o `si_no`.
fn llamada(si_no: &str) -> String {
    let id: String = std::env::var("KYWAI_LLAMADA")
        .unwrap_or_default()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
        .take(64)
        .collect();
    if id.is_empty() { si_no.into() } else { id }
}

/// Apunta para «Uso y coste» que se avisó de un bucle o se paró una llamada (lo lee takeSqueezeTotals).
fn apuntar(dir: &Path, que: &str) {
    let d = dir.join("llamadas");
    let _ = std::fs::create_dir_all(&d);
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(d.join(format!("{}.jsonl", llamada("hermes"))))
    {
        let _ = writeln!(f, "{}", serde_json::json!({ "k": que }));
    }
}

fn leer_sesion(archivo: &Path) -> Sesion {
    std::fs::read_to_string(archivo)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

/// Antes de una herramienta: el «no» si es la llamada que ya se paró por repetida.
fn repetida(entrada: &serde_json::Value, dir: &Path) -> Option<serde_json::Value> {
    let archivo = dir.join("sesiones").join(bucles::archivo_sesion(entrada)?);
    if !leer_sesion(&archivo).parada(&bucles::clave(entrada)) {
        return None;
    }
    apuntar(dir, "parada");
    Some(
        serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": bucles::PARADA } }),
    )
}

/// Después de una herramienta: apunta la llamada, avisa si da vueltas y recorta la salida si es larga.
fn despues(
    entrada: &serde_json::Value,
    bytes: &[u8],
    dir: &Path,
    recortar: Option<(String, String)>,
) -> Option<serde_json::Value> {
    let mut contexto = None;
    if let Some(nombre) = bucles::archivo_sesion(entrada) {
        let carpeta = dir.join("sesiones");
        let archivo = carpeta.join(nombre);
        let mut sesion = leer_sesion(&archivo);
        let v = sesion.apuntar(
            &bucles::clave(entrada),
            bucles::clave_error(entrada).as_deref(),
        );
        let _ = std::fs::create_dir_all(&carpeta);
        if let Ok(t) = serde_json::to_string(&sesion) {
            let _ = std::fs::write(&archivo, t);
        }
        if v != Veredicto::Sigue {
            apuntar(dir, "bucle");
            contexto = Some(if v == Veredicto::Aviso {
                bucles::AVISO
            } else {
                bucles::PARADA
            });
        }
    }
    let mut salida = recortar
        .filter(|_| bucles::quiza_recortar(entrada, MINIMO_RECORTE))
        .and_then(|(node, programa)| recorte(&node, &programa, dir, bytes));
    if let Some(c) = contexto {
        let s = salida.get_or_insert_with(
            || serde_json::json!({ "hookSpecificOutput": { "hookEventName": entrada.get("hook_event_name") } }),
        );
        s["hookSpecificOutput"]["additionalContext"] = c.into();
    }
    salida
}

/// La respuesta del programa de recortar (outputSqueeze.ts), si recortó algo.
fn recorte(node: &str, programa: &str, dir: &Path, bytes: &[u8]) -> Option<serde_json::Value> {
    use std::process::{Command, Stdio};
    let mut c = Command::new(node);
    c.arg(programa)
        .arg("claude-recorte")
        .arg(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // sin ventana de consola
    }
    let mut hijo = c.spawn().ok()?;
    // Lee toda la entrada antes de escribir nada: no se pueden quedar esperando el uno al otro.
    let _ = hijo.stdin.take()?.write_all(bytes);
    let o = hijo.wait_with_output().ok()?;
    let v: serde_json::Value = serde_json::from_slice(&o.stdout).ok()?;
    v.get("hookSpecificOutput")
        .is_some_and(|h| h.is_object())
        .then_some(v)
}
