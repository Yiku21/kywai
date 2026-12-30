//! Reglas de kywai para los comandos de terminal de los agentes.
//!
//! Antes de que un agente ejecute un comando, kywai lo parte en tramos (cada programa que se lanzaría, también los
//! que van dentro de `bash -c "…"`, `$(…)`, `powershell -Command …`, `find -exec …` o detrás de `sudo`) y lo compara
//! con las reglas que la persona puso en Ajustes. Cada regla dice qué hacer con ese programa: permitir, avisar,
//! preguntar o bloquear. Gana la más fuerte de las que encajan.
//!
//! Es una barrera de sentido común, no una caja de arena: un agente decidido puede escribir un script y ejecutarlo.
//! Sirve para que los descuidos peligrosos (borrar todo, forzar un push, formatear un disco) no pasen sin que lo veas.
//!
//! Este crate es el motor de verdad para kywai 2.0: el núcleo en TypeScript lo usa hoy a través del binario
//! `kywai-reglas` (gancho PreToolUse de Claude Code) y el núcleo en Rust lo usará directamente.

#![forbid(unsafe_code)]

pub mod bucles;
pub mod reparto;

use serde::{Deserialize, Serialize};

/// Qué hacer con un comando. El orden importa: gana la más fuerte.
#[derive(
    Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
)]
#[serde(rename_all = "lowercase")]
pub enum Accion {
    #[default]
    Permitir,
    /// Se ejecuta, pero kywai te lo cuenta en el chat.
    Avisar,
    /// El agente espera a que digas sí o no.
    Preguntar,
    /// No se ejecuta; el agente recibe el motivo.
    Bloquear,
}

/// La consola donde va el comando: cambia cómo se leen las comillas, los escapes y los parámetros.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Consola {
    #[default]
    Bash,
    Powershell,
}

/// Una regla de Ajustes.
///
/// - `programa`: nombre del programa, sin ruta ni `.exe`, sin distinguir mayúsculas. Admite `*` y `?`
///   (`mkfs*`). También encaja con los envoltorios (`sudo`) y, en PowerShell, con el cmdlet de un alias
///   (`rm` → `remove-item`).
/// - `contiene`: cada patrón tiene que encajar con algún argumento. `*` y `?` como comodines. En Bash, un patrón
///   `-x` (un guion y una letra) encaja con cualquier grupo de opciones cortas que tenga esa letra (`-rf`, `-fr`).
///   En PowerShell, `-nombre` encaja con su abreviatura (`-Rec` para `-Recurse`) y no distingue mayúsculas.
/// - `trasTubo`: solo si el programa recibe por tubería lo de otro (`curl … | sh`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Regla {
    pub programa: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub contiene: Vec<String>,
    #[serde(default, skip_serializing_if = "es_falso")]
    pub tras_tubo: bool,
    pub accion: Accion,
    /// Lo que la persona lee en Ajustes y el agente recibe como motivo.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nota: Option<String>,
    #[serde(default = "verdadero", skip_serializing_if = "es_verdadero")]
    pub activa: bool,
}

fn es_falso(b: &bool) -> bool {
    !*b
}
fn es_verdadero(b: &bool) -> bool {
    *b
}
fn verdadero() -> bool {
    true
}

/// El archivo de reglas (`{"reglas": […]}`).
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Reglas {
    #[serde(default)]
    pub reglas: Vec<Regla>,
}

/// Un programa que el comando lanzaría.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Tramo {
    /// Tal cual se escribió, sin ruta ni extensión y en minúsculas.
    pub programa: String,
    /// En PowerShell, el cmdlet al que apunta un alias (`rm` → `remove-item`).
    pub alias_de: Option<String>,
    /// Lo que iba delante y lanza al programa (`sudo`, `env`, `nohup`…).
    pub envoltorios: Vec<String>,
    pub args: Vec<String>,
    /// Recibe por tubería la salida de otro programa.
    pub tras_tubo: bool,
    pub consola: Consola,
}

/// Lo que se decide para un comando entero.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Decision {
    pub accion: Accion,
    /// La regla (posición en la lista) que decidió; `None` si ninguna encajó.
    pub regla: Option<usize>,
    /// El tramo que la hizo saltar.
    pub tramo: Option<Tramo>,
}

