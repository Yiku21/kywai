//! Archivos asignados a cada tarea antes de empezar (idea de OpenCognit, 5 dic 2026).
//!
//! Cuando el coordinador reparte trabajo en paralelo, cada tarea lleva los archivos que son suyos (`files` del plan,
//! con comodines). Mientras una tarea está en marcha, otra que intente escribir o editar uno de esos archivos recibe un
//! «no» con el motivo: de quién es y que lo avise en la pizarra. Leer siempre se puede.

use serde::{Deserialize, Serialize};

/// Los archivos de una tarea en marcha.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Asignacion {
    pub tarea: String,
    /// Número de la tarea en el plan (lo que lee la persona: «la tarea 2»).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub numero: Option<u32>,
    pub agente: String,
    /// Rutas relativas a la carpeta del proyecto, con `*` (dentro de una carpeta) y `**` (cualquier profundidad).
    pub archivos: Vec<String>,
}

/// El archivo de reparto de un proyecto: la carpeta del proyecto y lo asignado a cada tarea en marcha.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reparto {
    #[serde(default)]
    pub carpeta: String,
    #[serde(default)]
    pub tareas: Vec<Asignacion>,
}

/// Una ruta como se compara: barras normales, sin `./`, sin la carpeta del proyecto delante, y en Windows sin
/// distinguir mayúsculas. `None` si cae fuera de la carpeta del proyecto (eso no es de nadie).
pub fn relativa(ruta: &str, carpeta: &str, windows: bool) -> Option<String> {
    let norm = |s: &str| {
        let s = s.replace('\\', "/");
        let s = if windows { s.to_lowercase() } else { s };
        // Partes: sin vacías ni «.», y «..» sube una.
        let mut partes: Vec<&str> = Vec::new();
        let absoluta = s.starts_with('/');
        for p in s.split('/') {
            match p {
                "" | "." => {}
                ".." => {
                    partes.pop();
                }
                x => partes.push(x),
            }
        }
        let unida = partes.join("/");
        if absoluta { format!("/{unida}") } else { unida }
    };
    let r = norm(ruta);
    let es_absoluta = r.starts_with('/') || r.as_bytes().get(1) == Some(&b':');
    if !es_absoluta {
        return Some(r);
    }
    let c = norm(carpeta);
    if c.is_empty() {
        return None;
    }
    let resto = r.strip_prefix(&c)?;
    if resto.is_empty() {
        return Some(String::new());
    }
    resto.strip_prefix('/').map(str::to_string)
}

/// Comodines de ruta: `*` y `?` dentro de un trozo, `**` cualquier número de carpetas. Un patrón que acaba en `/`
/// es la carpeta entera.
pub fn encaja_ruta(patron: &str, ruta: &str, windows: bool) -> bool {
    let p = patron.replace('\\', "/");
    let p = p.trim_start_matches("./");
    let p = if windows {
        p.to_lowercase()
    } else {
        p.to_string()
    };
    let p = if let Some(carpeta) = p.strip_suffix('/') {
        format!("{carpeta}/**")
    } else {
        p
    };
    let pp: Vec<&str> = p.split('/').filter(|s| !s.is_empty()).collect();
    let rr: Vec<&str> = ruta.split('/').filter(|s| !s.is_empty()).collect();
    trozos(&pp, &rr)
}

fn trozos(p: &[&str], r: &[&str]) -> bool {
    match p.first() {
        None => r.is_empty(),
        Some(&"**") => (0..=r.len()).any(|i| trozos(&p[1..], &r[i..])),
        Some(x) => !r.is_empty() && crate::glob(x, r[0]) && trozos(&p[1..], &r[1..]),
    }
}

/// De quién es este archivo, si es de otra tarea en marcha. `carpeta`: la de la tarea que escribe (cada tarea puede
/// trabajar en su propia copia del proyecto; lo que cuenta es la ruta dentro de ella).
pub fn duenio<'a>(
    reparto: &'a Reparto,
    mi_tarea: &str,
    ruta: &str,
    carpeta: &str,
    windows: bool,
) -> Option<&'a Asignacion> {
    let rel = relativa(ruta, carpeta, windows)?;
    reparto
        .tareas
        .iter()
        .filter(|a| a.tarea != mi_tarea)
        .find(|a| a.archivos.iter().any(|p| encaja_ruta(p, &rel, windows)))
}

/// Las rutas que escribe una herramienta de Claude Code (Write, Edit, MultiEdit, NotebookEdit).
pub fn rutas_que_escribe(entrada: &serde_json::Value) -> Vec<String> {
    let herramienta = entrada
        .get("tool_name")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if !matches!(herramienta, "Write" | "Edit" | "MultiEdit" | "NotebookEdit") {
        return Vec::new();
    }
    ["/tool_input/file_path", "/tool_input/notebook_path"]
        .iter()
        .filter_map(|p| entrada.pointer(p).and_then(|v| v.as_str()))
        .map(str::to_string)
        .collect()
}

