//! Quién puede pedir una función nativa a la ventana. La interfaz las pide navegando a direcciones que no existen
//! (`*.invalid`); la ventana corta esa navegación y hace la función. Solo valen si la página que está abierta en la
//! ventana es propia: la interfaz de este equipo, Mi cuenta de kywai o el espacio de kywai Cloud guardado en esta app.
//! Una web ajena abierta en la ventana no puede descargar ni instalar versiones, cambiar el atajo de «Pulsar para
//! hablar», encender «Manos libres» ni enlazar este PC con otro espacio.
//!
//! Va aparte y sin Tauri para poder probarlo solo (`cargo test` de este módulo no necesita WebKit ni WebView2).

use super::Url;

/// Los espacios de kywai Cloud viven en `<id>.nube.kywai.app` (src/main/clientConfig.ts: CLOUD_SPACE_DOMAIN).
pub const DOMINIO_NUBE: &str = "nube.kywai.app";
/// Mi cuenta de kywai Cloud (src/main/clientConfig.ts: CLOUD_PORTAL): la nube manda aquí para iniciar sesión.
pub const HOST_PORTAL: &str = "cuenta.kywai.app";
/// El botón «Este equipo» del espacio en la nube va a esta dirección, que no existe: la ventana la para y vuelve a este
/// equipo (así la página de la nube no tiene que saber el puerto ni el código de este equipo).
pub const HOST_VOLVER: &str = "este-equipo.invalid";
/// «Manos libres» avisa navegando aquí (`/manos?on=1`, y con tu espacio de la nube también `origin` y `pass`): la
/// ventana corta la navegación y se lo pasa al núcleo de este equipo (logo «te escucho» y enlazar este PC).
pub const HOST_EQUIPO: &str = "kywai-equipo.invalid";
/// «Descargar actualización» en la interfaz.
pub const HOST_DESCARGAR: &str = "descargar-actualizacion.invalid";
/// «Instalar y reiniciar» en la interfaz.
pub const HOST_INSTALAR: &str = "instalar-actualizacion.invalid";
/// Tu espacio de kywai Cloud abierto en la ventana: `/estado` pregunta cómo va la app (contesta lib.rs con
/// `window.__kywaiEstadoApp(...)`) y `/todo` la descarga y la instala sola, sin más botones. Así «Actualizar ahora»
/// del espacio pone al día el espacio y esta app con un solo botón (17 dic 2026).
pub const HOST_APP: &str = "actualizar-app.invalid";
/// La interfaz pide mirar la tecla de «Pulsar para hablar» navegando aquí (la navegación se corta).
pub const HOST_HABLAR: &str = "atajo-hablar.invalid";