/// Decide qué hacer con un comando: la regla más fuerte que encaje con alguno de sus tramos (a igualdad, la primera
/// de la lista). Sin ninguna, se permite.
pub fn decidir(comando: &str, consola: Consola, reglas: &[Regla]) -> Decision {
    let mut mejor = Decision {
        accion: Accion::Permitir,
        regla: None,
        tramo: None,
    };
    for tramo in tramos(comando, consola) {
        for (i, regla) in reglas.iter().enumerate() {
            if !regla.activa || !encaja(regla, &tramo) {
                continue;
            }
            let gana = mejor.regla.is_none_or(|j| {
                regla.accion > mejor.accion || (regla.accion == mejor.accion && i < j)
            });
            if gana {
                mejor = Decision {
                    accion: regla.accion,
                    regla: Some(i),
                    tramo: Some(tramo.clone()),
                };
            }
        }
    }
    mejor
}

/// ¿Encaja la regla con este tramo?
pub fn encaja(regla: &Regla, tramo: &Tramo) -> bool {
    if regla.tras_tubo && !tramo.tras_tubo {
        return false;
    }
    let pat = regla.programa.to_lowercase();
    let nombre = glob(&pat, &tramo.programa)
        || tramo.alias_de.as_deref().is_some_and(|a| glob(&pat, a))
        || tramo.envoltorios.iter().any(|e| glob(&pat, e));
    nombre
        && regla.contiene.iter().all(|p| {
            tramo.args.iter().any(|a| {
                arg_encaja(p, a, tramo.consola)
                    || (tramo.consola == Consola::Bash && otra_forma(&tramo.programa, p, a))
            })
        })
}

/// Otra forma de escribir la misma opción: `rm -R` y `rm --recursive` son `rm -r`. Las largas admiten abreviatura
/// (`--recurs`), como hacen los programas de GNU y git.
fn otra_forma(programa: &str, patron: &str, arg: &str) -> bool {
    let (corta, larga) = match (programa, patron) {
        ("rm", "-r") => ("-R", "--recursive"),
        ("rm", "-f") => ("-f", "--force"),
        ("chmod", "-R") => ("-R", "--recursive"),
        ("git", "-f") => ("-f", "--force"),
        _ => return false,
    };
    arg_encaja(corta, arg, Consola::Bash) || (arg.len() > 2 && larga.starts_with(arg))
}

fn arg_encaja(patron: &str, arg: &str, consola: Consola) -> bool {
    match consola {
        Consola::Bash => {
            let p: Vec<char> = patron.chars().collect();
            if p.len() == 2 && p[0] == '-' && p[1].is_ascii_alphanumeric() {
                let a: Vec<char> = arg.chars().collect();
                if a.len() >= 2
                    && a[0] == '-'
                    && a[1] != '-'
                    && a[1..].iter().all(|c| c.is_ascii_alphanumeric())
                {
                    return a[1..].contains(&p[1]);
                }
            }
            glob(patron, arg)
        }
        Consola::Powershell => {
            let p = patron.to_lowercase();
            let a = arg.to_lowercase();
            if p.starts_with('-') && !p.contains(['*', '?']) && a.starts_with('-') && a.len() >= 2 {
                // `-Recurse:$true` cuenta como `-Recurse`; `-Rec` es su abreviatura.
                let nombre = a.split(':').next().unwrap_or(&a);
                if nombre.len() >= 2 && p.starts_with(nombre) {
                    return true;
                }
            }
            glob(&p, &a)
        }
    }
}

/// Comodines `*` (cualquier cosa) y `?` (un carácter) sobre todo el texto. `\*` y `\?` son el carácter tal cual.
pub fn glob(patron: &str, texto: &str) -> bool {
    // (carácter, ¿es comodín?)
    let mut p: Vec<(char, bool)> = Vec::new();
    let mut it = patron.chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '\\' if matches!(it.peek(), Some('*' | '?')) => p.push((it.next().unwrap_or(c), false)),
            '*' | '?' => p.push((c, true)),
            _ => p.push((c, false)),
        }
    }
    let t: Vec<char> = texto.chars().collect();
    let (mut i, mut j) = (0usize, 0usize);
    let (mut estrella, mut desde) = (None::<usize>, 0usize);
    while j < t.len() {
        if i < p.len() && (p[i] == ('?', true) || (!p[i].1 && p[i].0 == t[j])) {
            i += 1;
            j += 1;
        } else if i < p.len() && p[i] == ('*', true) {
            estrella = Some(i);
            desde = j;
            i += 1;
        } else if let Some(s) = estrella {
            i = s + 1;
            desde += 1;
            j = desde;
        } else {
            return false;
        }
    }
    while i < p.len() && p[i] == ('*', true) {
        i += 1;
    }
    i == p.len()
}

// ───────────────────────────── Partir el comando ─────────────────────────────