/// Lo que contesta el gancho PreToolUse: un «no» si el archivo es de otra tarea en marcha.
pub fn gancho_reparto(
    entrada: &serde_json::Value,
    reparto: &Reparto,
    mi_tarea: &str,
    windows: bool,
) -> Option<serde_json::Value> {
    // Claude Code manda la carpeta de trabajo de la llamada en `cwd`; si no, la del proyecto.
    let carpeta = entrada
        .get("cwd")
        .and_then(|v| v.as_str())
        .filter(|c| !c.is_empty())
        .unwrap_or(&reparto.carpeta);
    for ruta in rutas_que_escribe(entrada) {
        if let Some(a) = duenio(reparto, mi_tarea, &ruta, carpeta, windows) {
            let quien = match a.numero {
                Some(n) => format!("la tarea {n} ({})", a.agente),
                None => a.agente.clone(),
            };
            let motivo = format!(
                "Ese archivo está asignado a {quien}, que sigue trabajando en él. No lo cambies ni lo copies a otro sitio: si lo necesitas, escríbelo en la pizarra del equipo y sigue con tus archivos."
            );
            return Some(
                serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": motivo } }),
            );
        }
    }
    None
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn reparto() -> Reparto {
        Reparto {
            carpeta: "C:\\Proyectos\\app".into(),
            tareas: vec![
                Asignacion {
                    tarea: "t1".into(),
                    numero: Some(1),
                    agente: "Claude".into(),
                    archivos: vec!["src/ui/".into(), "src/App.tsx".into()],
                },
                Asignacion {
                    tarea: "t2".into(),
                    numero: Some(2),
                    agente: "Codex".into(),
                    archivos: vec!["server/**/*.ts".into()],
                },
            ],
        }
    }

    #[test]
    fn rutas_relativas_y_fuera() {
        assert_eq!(
            relativa(
                "C:\\Proyectos\\app\\src\\ui\\a.tsx",
                "C:\\Proyectos\\app",
                true
            )
            .as_deref(),
            Some("src/ui/a.tsx")
        );
        assert_eq!(
            relativa("c:/proyectos/APP/src/x.ts", "C:\\Proyectos\\app", true).as_deref(),
            Some("src/x.ts")
        );
        assert_eq!(
            relativa("./src/../src/x.ts", "/p", false).as_deref(),
            Some("src/x.ts")
        );
        assert_eq!(relativa("/otra/x.ts", "/p", false), None);
        assert_eq!(relativa("/pp/x.ts", "/p", false), None);
    }

    #[test]
    fn comodines_de_ruta() {
        assert!(encaja_ruta("src/ui/", "src/ui/a/b.tsx", false));
        assert!(encaja_ruta("server/**/*.ts", "server/api/v1/x.ts", false));
        assert!(encaja_ruta("server/**/*.ts", "server/x.ts", false));
        assert!(!encaja_ruta("server/**/*.ts", "server/x.js", false));
        assert!(!encaja_ruta("src/*.ts", "src/a/b.ts", false));
        assert!(encaja_ruta("SRC/App.tsx", "src/app.tsx", true));
    }

    #[test]
    fn frena_al_otro_y_deja_al_duenio() {
        let r = reparto();
        let e = serde_json::json!({"tool_name":"Edit","tool_input":{"file_path":"C:\\Proyectos\\app\\src\\ui\\Boton.tsx"}});
        let no = gancho_reparto(&e, &r, "t2", true).unwrap();
        assert_eq!(
            no.pointer("/hookSpecificOutput/permissionDecision")
                .unwrap(),
            "deny"
        );
        assert!(no.to_string().contains("la tarea 1 (Claude)"));
        assert!(gancho_reparto(&e, &r, "t1", true).is_none());
        let leer = serde_json::json!({"tool_name":"Read","tool_input":{"file_path":"C:\\Proyectos\\app\\src\\ui\\Boton.tsx"}});
        assert!(gancho_reparto(&leer, &r, "t2", true).is_none());
        let libre = serde_json::json!({"tool_name":"Write","tool_input":{"file_path":"C:\\Proyectos\\app\\README.md"}});
        assert!(gancho_reparto(&libre, &r, "t2", true).is_none());
        // Otra tarea en su propia copia del proyecto: cuenta la ruta dentro de su carpeta.
        let copia = serde_json::json!({"cwd":"D:\\copias\\t2","tool_name":"Write","tool_input":{"file_path":"D:\\copias\\t2\\src\\App.tsx"}});
        assert!(gancho_reparto(&copia, &r, "t2", true).is_some());
    }
}