/// ¿Es la dirección de un espacio de kywai Cloud? HTTPS, sin puerto, usuario ni ruta, y en `<id>.nube.kywai.app`.
pub fn es_espacio(url: &Url) -> bool {
    let Some(host) = url.host_str() else {
        return false;
    };
    let Some(id) = host.strip_suffix(DOMINIO_NUBE).and_then(|h| h.strip_suffix('.')) else {
        return false;
    };
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && !id.is_empty()
        && id.len() <= 63
        && !id.starts_with('-')
        && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Mi cuenta cuando tu espacio te manda allí porque caducó su entrada.
pub fn vuelve_al_espacio(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str() == Some(HOST_PORTAL) && url.port().is_none() && url.path() == "/" && url.query() == Some("volver=espacio")
}

/// Direcciones que no existen y que la ventana corta para hacer una función nativa.
pub fn es_orden_nativa(url: &Url) -> bool {
    matches!(
        url.host_str(),
        Some(HOST_DESCARGAR | HOST_INSTALAR | HOST_APP | HOST_HABLAR | HOST_EQUIPO | HOST_VOLVER)
    )
}

/// ¿Es propia la página abierta en la ventana? La interfaz de Tauri, la de este equipo (solo en el puerto de su núcleo),
/// Mi cuenta o el espacio de kywai Cloud guardado en esta app.
pub fn origen_propio(desde: &Url, puerto: Option<u16>, guardado: Option<&Url>) -> bool {
    if !desde.username().is_empty() || desde.password().is_some() {
        return false;
    }
    match desde.scheme() {
        "tauri" => desde.host_str() == Some("localhost"),
        "http" if desde.host_str() == Some("tauri.localhost") => desde.port().is_none(),
        "http" => {
            matches!(desde.host_str(), Some("127.0.0.1" | "localhost" | "[::1]"))
                && puerto.is_some_and(|p| desde.port() == Some(p))
        }
        "https" => {
            desde.port().is_none()
                && (desde.host_str() == Some(HOST_PORTAL)
                    || guardado.is_some_and(|g| es_espacio(g) && g.host_str() == desde.host_str()))
        }
        _ => false,
    }
}

/// ¿Se deja seguir esta navegación? Las normales, siempre. Las que hacen una función nativa (y la vuelta a tu espacio
/// cuando caduca su entrada), solo desde una página propia. «Este equipo» vale además desde cualquier espacio de kywai
/// Cloud (solo te devuelve a este equipo), y «Manos libres» solo enlaza este PC con el espacio de la página que lo pide.
pub fn orden_permitida(desde: Option<&Url>, destino: &Url, puerto: Option<u16>, guardado: Option<&Url>) -> bool {
    if !es_orden_nativa(destino) && !vuelve_al_espacio(destino) {
        return true;
    }
    let Some(desde) = desde else {
        return false;
    };
    if destino.host_str() == Some(HOST_VOLVER) && es_espacio(desde) {
        return true;
    }
    if !origen_propio(desde, puerto, guardado) {
        return false;
    }
    if destino.host_str() == Some(HOST_EQUIPO) {
        let origen_desde = desde.origin().ascii_serialization();
        return destino.query_pairs().all(|(k, v)| k != "origin" || v.is_empty() || v == origen_desde.as_str());
    }
    true
}

#[cfg(test)]
mod pruebas {
    use super::*;

    const PUERTO: u16 = 48830;

    fn u(t: &str) -> Url {
        Url::parse(t).unwrap()
    }

    /// Una dirección de cada función nativa, como las pide la interfaz (src/renderer/src/lib/api.ts y appVentana.ts).
    fn ordenes() -> Vec<Url> {
        [
            "https://descargar-actualizacion.invalid/",
            "https://instalar-actualizacion.invalid/",
            "https://actualizar-app.invalid/todo",
            "https://actualizar-app.invalid/estado",
            "https://atajo-hablar.invalid/Control+K",
            "https://kywai-equipo.invalid/manos?on=1",
            "https://kywai-equipo.invalid/manos?on=0",
            "https://kywai-equipo.invalid/modelos",
            "https://kywai-equipo.invalid/microfono",
            "https://kywai-equipo.invalid/modelos?on=1",
            "https://cuenta.kywai.app/?volver=espacio",
        ]
        .into_iter()
        .map(u)
        .collect()
    }

    #[test]
    fn una_web_ajena_no_puede_pedir_ninguna_orden_nativa() {
        let guardado = u("https://abc.nube.kywai.app/");
        let ajenas = [
            "https://ejemplo.com/",
            "http://ejemplo.com/",
            "https://otro.nube.kywai.app/chat",
            "https://abc.nube.kywai.app.ejemplo.com/",
            "https://cuenta.kywai.app.ejemplo.com/",
            "http://cuenta.kywai.app/",
            "https://cuenta.kywai.app:8443/",
            "https://abc.nube.kywai.app:8443/",
            "https://usuario:clave@abc.nube.kywai.app/",
            "http://127.0.0.1:3000/",
            "http://localhost:3000/",
            "http://192.168.1.20:48830/",
            "http://tauri.localhost:8080/",
            "tauri://ejemplo.com/",
            "file:///tmp/pagina.html",
            "data:text/html,<p>hola</p>",
            "about:blank",
        ];
        for desde in ajenas {
            for destino in ordenes() {
                assert!(
                    !orden_permitida(Some(&u(desde)), &destino, Some(PUERTO), Some(&guardado)),
                    "{desde} no debería poder pedir {destino}"
                );
            }
            // «Este equipo» solo desde un espacio de kywai Cloud: de una web ajena, tampoco.
            if !es_espacio(&u(desde)) {
                assert!(!orden_permitida(Some(&u(desde)), &u("https://este-equipo.invalid/"), Some(PUERTO), Some(&guardado)), "{desde}");
            }
        }
        // Sin saber qué página está abierta, nada.
        for destino in ordenes() {
            assert!(!orden_permitida(None, &destino, Some(PUERTO), Some(&guardado)), "{destino}");
        }
    }

    #[test]
    fn la_interfaz_propia_si_puede_pedir_las_ordenes_nativas() {
        let guardado = u("https://abc.nube.kywai.app/");
        let propias = [
            "tauri://localhost/index.html",
            "http://tauri.localhost/index.html",
            "http://127.0.0.1:48830/?t=x",
            "http://localhost:48830/chat",
            "https://abc.nube.kywai.app/chat",
            "https://cuenta.kywai.app/entrar?x=1",
        ];
        for desde in propias {
            for destino in ordenes() {
                assert!(orden_permitida(Some(&u(desde)), &destino, Some(PUERTO), Some(&guardado)), "{desde} → {destino}");
            }
            assert!(orden_permitida(Some(&u(desde)), &u("https://este-equipo.invalid/"), Some(PUERTO), Some(&guardado)), "{desde}");
        }
    }

    #[test]
    fn sin_nucleo_o_sin_espacio_guardado_no_se_da_por_propio() {
        let orden = u("https://atajo-hablar.invalid/Control+K");
        // Antes de que el núcleo diga su puerto, 127.0.0.1 no es propio.
        assert!(!orden_permitida(Some(&u("http://127.0.0.1:48830/")), &orden, None, None));
        // Sin espacio guardado (o con uno que no es de kywai Cloud), ningún espacio es propio.
        assert!(!orden_permitida(Some(&u("https://abc.nube.kywai.app/")), &orden, Some(PUERTO), None));
        let raro = u("https://ejemplo.com/");
        assert!(!orden_permitida(Some(&u("https://ejemplo.com/")), &orden, Some(PUERTO), Some(&raro)));
    }

    #[test]
    fn manos_libres_solo_enlaza_con_el_espacio_de_la_pagina() {
        let guardado = u("https://abc.nube.kywai.app/");
        let desde = u("https://abc.nube.kywai.app/chat");
        let mismo = u("https://kywai-equipo.invalid/manos?on=1&origin=https%3A%2F%2Fabc.nube.kywai.app&pass=p");
        assert!(orden_permitida(Some(&desde), &mismo, Some(PUERTO), Some(&guardado)));
        for otro in ["https://malo.nube.kywai.app", "https://ejemplo.com", "http://abc.nube.kywai.app"] {
            let mut destino = u("https://kywai-equipo.invalid/manos?on=1&pass=p");
            destino.query_pairs_mut().append_pair("origin", otro);
            assert!(!orden_permitida(Some(&desde), &destino, Some(PUERTO), Some(&guardado)), "{otro}");
        }
        // Dos `origin`: basta con que uno no sea el de la página para no enlazar.
        let doble = u("https://kywai-equipo.invalid/manos?on=1&origin=https%3A%2F%2Fabc.nube.kywai.app&origin=https%3A%2F%2Fmalo.nube.kywai.app&pass=p");
        assert!(!orden_permitida(Some(&desde), &doble, Some(PUERTO), Some(&guardado)));
    }

    #[test]
    fn este_equipo_vale_desde_cualquier_espacio_pero_no_desde_fuera() {
        let volver = u("https://este-equipo.invalid/");
        assert!(orden_permitida(Some(&u("https://otro.nube.kywai.app/")), &volver, Some(PUERTO), None));
        assert!(!orden_permitida(Some(&u("https://ejemplo.com/")), &volver, Some(PUERTO), None));
        assert!(!orden_permitida(Some(&u("http://127.0.0.1:3000/")), &volver, Some(PUERTO), None));
    }

    #[test]
    fn las_navegaciones_normales_siguen() {
        let ajena = u("https://ejemplo.com/");
        for destino in ["https://ejemplo.com/otra", "https://abc.nube.kywai.app/", "https://cuenta.kywai.app/", "http://127.0.0.1:48830/"] {
            assert!(orden_permitida(Some(&ajena), &u(destino), Some(PUERTO), None), "{destino}");
            assert!(orden_permitida(None, &u(destino), Some(PUERTO), None), "{destino}");
        }
        assert!(!es_orden_nativa(&u("https://ejemplo.com/manos?on=1")));
        assert!(!es_orden_nativa(&u("https://kywai-equipo.invalid.ejemplo.com/manos")));
    }

    #[test]
    fn reconoce_los_espacios_de_kywai_cloud() {
        assert!(es_espacio(&u("https://abc-1.nube.kywai.app/")));
        for mal in [
            "http://abc.nube.kywai.app/",
            "https://nube.kywai.app/",
            "https://-abc.nube.kywai.app/",
            "https://a.b.nube.kywai.app/",
            "https://abc.nube.kywai.app:444/",
            "https://abcnube.kywai.app/",
        ] {
            assert!(!es_espacio(&u(mal)), "{mal}");
        }
    }
}