#[derive(Clone, Debug, PartialEq, Eq)]
enum Ficha {
    Palabra(String),
    /// Lo que se le da a leer con `<<< "…"`.
    Texto(String),
    /// `;`, `&&`, `||`, `&`, salto de línea, paréntesis.
    Corte,
    /// `|`, `|&`.
    Tubo,
}

/// Lo que sale de leer un comando: las fichas y los subcomandos que van dentro (`$(…)`, `` `…` ``).
struct Lectura {
    fichas: Vec<Ficha>,
    dentro: Vec<String>,
}

// La macro deja la palabra y sus marcas a cero también al final, donde ya no se leen.
#[allow(unused_assignments)]
fn leer(s: &str, consola: Consola) -> Lectura {
    let c: Vec<char> = s.chars().collect();
    let mut fichas = Vec::new();
    let mut dentro = Vec::new();
    let mut palabra = String::new();
    let mut hay_palabra = false;
    let mut saltar_siguiente = false;
    let mut texto_siguiente = false;
    let mut i = 0usize;

    macro_rules! cerrar {
        () => {
            if hay_palabra {
                if texto_siguiente {
                    texto_siguiente = false;
                    fichas.push(Ficha::Texto(std::mem::take(&mut palabra)));
                } else if saltar_siguiente {
                    saltar_siguiente = false;
                } else {
                    fichas.push(Ficha::Palabra(std::mem::take(&mut palabra)));
                }
                palabra.clear();
                hay_palabra = false;
            }
        };
    }

    while i < c.len() {
        let ch = c[i];
        match ch {
            ' ' | '\t' | '\r' => {
                cerrar!();
                i += 1;
            }
            '\n' => {
                cerrar!();
                fichas.push(Ficha::Corte);
                i += 1;
            }
            '#' if !hay_palabra => {
                while i < c.len() && c[i] != '\n' {
                    i += 1;
                }
            }
            '\'' => {
                hay_palabra = true;
                i += 1;
                while i < c.len() && c[i] != '\'' {
                    palabra.push(c[i]);
                    i += 1;
                }
                i += 1;
            }
            '"' => {
                hay_palabra = true;
                i += 1;
                while i < c.len() && c[i] != '"' {
                    match c[i] {
                        '\\' if consola == Consola::Bash
                            && i + 1 < c.len()
                            && matches!(c[i + 1], '"' | '\\' | '$' | '`') =>
                        {
                            palabra.push(c[i + 1]);
                            i += 2;
                        }
                        '`' if consola == Consola::Powershell && i + 1 < c.len() => {
                            palabra.push(c[i + 1]);
                            i += 2;
                        }
                        '`' if consola == Consola::Bash => {
                            let (sub, fin) = hasta(&c, i + 1, '`');
                            dentro.push(sub);
                            i = fin;
                        }
                        '$' if i + 1 < c.len() && c[i + 1] == '(' => {
                            let (sub, fin) = parentesis(&c, i + 2);
                            dentro.push(sub);
                            i = fin;
                        }
                        x => {
                            palabra.push(x);
                            i += 1;
                        }
                    }
                }
                i += 1;
            }
            '\\' if consola == Consola::Bash => {
                if i + 1 < c.len() {
                    if c[i + 1] != '\n' {
                        palabra.push(c[i + 1]);
                        hay_palabra = true;
                    }
                    i += 2;
                } else {
                    i += 1;
                }
            }
            '`' if consola == Consola::Powershell => {
                if i + 1 < c.len() {
                    if c[i + 1] != '\n' {
                        palabra.push(c[i + 1]);
                        hay_palabra = true;
                    }
                    i += 2;
                } else {
                    i += 1;
                }
            }
            '`' => {
                let (sub, fin) = hasta(&c, i + 1, '`');
                dentro.push(sub);
                hay_palabra = true;
                i = fin;
            }
            '$' if i + 1 < c.len() && c[i + 1] == '(' => {
                let (sub, fin) = parentesis(&c, i + 2);
                dentro.push(sub);
                hay_palabra = true;
                i = fin;
            }
            '<' | '>' if c.get(i + 1) == Some(&'(') && consola == Consola::Bash => {
                // Sustitución de proceso: <(…) y >(…) lanzan su propio comando.
                let (sub, fin) = parentesis(&c, i + 2);
                dentro.push(sub);
                hay_palabra = true;
                i = fin;
            }
            '<' | '>' => {
                // Redirección: el número de delante (2>) y el archivo de detrás no son argumentos.
                if hay_palabra && palabra.chars().all(|x| x.is_ascii_digit()) {
                    palabra.clear();
                    hay_palabra = false;
                } else {
                    cerrar!();
                }
                if consola == Consola::Bash && c[i..].starts_with(&['<', '<', '<']) {
                    i += 3;
                    texto_siguiente = true;
                    continue;
                }
                i += 1;
                while i < c.len() && matches!(c[i], '<' | '>' | '|') {
                    i += 1;
                }
                if i < c.len() && c[i] == '&' {
                    i += 1;
                    while i < c.len() && (c[i].is_ascii_digit() || c[i] == '-') {
                        i += 1;
                    }
                } else {
                    saltar_siguiente = true;
                }
            }
            ';' | '(' | ')' => {
                cerrar!();
                fichas.push(Ficha::Corte);
                i += 1;
            }
            // En PowerShell, { … } es un bloque de órdenes (Invoke-Command { … }); en Bash `{}` es una palabra.
            '{' | '}' if consola == Consola::Powershell => {
                cerrar!();
                fichas.push(Ficha::Corte);
                i += 1;
            }
            '&' => {
                cerrar!();
                if c.get(i + 1) == Some(&'>') {
                    // &> archivo
                    i += 1;
                    while i < c.len() && c[i] == '>' {
                        i += 1;
                    }
                    saltar_siguiente = true;
                } else {
                    fichas.push(Ficha::Corte);
                    i += if c.get(i + 1) == Some(&'&') { 2 } else { 1 };
                }
            }
            '|' => {
                cerrar!();
                if c.get(i + 1) == Some(&'|') {
                    fichas.push(Ficha::Corte);
                    i += 2;
                } else {
                    fichas.push(Ficha::Tubo);
                    i += if c.get(i + 1) == Some(&'&') { 2 } else { 1 };
                }
            }
            x => {
                palabra.push(x);
                hay_palabra = true;
                i += 1;
            }
        }
    }
    cerrar!();
    Lectura { fichas, dentro }
}

