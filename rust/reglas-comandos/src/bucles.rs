//! Agentes en bucle: la misma llamada 3 veces entre las 6 últimas, o el mismo error 3 veces seguidas.
//!
//! Lo mismo que hace el programa de recortar salidas (src/main/outputSqueeze.ts), pero sin arrancar Node: corre antes y
//! después de cada herramienta de Claude Code. Comparten el archivo de cada sesión y los textos, no las huellas: con el
//! motor en Rust, los bucles los lleva solo él.

use serde::{Deserialize, Serialize};
use std::hash::{DefaultHasher, Hash, Hasher};

const REPETIDAS: usize = 3;
const VENTANA: usize = 6;

pub const AVISO: &str = "kywai: llevas 3 veces la misma llamada (o el mismo error) sin avanzar. No la repitas: piensa qué está fallando y prueba otro enfoque.";
pub const PARADA: &str = "kywai: te has vuelto a quedar en bucle. No repitas esta llamada: para, y cuenta lo que ya tienes y qué te falta para seguir.";

/// Lo que se recuerda de una sesión (`sesiones/<id>.json`).
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Sesion {
    #[serde(default)]
    pub calls: Vec<String>,
    #[serde(default)]
    pub fails: Vec<String>,
    #[serde(default)]
    pub warned: bool,
    #[serde(default)]
    pub blocked: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Veredicto {
    Sigue,
    Aviso,
    Parada,
}

fn huella(herramienta: &str, texto: &str) -> String {
    let mut h = DefaultHasher::new();
    herramienta.hash(&mut h);
    texto.hash(&mut h);
    format!("{:016x}", h.finish())
}

fn herramienta(entrada: &serde_json::Value) -> &str {
    entrada
        .get("tool_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
}

/// Qué llamada es: la herramienta y sus argumentos.
pub fn clave(entrada: &serde_json::Value) -> String {
    let args = entrada
        .get("tool_input")
        .map_or_else(|| "null".into(), |v| v.to_string());
    huella(herramienta(entrada), &args)
}

/// Qué error es, sin contar los números (líneas, tiempos…). `None` si la llamada no falló.
pub fn clave_error(entrada: &serde_json::Value) -> Option<String> {
    if entrada.get("hook_event_name").and_then(|v| v.as_str()) != Some("PostToolUseFailure") {
        return None;
    }
    let error = entrada.get("error").and_then(|v| v.as_str())?;
    if error.is_empty() {
        return None;
    }
    let mut limpio = String::new();
    for c in error.chars().take(200) {
        if !c.is_ascii_digit() {
            limpio.push(c);
        } else if !limpio.ends_with('#') {
            limpio.push('#');
        }
    }
    Some(huella(herramienta(entrada), &limpio))
}

fn ultimas(mut lista: Vec<String>, nueva: &str) -> Vec<String> {
    lista.push(nueva.to_string());
    let sobra = lista.len().saturating_sub(VENTANA);
    lista.split_off(sobra)
}

impl Sesion {
    /// Apunta una llamada (y su error, si falló) y dice si el agente está dando vueltas.
    pub fn apuntar(&mut self, clave: &str, error: Option<&str>) -> Veredicto {
        self.calls = ultimas(std::mem::take(&mut self.calls), clave);
        let antes = std::mem::take(&mut self.fails);
        if let Some(e) = error {
            self.fails = ultimas(antes, e);
        }
        let misma = self.calls.iter().filter(|c| *c == clave).count() >= REPETIDAS;
        let mismo_error = error.is_some_and(|e| {
            self.fails.len() >= REPETIDAS && self.fails.iter().rev().take(REPETIDAS).all(|f| f == e)
        });
        if !misma && !mismo_error {
            return Veredicto::Sigue;
        }
        self.calls.clear();
        self.fails.clear();
        if self.warned {
            self.blocked = Some(clave.to_string());
            return Veredicto::Parada;
        }
        self.warned = true;
        Veredicto::Aviso
    }

    /// ¿Es la llamada que se paró por repetida?
    pub fn parada(&self, clave: &str) -> bool {
        self.blocked.as_deref() == Some(clave)
    }
}

/// El nombre del archivo de una sesión, o `None` si no trae un id que valga.
pub fn archivo_sesion(entrada: &serde_json::Value) -> Option<String> {
    let id: String = entrada
        .get("session_id")
        .and_then(|v| v.as_str())?
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
        .take(80)
        .collect();
    (!id.is_empty()).then(|| format!("{id}.json"))
}

/// ¿Puede que haya que recortar esta salida? Solo Bash que acabó bien con al menos `minimo` caracteres; si el comando lo
/// merece lo decide el programa de recortar, que solo se arranca entonces.
pub fn quiza_recortar(entrada: &serde_json::Value, minimo: usize) -> bool {
    if entrada.get("hook_event_name").and_then(|v| v.as_str()) != Some("PostToolUse")
        || herramienta(entrada) != "Bash"
    {
        return false;
    }
    let largo = |campo: &str| {
        entrada
            .pointer(&format!("/tool_response/{campo}"))
            .and_then(|v| v.as_str())
            .map_or(0, |s| s.encode_utf16().count())
    };
    largo("stdout") + largo("stderr") >= minimo
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    #[test]
    fn avisa_a_la_tercera_y_luego_para() {
        let e = json!({"tool_name":"Read","tool_input":{"file_path":"/x"},"hook_event_name":"PostToolUse"});
        let k = clave(&e);
        let mut s = Sesion::default();
        let v: Vec<_> = (0..6).map(|_| s.apuntar(&k, None)).collect();
        use Veredicto::*;
        assert_eq!(v, [Sigue, Sigue, Aviso, Sigue, Sigue, Parada]);
        assert!(s.parada(&k));
        assert!(!s.parada(&clave(
            &json!({"tool_name":"Read","tool_input":{"file_path":"/y"}})
        )));
    }

    #[test]
    fn el_mismo_error_con_otros_numeros_cuenta_y_uno_bueno_lo_corta() {
        let falla = |n: u32| json!({"tool_name":"Bash","tool_input":{"command":format!("x{n}")},"hook_event_name":"PostToolUseFailure","error":format!("línea {n}: no existe")});
        let mut s = Sesion::default();
        let mut pasa = |e: &serde_json::Value| s.apuntar(&clave(e), clave_error(e).as_deref());
        assert_eq!(pasa(&falla(1)), Veredicto::Sigue);
        assert_eq!(pasa(&falla(22)), Veredicto::Sigue);
        assert_eq!(
            pasa(&json!({"tool_name":"Read","tool_input":{}})),
            Veredicto::Sigue
        );
        assert_eq!(pasa(&falla(3)), Veredicto::Sigue);
        assert_eq!(pasa(&falla(4)), Veredicto::Sigue);
        assert_eq!(pasa(&falla(555)), Veredicto::Aviso);
    }

    #[test]
    fn solo_se_mira_recortar_lo_largo_de_bash() {
        let e = |t: &str, n: usize| json!({"hook_event_name":"PostToolUse","tool_name":t,"tool_response":{"stdout":"á".repeat(n)}});
        assert!(quiza_recortar(&e("Bash", 3000), 3000));
        assert!(!quiza_recortar(&e("Bash", 2999), 3000));
        assert!(!quiza_recortar(&e("Read", 9000), 3000));
    }

    #[test]
    fn el_id_de_sesion_no_sale_de_su_carpeta() {
        assert_eq!(
            archivo_sesion(&json!({"session_id":"../../a"})).unwrap(),
            "a.json"
        );
        assert_eq!(archivo_sesion(&json!({"session_id":"../"})), None);
    }
}
