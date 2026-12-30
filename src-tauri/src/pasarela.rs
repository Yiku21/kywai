//! La puerta en Rust delante del núcleo (fase 3, decisión D1 de `rust-anything analyze --whole-app`).
//!
//! La ventana habla con esta puerta, no con el núcleo. Cada petición se mira aquí:
//! - `/api/call/<método>` de un método ya portado a Rust (ver [`portado`]) se atiende aquí mismo;
//! - `/api/fs/read` de un archivo grande lo autoriza el núcleo y lo lee la puerta (ver [`servir_archivo`]);
//! - todo lo demás (la interfaz, el resto de /api, los eventos SSE de /api/events y los WebSocket) pasa tal cual al
//!   núcleo, que sigue escuchando solo en 127.0.0.1 en otro puerto.
//!
//! Cada vez que algo pasa al núcleo se cuenta como «fallback» (como hace la puerta de rust-anything); con
//! `RUST_ANYTHING_FALLBACK_LOG` se apunta una línea por petición, para que `rust-anything app replay` dé la tasa.
//! Cuando la tasa llegue a 0, el núcleo de Node sobra.

use std::io::Write;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, HeaderValue, Method, Response, StatusCode, Uri};
use axum::serve::ListenerExt;
use axum::Router;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::client::legacy::Client;
use hyper_util::rt::{TokioExecutor, TokioIo};
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::io::ReaderStream;

/// Lo que comparte cada petición.
struct Puerta {
    nucleo: SocketAddr,
    cliente: Client<HttpConnector, Body>,
    /// Código de acceso del núcleo: los métodos portados lo comprueban igual que webServer.ts.
    codigo: String,
    /// Archivo donde el núcleo deja su código de acceso: si se genera uno nuevo (Acceso desde otros dispositivos →
    /// «Generar otro código»), la puerta usa el nuevo sin reiniciar.
    acceso: Option<PathBuf>,
}

impl Puerta {
    /// El código de acceso vigente.
    fn codigo(&self) -> String {
        self.acceso
            .as_ref()
            .and_then(|a| std::fs::read_to_string(a).ok())
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .unwrap_or_else(|| self.codigo.clone())
    }
}

/// Arranca la puerta en `escucha` (127.0.0.1:puerto) delante del núcleo en `nucleo`. Vuelve cuando ya escucha.
pub async fn arrancar(escucha: SocketAddr, nucleo: SocketAddr, codigo: String) -> std::io::Result<()> {
    arrancar_con_acceso(escucha, nucleo, codigo, None).await
}

/// Como `arrancar`, leyendo el código de acceso vigente de `acceso` (el de `codigo` si el archivo no está).
pub async fn arrancar_con_acceso(escucha: SocketAddr, nucleo: SocketAddr, codigo: String, acceso: Option<PathBuf>) -> std::io::Result<()> {
    let mut conector = HttpConnector::new();
    conector.set_nodelay(true);
    let cliente = Client::builder(TokioExecutor::new()).build(conector);
    let puerta = Arc::new(Puerta { nucleo, cliente, codigo, acceso });
    let app = Router::new().fallback(manejar).with_state(puerta);
    // Sin esto cada respuesta corta espera unos 40 ms: el sistema junta trozos pequeños antes de mandarlos.
    let oyente = tokio::net::TcpListener::bind(escucha).await?.tap_io(|s| {
        let _ = s.set_nodelay(true);
    });
    tokio::spawn(async move {
        if let Err(e) = axum::serve(oyente, app).await {
            eprintln!("[pasarela] se paró: {e}");
        }
    });
    Ok(())
}