/// Lo que hay hasta el siguiente `fin` (sin él) y dónde seguir.
fn hasta(c: &[char], desde: usize, fin: char) -> (String, usize) {
    let mut i = desde;
    let mut s = String::new();
    while i < c.len() && c[i] != fin {
        s.push(c[i]);
        i += 1;
    }
    (s, (i + 1).min(c.len()))
}

/// Lo que hay hasta el paréntesis que cierra (contando los de dentro) y dónde seguir.
fn parentesis(c: &[char], desde: usize) -> (String, usize) {
    let mut i = desde;
    let mut nivel = 1usize;
    let mut s = String::new();
    while i < c.len() {
        match c[i] {
            '(' => nivel += 1,
            ')' => {
                nivel -= 1;
                if nivel == 0 {
                    return (s, i + 1);
                }
            }
            _ => {}
        }
        s.push(c[i]);
        i += 1;
    }
    (s, c.len())
}

/// Palabras de Bash que van delante del programa y no son el programa.
const CLAVES: &[&str] = &[
    "if", "then", "else", "elif", "fi", "do", "done", "while", "until", "!", "time", "{", "}",
    "case", "esac", "coproc",
];

/// Las consolas de Unix: ejecutan el texto que se les da.
const CONSOLAS: &[&str] = &["bash", "sh", "zsh", "dash", "ksh", "fish", "ash"];

/// Programas que lanzan a otro: el programa de verdad es el de detrás.
const ENVOLTORIOS: &[&str] = &[
    "sudo",
    "doas",
    "env",
    "nice",
    "nohup",
    "time",
    "command",
    "exec",
    "builtin",
    "stdbuf",
    "timeout",
    "ionice",
    "xargs",
    "chroot",
    "runas",
    "start-process",
    "caffeinate",
    "watch",
];

/// Opciones de un envoltorio que llevan un valor detrás (`sudo -u root`).
fn opcion_con_valor(envoltorio: &str, opcion: &str) -> bool {
    match envoltorio {
        "sudo" => matches!(
            opcion,
            "-u" | "-g"
                | "-U"
                | "-C"
                | "-h"
                | "-p"
                | "-r"
                | "-t"
                | "-D"
                | "-R"
                | "-T"
                | "--user"
                | "--group"
                | "--other-user"
                | "--chdir"
                | "--host"
                | "--prompt"
        ),
        "doas" => matches!(opcion, "-u" | "-C"),
        "nice" => matches!(opcion, "-n" | "--adjustment"),
        "ionice" => matches!(opcion, "-c" | "-n" | "-p"),
        "timeout" => matches!(opcion, "-s" | "-k" | "--signal" | "--kill-after"),
        "xargs" => matches!(
            opcion,
            "-I" | "-n" | "-P" | "-L" | "-d" | "-E" | "-s" | "-a"
        ),
        "env" => matches!(opcion, "-u" | "-C" | "--unset" | "--chdir"),
        "watch" => matches!(opcion, "-n" | "-d"),
        "start-process" => matches!(
            opcion.to_lowercase().as_str(),
            "-argumentlist" | "-workingdirectory" | "-verb" | "-windowstyle"
        ),
        _ => false,
    }
}

