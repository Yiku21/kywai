//! Las reglas de kywai Colab para el PC que no dependen de la ventana: qué página abre y a cuáles deja ir.
use std::path::{Path, PathBuf};
use tauri::Url;

pub const PAGINA: &str = "https://cuenta.kywai.app/cuenta/pizarras";

/// La página que abre la ventana. Solo para pruebas: `KYWAI_COLAB_URL` con https o con este mismo equipo.
pub fn pagina_inicial(pedida: Option<&str>) -> Url {
    pedida
        .and_then(|u| Url::parse(u.trim()).ok())
        .filter(|u| match u.scheme() {
            "https" => true,
            "http" => matches!(u.host_str(), Some("localhost" | "127.0.0.1")),
            _ => false,
        })
        .unwrap_or_else(|| Url::parse(PAGINA).expect("PAGINA es una dirección"))
}

/// Dónde se puede navegar dentro: el portal (inicio de sesión incluido) y los proveedores de «Entrar con…».
pub fn es_dentro(url: &Url, inicial: &Url) -> bool {
    if url.origin() == inicial.origin() {
        return true;
    }
    let Some(sitio) = url.host_str() else { return false };
    url.scheme() == "https"
        && (matches!(
            sitio,
            "cuenta.kywai.app" | "colab.kywai.app" | "accounts.google.com" | "github.com" | "supabase.co"
        ) || sitio.ends_with(".supabase.co"))
}

/// La página propia de «No se pudo abrir», que va dentro del programa (en Windows, `http://tauri.localhost`).
pub fn es_propia(url: &Url) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        // Los marcos en blanco que crea la propia página (al exportar una pizarra) y sus descargas.
        "about" | "blob" => true,
        _ => false,
    }
}

/// Lo que se puede mandar al navegador o al correo del sistema.
pub fn es_externa(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto")
}

/// Dónde se guarda una descarga: en Descargas y sin pisar otra con el mismo nombre («pizarra (2).pdf»).
pub fn sitio_libre(pedido: &Path, carpeta: Option<&Path>, existe: impl Fn(&Path) -> bool) -> Option<PathBuf> {
    let nombre = pedido.file_name()?;
    let carpeta = carpeta.or_else(|| pedido.parent())?;
    let primero = carpeta.join(nombre);
    if !existe(&primero) {
        return Some(primero);
    }
    let base = Path::new(nombre).file_stem()?.to_string_lossy();
    let fin = Path::new(nombre).extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    (2..1000).map(|n| carpeta.join(format!("{base} ({n}){fin}"))).find(|p| !existe(p))
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn dentro(u: &str) -> bool {
        es_dentro(&Url::parse(u).unwrap(), &pagina_inicial(None))
    }

    #[test]
    fn abre_las_pizarras_salvo_que_una_prueba_diga_otra_cosa() {
        let abre = |u| pagina_inicial(Some(u)).to_string();
        assert_eq!(pagina_inicial(None).as_str(), PAGINA);
        assert_eq!(abre("http://localhost:5050/cuenta/pizarras"), "http://localhost:5050/cuenta/pizarras");
        assert_eq!(abre("https://otra.example/x"), "https://otra.example/x");
        // http contra otra máquina no vale.
        assert_eq!(abre("http://servidor.example/"), PAGINA);
        assert_eq!(abre("http://localhost.evil.example/"), PAGINA);
        assert_eq!(abre("file:///etc/passwd"), PAGINA);
        assert_eq!(abre(""), PAGINA);
    }

    #[test]
    fn navega_por_el_portal_y_los_proveedores_de_entrar_con() {
        assert!(dentro("https://cuenta.kywai.app/cuenta"));
        assert!(dentro("https://colab.kywai.app/salud"));
        assert!(dentro("https://abc.supabase.co/auth/v1/authorize"));
        assert!(dentro("https://accounts.google.com/o/oauth2/v2/auth"));
        assert!(dentro("https://github.com/login/oauth/authorize"));
        assert!(!dentro("https://kywai.app/"));
        assert!(!dentro("https://evil.example/cuenta.kywai.app"));
        assert!(!dentro("https://cuenta.kywai.app.evil.example/"));
        assert!(!dentro("https://evilsupabase.co/"));
        assert!(!dentro("http://cuenta.kywai.app/"));
        assert!(!dentro("javascript:alert(1)"));
    }

    #[test]
    fn fuera_solo_van_webs_y_correos() {
        let externa = |u| es_externa(&Url::parse(u).unwrap());
        assert!(externa("https://kywai.app/") && externa("mailto:a@example.com"));
        assert!(!externa("file:///etc/passwd") && !externa("javascript:alert(1)"));
        assert!(!es_propia(&Url::parse("https://localhost/").unwrap()));
    }

    #[test]
    fn una_descarga_no_pisa_a_otra() {
        let en = |existen: &'static [&'static str]| {
            sitio_libre(Path::new("/tmp/pizarra.pdf"), Some(Path::new("/d")), |p| existen.iter().any(|e| Path::new(e) == p))
        };
        assert_eq!(en(&[]), Some("/d/pizarra.pdf".into()));
        assert_eq!(en(&["/d/pizarra.pdf", "/d/pizarra (2).pdf"]), Some("/d/pizarra (3).pdf".into()));
        assert_eq!(sitio_libre(Path::new("/"), Some(Path::new("/d")), |_| false), None);
    }
}