async fn manejar(State(p): State<Arc<Puerta>>, req: Request) -> Response<Body> {
    if let Some(metodo) = req.uri().path().strip_prefix("/api/call/") {
        if let Some(h) = portado(metodo) {
            if !autorizado(&req, &p.codigo()) {
                return json(StatusCode::UNAUTHORIZED, r#"{"error":"Sin acceso"}"#.into());
            }
            return h(req).await;
        }
    }
    let mut req = req;
    let lee_archivo = req.method() == Method::GET && req.uri().path() == LEER_ARCHIVO;
    // Lo que diga la ventana no cuenta: solo la puerta puede ofrecerse a servir el archivo.
    req.headers_mut().remove(SIRVE);
    if lee_archivo {
        req.headers_mut().insert(SIRVE, HeaderValue::from_static("1"));
    }
    apuntar_fallback(&req);
    let resp = reenviar(&p, req).await;
    if lee_archivo {
        return servir_archivo(resp).await;
    }
    resp
}

/// Leer un archivo del disco (imágenes y vídeos del chat, «Archivos»). El núcleo decide si se puede (permisos, archivos
/// privados de kywai, clientes restringidos), lo apunta en el registro y manda las cabeceras; si es grande, en vez del
/// contenido dice qué archivo y qué trozo, y lo lee la puerta. Así las reglas están en un solo sitio (webServer.ts).
const LEER_ARCHIVO: &str = "/api/fs/read";
const SIRVE: &str = "x-kywai-puerta-sirve";
const ARCHIVO: &str = "x-kywai-archivo";
const DESDE: &str = "x-kywai-desde";
const LARGO: &str = "x-kywai-largo";

async fn servir_archivo(resp: Response<Body>) -> Response<Body> {
    let (mut partes, cuerpo) = resp.into_parts();
    let Some(ruta) = partes.headers.remove(ARCHIVO) else {
        return Response::from_parts(partes, cuerpo);
    };
    let mut numero = |n: &str| partes.headers.remove(n).and_then(|v| v.to_str().ok()?.parse::<u64>().ok());
    let (desde, largo) = (numero(DESDE), numero(LARGO));
    let (Some(ruta), Some(desde), Some(largo)) = (ruta.to_str().ok().and_then(descodificar), desde, largo) else {
        return json(StatusCode::BAD_GATEWAY, r#"{"error":"Respuesta no válida del núcleo"}"#.into());
    };
    let abierto = async {
        let mut f = tokio::fs::File::open(ruta).await?;
        f.seek(std::io::SeekFrom::Start(desde)).await?;
        Ok::<_, std::io::Error>(f)
    };
    match abierto.await {
        Ok(f) => {
            partes.headers.insert(header::CONTENT_LENGTH, HeaderValue::from(largo));
            Response::from_parts(partes, Body::from_stream(ReaderStream::with_capacity(f.take(largo), 256 * 1024)))
        }
        Err(e) => json(StatusCode::INTERNAL_SERVER_ERROR, format!(r#"{{"error":"{}"}}"#, limpiar(&e.to_string()))),
    }
}

/// Deshace `encodeURIComponent`. `None` si no lo es.
fn descodificar(s: &str) -> Option<String> {
    let mut salida = Vec::with_capacity(s.len());
    let mut b = s.bytes();
    while let Some(c) = b.next() {
        if c != b'%' {
            salida.push(c);
            continue;
        }
        let hex = |x: u8| (x as char).to_digit(16);
        salida.push((hex(b.next()?)? * 16 + hex(b.next()?)?) as u8);
    }
    String::from_utf8(salida).ok()
}

type Futuro = std::pin::Pin<Box<dyn std::future::Future<Output = Response<Body>> + Send>>;

/// Los métodos de /api/call ya portados a Rust. Vacío al empezar: la puerta lo pasa todo al núcleo.
/// Cada método se añade aquí solo cuando su unidad pasa `rust-anything gate` y `app replay` sigue al 100 %.
fn portado(_metodo: &str) -> Option<fn(Request) -> Futuro> {
    None
}

/// Mismo criterio que webServer.ts: el código en la cookie `cowork_token` o en `Authorization: Bearer`.
fn autorizado(req: &Request, codigo: &str) -> bool {
    if codigo.is_empty() {
        return false;
    }
    let h = req.headers();
    let bearer = h
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .map(str::trim);
    let galleta = h.get_all(header::COOKIE).iter().filter_map(|v| v.to_str().ok()).find_map(|c| {
        c.split(';').map(str::trim).find_map(|par| par.strip_prefix("cowork_token="))
    });
    galleta.or(bearer).is_some_and(|dado| iguales(dado.as_bytes(), codigo.as_bytes()))
}

/// Comparación en tiempo constante (como timingSafeEqual).
fn iguales(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn json(estado: StatusCode, cuerpo: String) -> Response<Body> {
    let mut r = Response::new(Body::from(cuerpo));
    *r.status_mut() = estado;
    r.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_static("application/json; charset=utf-8"));
    r
}

fn apuntar_fallback(req: &Request) {
    if let Some(ruta) = std::env::var_os("RUST_ANYTHING_FALLBACK_LOG") {
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(ruta) {
            let _ = writeln!(f, "{} {}", req.method(), req.uri().path());
        }
    }
}

/// Pasa la petición al núcleo tal cual (cabeceras, cuerpo en flujo, SSE) y, si es un WebSocket, une los dos lados.
async fn reenviar(p: &Puerta, mut req: Request) -> Response<Body> {
    let ruta = req.uri().path_and_query().map(|x| x.as_str()).unwrap_or("/").to_string();
    let destino: Uri = match format!("http://{}{}", p.nucleo, ruta).parse() {
        Ok(u) => u,
        Err(_) => return json(StatusCode::BAD_REQUEST, r#"{"error":"Dirección no válida"}"#.into()),
    };
    *req.uri_mut() = destino;
    let es_mejora = req.headers().get(header::UPGRADE).is_some();
    let lado_ventana = if es_mejora { Some(hyper::upgrade::on(&mut req)) } else { None };

    let mut resp = match p.cliente.request(req).await {
        Ok(r) => r,
        Err(e) => return json(StatusCode::BAD_GATEWAY, format!(r#"{{"error":"El núcleo no contesta: {}"}}"#, limpiar(&e.to_string()))),
    };

    if resp.status() == StatusCode::SWITCHING_PROTOCOLS {
        if let Some(ventana) = lado_ventana {
            let nucleo = hyper::upgrade::on(&mut resp);
            tokio::spawn(async move {
                if let (Ok(v), Ok(n)) = (ventana.await, nucleo.await) {
                    let _ = tokio::io::copy_bidirectional(&mut TokioIo::new(v), &mut TokioIo::new(n)).await;
                }
            });
        }
        let (partes, _) = resp.into_parts();
        return Response::from_parts(partes, Body::empty());
    }
    resp.map(Body::new)
}

/// Un texto de error seguro dentro de un JSON escrito a mano.
fn limpiar(s: &str) -> String {
    s.chars().filter(|c| !c.is_control() && *c != '"' && *c != '\\').collect()
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use axum::http::Request as Peticion;

    fn pet(cabeceras: &[(&str, &str)]) -> Request {
        let mut b = Peticion::builder().uri("/api/call/x");
        for (k, v) in cabeceras {
            b = b.header(*k, *v);
        }
        b.body(Body::empty()).unwrap()
    }

    #[test]
    fn acceso_por_cookie_o_bearer() {
        assert!(autorizado(&pet(&[("cookie", "a=1; cowork_token=secreto")]), "secreto"));
        assert!(autorizado(&pet(&[("authorization", "Bearer secreto")]), "secreto"));
        assert!(!autorizado(&pet(&[("cookie", "cowork_token=otro")]), "secreto"));
        assert!(!autorizado(&pet(&[]), "secreto"));
        assert!(!autorizado(&pet(&[("authorization", "Bearer ")]), ""));
    }

    #[test]
    fn la_cookie_manda_sobre_el_bearer() {
        // Como webServer.ts: cookieToken(req) || bearer.
        assert!(!autorizado(&pet(&[("cookie", "cowork_token=otro"), ("authorization", "Bearer secreto")]), "secreto"));
    }

    #[tokio::test]
    async fn pasa_al_nucleo_y_vuelve() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        // Un «núcleo» de juguete que contesta siempre lo mismo.
        let nucleo = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let dir_nucleo = nucleo.local_addr().unwrap();
        tokio::spawn(async move {
            loop {
                let (mut s, _) = nucleo.accept().await.unwrap();
                tokio::spawn(async move {
                    let mut buf = vec![0u8; 4096];
                    let n = s.read(&mut buf).await.unwrap();
                    let pedido = String::from_utf8_lossy(&buf[..n]).to_string();
                    let primera = pedido.lines().next().unwrap_or("").to_string();
                    let cuerpo = format!("eco {primera}");
                    let r = format!("HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{}", cuerpo.len(), cuerpo);
                    s.write_all(r.as_bytes()).await.unwrap();
                });
            }
        });
        let libre = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        arrancar(libre, dir_nucleo, "c".into()).await.unwrap();
        let mut s = tokio::net::TcpStream::connect(libre).await.unwrap();
        s.write_all(b"GET /api/ping?x=1 HTTP/1.1\r\nhost: 127.0.0.1\r\nconnection: close\r\n\r\n").await.unwrap();
        let mut todo = String::new();
        s.read_to_string(&mut todo).await.unwrap();
        assert!(todo.starts_with("HTTP/1.1 200"), "{todo}");
        assert!(todo.contains("eco GET /api/ping?x=1 HTTP/1.1"), "{todo}");
    }

    /// Un núcleo de juguete: /flujo manda dos trozos con pausa (como SSE) y /ws contesta 101 y hace eco de bytes.
    async fn nucleo_de_juguete() -> SocketAddr {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let dir = l.local_addr().unwrap();
        tokio::spawn(async move {
            loop {
                let (mut s, _) = l.accept().await.unwrap();
                tokio::spawn(async move {
                    let mut buf = vec![0u8; 4096];
                    let n = s.read(&mut buf).await.unwrap();
                    let pedido = String::from_utf8_lossy(&buf[..n]).to_string();
                    if pedido.starts_with("GET /flujo") {
                        s.write_all(b"HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ntransfer-encoding: chunked\r\n\r\n").await.unwrap();
                        s.write_all(b"6\r\nuno\n\n\r\n").await.unwrap();
                        tokio::time::sleep(std::time::Duration::from_millis(400)).await;
                        s.write_all(b"6\r\ndos\n\n\r\n0\r\n\r\n").await.unwrap();
                    } else if pedido.starts_with("GET /ws") {
                        s.write_all(b"HTTP/1.1 101 Switching Protocols\r\nconnection: upgrade\r\nupgrade: websocket\r\n\r\n").await.unwrap();
                        let mut b = [0u8; 64];
                        loop {
                            let n = s.read(&mut b).await.unwrap_or(0);
                            if n == 0 {
                                break;
                            }
                            s.write_all(&b[..n]).await.unwrap();
                        }
                    }
                });
            }
        });
        dir
    }

    async fn puerta_delante(nucleo: SocketAddr) -> SocketAddr {
        let libre = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        arrancar(libre, nucleo, "c".into()).await.unwrap();
        libre
    }

    /// La puerta nunca da el código de acceso: la dirección antigua de «Este equipo» lo ponía en su respuesta a cualquiera
    /// que la pidiera (otro programa de este equipo, una web). Ahora la vuelta la hace la ventana (lib.rs).
    #[tokio::test]
    async fn la_puerta_no_da_el_codigo_a_quien_no_lo_tiene() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let libre = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        arrancar(libre, "127.0.0.1:9".parse().unwrap(), "codigo-secreto".into()).await.unwrap();
        let mut s = tokio::net::TcpStream::connect(libre).await.unwrap();
        s.write_all(b"GET /volver-a-este-equipo HTTP/1.1\r\nhost: x\r\nconnection: close\r\n\r\n").await.unwrap();
        let mut leido = Vec::new();
        s.read_to_end(&mut leido).await.unwrap();
        let texto = String::from_utf8_lossy(&leido).to_lowercase();
        // Pasa al núcleo como cualquier otra (aquí no hay ninguno).
        assert!(texto.starts_with("http/1.1 502"), "{texto}");
        assert!(!texto.contains("codigo-secreto"), "{texto}");
    }

    /// Un núcleo que contesta a todo con esas cabeceras y ese cuerpo, y guarda lo que le pidieron.
    async fn nucleo_fijo(respuesta: String) -> (SocketAddr, Arc<std::sync::Mutex<String>>) {
        use tokio::io::AsyncWriteExt;
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let dir = l.local_addr().unwrap();
        let visto = Arc::new(std::sync::Mutex::new(String::new()));
        let v = visto.clone();
        tokio::spawn(async move {
            loop {
                let (mut s, _) = l.accept().await.unwrap();
                let mut buf = vec![0u8; 4096];
                let n = s.read(&mut buf).await.unwrap();
                *v.lock().unwrap() = String::from_utf8_lossy(&buf[..n]).to_lowercase();
                s.write_all(respuesta.as_bytes()).await.unwrap();
            }
        });
        (dir, visto)
    }

    async fn pedir(puerta: SocketAddr, ruta: &str, extra: &str) -> String {
        use tokio::io::AsyncWriteExt;
        let mut s = tokio::net::TcpStream::connect(puerta).await.unwrap();
        s.write_all(format!("GET {ruta} HTTP/1.1\r\nhost: x\r\n{extra}connection: close\r\n\r\n").as_bytes()).await.unwrap();
        let mut leido = Vec::new();
        s.read_to_end(&mut leido).await.unwrap();
        String::from_utf8_lossy(&leido).to_string()
    }

    #[tokio::test]
    async fn un_archivo_grande_lo_lee_la_puerta_y_solo_el_trozo_pedido() {
        let ruta = std::env::temp_dir().join(format!("kywai puerta ñ {}.txt", std::process::id()));
        std::fs::write(&ruta, "0123456789").unwrap();
        let codificada: String = ruta.to_str().unwrap().bytes().map(|b| format!("%{b:02X}")).collect();
        let (nucleo, visto) = nucleo_fijo(format!(
            "HTTP/1.1 206 Partial Content\r\ncontent-type: text/plain\r\ncontent-range: bytes 2-5/10\r\ncontent-length: 0\r\nx-kywai-archivo: {codificada}\r\nx-kywai-desde: 2\r\nx-kywai-largo: 4\r\n\r\n"
        ))
        .await;
        let puerta = puerta_delante(nucleo).await;
        let r = pedir(puerta, "/api/fs/read?path=x", "").await;
        assert!(r.starts_with("HTTP/1.1 206"), "{r}");
        assert!(r.ends_with("\r\n\r\n2345"), "{r}");
        assert!(r.contains("content-length: 4") && r.contains("content-range: bytes 2-5/10"), "{r}");
        assert!(!r.contains("x-kywai"), "la ruta del disco no sale de la puerta: {r}");
        assert!(visto.lock().unwrap().contains("x-kywai-puerta-sirve: 1"));
        // En cualquier otra ruta, esas cabeceras no hacen que la puerta lea nada, ni puede ofrecerse la ventana.
        let r = pedir(puerta, "/api/otra", "x-kywai-puerta-sirve: 1\r\n").await;
        assert!(r.ends_with("\r\n\r\n"), "{r}");
        assert!(!visto.lock().unwrap().contains("puerta-sirve"));
        std::fs::remove_file(&ruta).unwrap();
    }

    #[tokio::test]
    async fn lo_que_el_nucleo_niega_se_queda_negado() {
        let (nucleo, _) = nucleo_fijo("HTTP/1.1 403 Forbidden\r\ncontent-length: 2\r\n\r\n{}".into()).await;
        let r = pedir(puerta_delante(nucleo).await, "/api/fs/read?path=%2Fetc%2Fpasswd", "").await;
        assert!(r.starts_with("HTTP/1.1 403") && r.ends_with("{}"), "{r}");
    }

    #[tokio::test]
    async fn los_eventos_llegan_sin_esperar_al_final() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let puerta = puerta_delante(nucleo_de_juguete().await).await;
        let mut s = tokio::net::TcpStream::connect(puerta).await.unwrap();
        s.write_all(b"GET /flujo HTTP/1.1\r\nhost: x\r\n\r\n").await.unwrap();
        let mut leido = Vec::new();
        let mut b = [0u8; 1024];
        let inicio = std::time::Instant::now();
        while !String::from_utf8_lossy(&leido).contains("uno") {
            let n = s.read(&mut b).await.unwrap();
            assert!(n > 0, "se cerró antes del primer evento");
            leido.extend_from_slice(&b[..n]);
        }
        assert!(inicio.elapsed() < std::time::Duration::from_millis(300), "el primer evento esperó al final");
        assert!(!String::from_utf8_lossy(&leido).contains("dos"));
    }

    #[tokio::test]
    async fn los_websocket_se_unen() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let puerta = puerta_delante(nucleo_de_juguete().await).await;
        let mut s = tokio::net::TcpStream::connect(puerta).await.unwrap();
        s.write_all(b"GET /ws HTTP/1.1\r\nhost: x\r\nconnection: upgrade\r\nupgrade: websocket\r\n\r\n").await.unwrap();
        let mut b = [0u8; 1024];
        let n = s.read(&mut b).await.unwrap();
        assert!(String::from_utf8_lossy(&b[..n]).starts_with("HTTP/1.1 101"));
        s.write_all(b"hola").await.unwrap();
        let mut eco = [0u8; 4];
        s.read_exact(&mut eco).await.unwrap();
        assert_eq!(&eco, b"hola");
    }
}