/// Alias de PowerShell que apuntan a cmdlets que importan.
fn alias_powershell(nombre: &str) -> Option<&'static str> {
    Some(match nombre {
        "rm" | "del" | "ri" | "rmdir" | "rd" | "erase" => "remove-item",
        "iex" => "invoke-expression",
        "iwr" | "curl" | "wget" => "invoke-webrequest",
        "irm" => "invoke-restmethod",
        "saps" | "start" => "start-process",
        "mv" | "move" | "mi" => "move-item",
        "cp" | "copy" | "cpi" => "copy-item",
        "sc" => "set-content",
        "kill" | "spps" => "stop-process",
        "icm" => "invoke-command",
        _ => return None,
    })
}

/// El nombre de un programa sin ruta ni extensión de Windows, en minúsculas.
fn nombre_de(p: &str) -> String {
    let base = p.rsplit(['/', '\\']).next().unwrap_or(p).to_lowercase();
    for ext in [".exe", ".cmd", ".bat", ".com", ".ps1"] {
        if let Some(sin) = base.strip_suffix(ext)
            && !sin.is_empty()
        {
            return sin.to_string();
        }
    }
    base
}

fn es_asignacion(p: &str) -> bool {
    let Some((nombre, _)) = p.split_once('=') else {
        return false;
    };
    let mut cs = nombre.chars();
    cs.next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        && cs.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// Hasta qué profundidad se mira dentro de `bash -c "bash -c …"`.
const PROFUNDIDAD: usize = 8;

/// Los programas que lanzaría el comando, también los de dentro de subcomandos.
pub fn tramos(comando: &str, consola: Consola) -> Vec<Tramo> {
    let mut out = Vec::new();
    tramos_en(comando, consola, 0, &mut out);
    out
}

fn tramos_en(comando: &str, consola: Consola, nivel: usize, out: &mut Vec<Tramo>) {
    if nivel > PROFUNDIDAD {
        return;
    }
    let Lectura { fichas, dentro } = leer(comando, consola);
    for sub in dentro {
        tramos_en(&sub, consola, nivel + 1, out);
    }
    let mut palabras: Vec<String> = Vec::new();
    let mut tras_tubo = false;
    let mut siguiente_tras_tubo = false;
    let mut texto: Option<String> = None;
    for f in fichas.into_iter().chain(std::iter::once(Ficha::Corte)) {
        match f {
            Ficha::Palabra(p) => palabras.push(p),
            Ficha::Texto(x) => texto = Some(x),
            Ficha::Corte | Ficha::Tubo => {
                if !palabras.is_empty() {
                    armar(
                        std::mem::take(&mut palabras),
                        tras_tubo,
                        consola,
                        nivel,
                        out,
                    );
                    // `bash <<< "…"`: la consola ejecuta ese texto. A cualquier otro programa solo le llega como datos.
                    if let Some(x) = texto.take()
                        && out
                            .last()
                            .is_some_and(|t| CONSOLAS.contains(&t.programa.as_str()))
                    {
                        tramos_en(&x, Consola::Bash, nivel + 1, out);
                    }
                }
                texto = None;
                siguiente_tras_tubo = f == Ficha::Tubo;
                tras_tubo = siguiente_tras_tubo;
            }
        }
    }
    let _ = siguiente_tras_tubo;
}

/// Un tramo a partir de sus palabras: quita claves, asignaciones y envoltorios, y mira dentro de los programas que
/// ejecutan texto (`bash -c`, `powershell -Command`, `eval`, `find -exec`…).
fn armar(
    palabras: Vec<String>,
    tras_tubo: bool,
    consola: Consola,
    nivel: usize,
    out: &mut Vec<Tramo>,
) {
    let mut i = 0usize;
    let mut envoltorios = Vec::new();
    loop {
        while i < palabras.len()
            && consola == Consola::Bash
            && (CLAVES.contains(&palabras[i].as_str()) || es_asignacion(&palabras[i]))
        {
            i += 1;
        }
        if i < palabras.len() && palabras[i] == "&" && consola == Consola::Powershell {
            // Operador de llamada de PowerShell: & "C:\ruta\programa.exe"
            i += 1;
            continue;
        }
        let Some(p) = palabras.get(i) else { return };
        let nombre = nombre_de(p);
        let nombre_ps = if consola == Consola::Powershell {
            alias_powershell(&nombre).map(str::to_string)
        } else {
            None
        };
        let envoltorio =
            ENVOLTORIOS.contains(&nombre.as_str()) || nombre_ps.as_deref() == Some("start-process");
        if !envoltorio {
            break;
        }
        let nombre_env = nombre_ps.unwrap_or(nombre);
        i += 1;
        // Start-Process -FilePath programa: el programa puede ir con nombre.
        while i < palabras.len() {
            let a = &palabras[i];
            if nombre_env == "start-process" && a.eq_ignore_ascii_case("-filepath") {
                i += 1;
                break;
            }
            if nombre_env == "env"
                && let Some(junto) = a
                    .strip_prefix("--split-string")
                    .or_else(|| a.strip_prefix("-S"))
            {
                // `env -S "programa argumentos"`: lo de dentro es el comando, y lo de detrás, más argumentos.
                let junto = junto.strip_prefix('=').unwrap_or(junto);
                let mut resto: Vec<&str> = Vec::new();
                if !junto.is_empty() {
                    resto.push(junto);
                }
                resto.extend(palabras[i + 1..].iter().map(String::as_str));
                tramos_en(&resto.join(" "), Consola::Bash, nivel + 1, out);
                return;
            }
            if a.starts_with('-') && a.len() > 1 {
                if opcion_con_valor(&nombre_env, a) {
                    i += 1;
                }
                i += 1;
            } else if es_asignacion(a)
                || (nombre_env == "timeout" && a.chars().next().is_some_and(|c| c.is_ascii_digit()))
            {
                i += 1;
            } else {
                break;
            }
        }
        envoltorios.push(nombre_env);
    }
    let programa = nombre_de(&palabras[i]);
    let alias_de = if consola == Consola::Powershell {
        alias_powershell(&programa).map(str::to_string)
    } else {
        None
    };
    let args: Vec<String> = palabras[i + 1..].to_vec();

    // Programas que ejecutan texto: se mira dentro.
    match programa.as_str() {
        p if CONSOLAS.contains(&p) => {
            // `-c`, sola o agrupada en cualquier orden (`-ec`, `-ce`): el comando es lo primero de detrás sin guion.
            if let Some(pos) = args
                .iter()
                .position(|a| a.starts_with('-') && !a.starts_with("--") && a.contains('c'))
                && let Some(cmd) = args[pos + 1..]
                    .iter()
                    .find(|a| !a.starts_with('-') && !a.starts_with('+'))
            {
                tramos_en(cmd, Consola::Bash, nivel + 1, out);
            }
        }
        "powershell" | "pwsh" => {
            // PowerShell junta todo lo que va detrás de -Command.
            if let Some(pos) = args.iter().position(|a| {
                let a = a.to_lowercase();
                a.len() >= 2 && a.starts_with('-') && "-command".starts_with(&a)
            }) {
                tramos_en(
                    &args[pos + 1..].join(" "),
                    Consola::Powershell,
                    nivel + 1,
                    out,
                );
            }
            if let Some(b64) = valor_de(&args, |a| {
                let a = a.to_lowercase();
                a.len() >= 2
                    && (a.starts_with("-e") && "-encodedcommand".starts_with(&a) || a == "-ec")
            }) && let Some(cmd) = utf16le_base64(&b64)
            {
                tramos_en(&cmd, Consola::Powershell, nivel + 1, out);
            }
        }
        "cmd" => {
            if let Some(pos) = args
                .iter()
                .position(|a| a.eq_ignore_ascii_case("/c") || a.eq_ignore_ascii_case("/k"))
            {
                tramos_en(
                    &args[pos + 1..].join(" "),
                    Consola::Powershell,
                    nivel + 1,
                    out,
                );
            }
        }
        "eval" => tramos_en(&args.join(" "), consola, nivel + 1, out),
        "find" | "fd" => {
            let mut k = 0;
            while k < args.len() {
                if matches!(
                    args[k].as_str(),
                    "-exec"
                        | "-execdir"
                        | "-ok"
                        | "-okdir"
                        | "-x"
                        | "-X"
                        | "--exec"
                        | "--exec-batch"
                ) {
                    let fin = args[k + 1..]
                        .iter()
                        .position(|a| a == ";" || a == "+")
                        .map_or(args.len(), |p| k + 1 + p);
                    if fin > k + 1 {
                        armar(args[k + 1..fin].to_vec(), false, consola, nivel + 1, out);
                    }
                    k = fin;
                }
                k += 1;
            }
        }
        _ => {}
    }
    if consola == Consola::Powershell
        && alias_de.as_deref().or(Some(programa.as_str())) == Some("invoke-expression")
    {
        let texto = valor_de(&args, |a| a.eq_ignore_ascii_case("-command"))
            .unwrap_or_else(|| args.join(" "));
        tramos_en(&texto, Consola::Powershell, nivel + 1, out);
    }

    out.push(Tramo {
        programa,
        alias_de,
        envoltorios,
        args,
        tras_tubo,
        consola,
    });
}

/// El argumento que va detrás de la primera opción que cumpla `es`.
fn valor_de(args: &[String], es: impl Fn(&str) -> bool) -> Option<String> {
    let pos = args.iter().position(|a| es(a))?;
    args.get(pos + 1).cloned()
}

/// `powershell -EncodedCommand`: base64 de texto UTF-16LE.
fn utf16le_base64(s: &str) -> Option<String> {
    let mut bits = 0u32;
    let mut n = 0u32;
    let mut bytes = Vec::new();
    for c in s.bytes() {
        let v = match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' | b'-' => 62,
            b'/' | b'_' => 63,
            b'=' => break,
            _ => return None,
        };
        bits = (bits << 6) | u32::from(v);
        n += 6;
        if n >= 8 {
            n -= 8;
            bytes.push((bits >> n) as u8);
            bits &= (1 << n) - 1;
        }
    }
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|b| u16::from_le_bytes([b[0], b[1]]))
        .collect();
    Some(String::from_utf16_lossy(&units))
}

// ───────────────────────────── Reglas de fábrica ─────────────────────────────

fn regla(programa: &str, contiene: &[&str], accion: Accion, nota: &str) -> Regla {
    Regla {
        programa: programa.to_string(),
        contiene: contiene.iter().map(|s| s.to_string()).collect(),
        tras_tubo: false,
        accion,
        nota: Some(nota.to_string()),
        activa: true,
    }
}

/// Las reglas con las que empieza kywai. La persona las ve en Ajustes y puede cambiarlas o apagarlas.
pub fn predeterminadas() -> Vec<Regla> {
    use Accion::*;
    let mut v = vec![
        regla("rm", &["-r", "/"], Bloquear, "Borrar todo el disco"),
        regla("rm", &["-r", "/\\*"], Bloquear, "Borrar todo el disco"),
        regla(
            "rm",
            &["-r", "$HOME"],
            Bloquear,
            "Borrar tu carpeta personal entera",
        ),
        regla(
            "rm",
            &["-r", "$HOME/"],
            Bloquear,
            "Borrar tu carpeta personal entera",
        ),
        regla(
            "rm",
            &["-r", "~"],
            Bloquear,
            "Borrar tu carpeta personal entera",
        ),
        regla(
            "rm",
            &["-r", "~/"],
            Bloquear,
            "Borrar tu carpeta personal entera",
        ),
        regla(
            "rm",
            &["--no-preserve-root"],
            Bloquear,
            "Borrar todo el disco",
        ),
        regla("mkfs*", &[], Bloquear, "Formatear un disco"),
        regla("format", &[], Bloquear, "Formatear un disco"),
        regla("format-volume", &[], Bloquear, "Formatear un disco"),
        regla(
            "diskpart",
            &[],
            Bloquear,
            "Cambiar las particiones del disco",
        ),
        regla(
            "dd",
            &["of=/dev/*"],
            Bloquear,
            "Escribir directamente en un disco",
        ),
        regla(
            "remove-item",
            &["-recurse", "c:\\"],
            Bloquear,
            "Borrar todo el disco",
        ),
        regla(
            "shutdown",
            &[],
            Preguntar,
            "Apagar o reiniciar el ordenador",
        ),
        regla("reboot", &[], Preguntar, "Reiniciar el ordenador"),
        regla("restart-computer", &[], Preguntar, "Reiniciar el ordenador"),
        regla("stop-computer", &[], Preguntar, "Apagar el ordenador"),
        regla("rm", &["-r"], Preguntar, "Borrar carpetas enteras"),
        regla(
            "remove-item",
            &["-recurse"],
            Preguntar,
            "Borrar carpetas enteras",
        ),
        regla("rmdir", &["/s"], Preguntar, "Borrar carpetas enteras"),
        regla(
            "git",
            &["push", "--force*"],
            Preguntar,
            "Forzar un push (puede borrar trabajo de otros)",
        ),
        regla(
            "git",
            &["push", "-f"],
            Preguntar,
            "Forzar un push (puede borrar trabajo de otros)",
        ),
        regla(
            "git",
            &["push", "+*"],
            Preguntar,
            "Forzar un push (puede borrar trabajo de otros)",
        ),
        regla(
            "git",
            &["reset", "--hard"],
            Preguntar,
            "Descartar cambios sin guardar",
        ),
        regla(
            "git",
            &["clean", "-f"],
            Preguntar,
            "Borrar archivos que git no guarda",
        ),
        regla(
            "git",
            &["branch", "-D"],
            Preguntar,
            "Borrar una rama sin fusionar",
        ),
        regla("npm", &["publish"], Preguntar, "Publicar un paquete"),
        regla("cargo", &["publish"], Preguntar, "Publicar un paquete"),
        regla("sudo", &[], Preguntar, "Ejecutar como administrador"),
        regla(
            "chmod",
            &["-R", "777"],
            Preguntar,
            "Abrir permisos a todo el mundo",
        ),
        regla("git", &["push"], Avisar, "Subir cambios"),
        regla("npm", &["install"], Avisar, "Instalar paquetes"),
        regla("pip", &["install"], Avisar, "Instalar paquetes"),
        regla("winget", &["install"], Avisar, "Instalar programas"),
        regla("brew", &["install"], Avisar, "Instalar programas"),
    ];
    for shell in ["sh", "bash", "zsh", "dash", "iex", "invoke-expression"] {
        let mut r = regla(
            shell,
            &[],
            Preguntar,
            "Ejecutar lo que llega de internet sin verlo",
        );
        r.tras_tubo = true;
        v.push(r);
    }
    v
}

// ───────────────────────────── Gancho de Claude Code ─────────────────────────────

/// El motivo que lee el agente (y la persona en el chat).
pub fn motivo(decision: &Decision, reglas: &[Regla]) -> String {
    let nota = decision
        .regla
        .and_then(|i| reglas.get(i))
        .and_then(|r| r.nota.clone());
    let que = nota.unwrap_or_else(|| {
        decision
            .tramo
            .as_ref()
            .map_or_else(String::new, |t| t.programa.clone())
    });
    match decision.accion {
        Accion::Bloquear => format!(
            "kywai bloqueó este comando por una regla de Ajustes ({que}). No lo intentes de otra forma: explica a la persona qué querías hacer."
        ),
        Accion::Preguntar => format!("Regla de kywai: preguntar antes ({que})."),
        Accion::Avisar => format!("Regla de kywai: avisar ({que})."),
        Accion::Permitir => String::new(),
    }
}

/// Lo que contesta el gancho PreToolUse de Claude Code a la entrada que recibe por stdin. `None` = no decir nada
/// (sigue el flujo normal de permisos). La segunda parte es la línea para el archivo de avisos, si hay que avisar.
pub fn gancho(
    entrada: &serde_json::Value,
    reglas: &[Regla],
    ahora_ms: u64,
) -> (Option<serde_json::Value>, Option<serde_json::Value>) {
    let consola = match entrada.get("tool_name").and_then(|v| v.as_str()) {
        Some("Bash") => Consola::Bash,
        Some("PowerShell") => Consola::Powershell,
        _ => return (None, None),
    };
    let Some(comando) = entrada
        .pointer("/tool_input/command")
        .and_then(|v| v.as_str())
    else {
        return (None, None);
    };
    let d = decidir(comando, consola, reglas);
    if d.accion == Accion::Permitir {
        return (None, None);
    }
    let m = motivo(&d, reglas);
    let aviso = serde_json::json!({
        "cuando": ahora_ms,
        "accion": d.accion,
        "regla": d.regla,
        "nota": d.regla.and_then(|i| reglas.get(i)).and_then(|r| r.nota.clone()),
        "programa": d.tramo.as_ref().map(|t| t.programa.clone()),
        "comando": comando.chars().take(1200).collect::<String>(),
        "sesion": entrada.get("session_id"),
    });
    let salida = match d.accion {
        Accion::Bloquear => Some(
            serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": m } }),
        ),
        Accion::Preguntar => Some(
            serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "ask", "permissionDecisionReason": m } }),
        ),
        _ => None,
    };
    (salida, Some(aviso))
}

#[cfg(test)]
mod pruebas;
