//! Bajar la versión nueva en trozos, por varias conexiones a la vez (26 dic 2026).
//!
//! En una red que va y viene, la conexión única se quedaba a 10-20 KB/s o parada del todo, mientras un gestor de descargas
//! bajaba el mismo archivo en menos de un minuto. Aquí cada trozo vigila su velocidad: si va lento o se para, se deja esa
//! conexión y se sigue con otra desde el último byte recibido.
//!
//! La firma la comprueba quien llama (`Update::verify`, en actualizar.rs): esto solo trae bytes.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use reqwest::header::{CONTENT_RANGE, RANGE};
use reqwest::{Client, Response, StatusCode, Url};
use tokio::sync::mpsc::{unbounded_channel, UnboundedSender};
use tokio::task::JoinSet;

#[derive(Clone, Copy)]
pub struct Reglas {
    pub trozo: u64,
    pub conexiones: usize,
    /// Cada cuánto se mira la velocidad. Se dobla cada vez que se cambia de conexión en un mismo trozo, para que una
    /// línea lenta de verdad no se pase el rato reconectando.
    pub ventana: Duration,
    /// Por debajo de estos bytes por segundo, la conexión se cambia.
    pub minimo: u64,
    /// Conexiones seguidas sin recibir ni un byte antes de darlo por imposible.
    pub vacias: u32,
}

pub const REGLAS: Reglas =
    Reglas { trozo: 4 * 1024 * 1024, conexiones: 6, ventana: Duration::from_secs(5), minimo: 100 * 1024, vacias: 4 };
const VENTANA_MAXIMA: Duration = Duration::from_secs(60);

pub struct Bajado {
    pub bytes: Vec<u8>,
    /// Cuántas veces hubo que cambiar de conexión.
    pub cambios: u32,
}

enum Aviso {
    Recibido(u64),
    Cambio,
}

/// `Content-Range: bytes 0-99/1234` → (0, 1234).
fn rango(r: &Response) -> Option<(u64, u64)> {
    let v = r.headers().get(CONTENT_RANGE)?.to_str().ok()?.strip_prefix("bytes ")?;
    let (tramo, total) = v.split_once('/')?;
    Some((tramo.split_once('-')?.0.parse().ok()?, total.parse().ok()?))
}

async fn pedir(cliente: &Client, url: &Url, desde: u64, hasta: u64, espera: Duration) -> Result<Response, String> {
    let r = tokio::time::timeout(espera, cliente.get(url.clone()).header(RANGE, format!("bytes={desde}-{hasta}")).send())
        .await
        .map_err(|_| "el servidor no contesta".to_string())?
        .map_err(|e| e.to_string())?;
    r.error_for_status().map_err(|e| e.to_string())
}

/// Cuánto ocupa el archivo, o None si el servidor no lo da a trozos.
async fn medir(cliente: &Client, url: &Url, reglas: &Reglas) -> Result<Option<u64>, String> {
    let mut ventana = reglas.ventana;
    let mut fallo = String::new();
    for _ in 0..reglas.vacias {
        match pedir(cliente, url, 0, 0, ventana).await {
            Ok(r) if r.status() == StatusCode::PARTIAL_CONTENT => return Ok(rango(&r).map(|(_, total)| total)),
            Ok(_) => return Ok(None),
            Err(e) => fallo = e,
        }
        tokio::time::sleep(reglas.ventana / 5).await;
        ventana = (ventana * 2).min(VENTANA_MAXIMA);
    }
    Err(fallo)
}

/// Lee de una conexión hasta completar el trozo. Err: la conexión se cortó, se paró o va demasiado lenta; lo recibido queda.
async fn leer(r: &mut Response, datos: &mut Vec<u8>, falta: u64, ventana: Duration, minimo: u64, avisos: &UnboundedSender<Aviso>) -> Result<(), String> {
    let fin = datos.len() as u64 + falta;
    let (mut desde, mut en_ventana) = (Instant::now(), 0u64);
    while (datos.len() as u64) < fin {
        if desde.elapsed() >= ventana {
            if (en_ventana as f64) < minimo as f64 * ventana.as_secs_f64() {
                return Err("la conexión va demasiado lenta".into());
            }
            (desde, en_ventana) = (Instant::now(), 0);
        }
        match tokio::time::timeout(ventana.saturating_sub(desde.elapsed()), r.chunk()).await {
            Err(_) => continue, // se acabó la ventana: arriba se mira si va lenta
            Ok(Err(e)) => return Err(e.to_string()),
            Ok(Ok(None)) => return Err("la conexión se cortó".into()),
            Ok(Ok(Some(b))) => {
                let n = (b.len() as u64).min(fin - datos.len() as u64);
                datos.extend_from_slice(&b[..n as usize]);
                en_ventana += n;
                let _ = avisos.send(Aviso::Recibido(n));
            }
        }
    }
    Ok(())
}

async fn trozo(cliente: Client, url: Url, desde: u64, hasta: u64, total: u64, reglas: Reglas, avisos: UnboundedSender<Aviso>) -> Result<Vec<u8>, String> {
    let largo = hasta - desde + 1;
    let mut datos = Vec::with_capacity(largo as usize);
    let mut ventana = reglas.ventana;
    let mut vacias = 0;
    loop {
        let antes = datos.len();
        let inicio = desde + antes as u64;
        let resultado = match pedir(&cliente, &url, inicio, hasta, ventana).await {
            Ok(mut r) if r.status() == StatusCode::PARTIAL_CONTENT && rango(&r) == Some((inicio, total)) => {
                leer(&mut r, &mut datos, largo - antes as u64, ventana, reglas.minimo, &avisos).await
            }
            Ok(_) => Err("el servidor no dio el trozo pedido".into()),
            Err(e) => Err(e),
        };
        let Err(fallo) = resultado else { return Ok(datos) };
        let _ = avisos.send(Aviso::Cambio);
        if datos.len() > antes {
            vacias = 0;
        } else {
            vacias += 1;
            if vacias >= reglas.vacias {
                return Err(fallo);
            }
            tokio::time::sleep(reglas.ventana / 5).await;
        }
        ventana = (ventana * 2).min(VENTANA_MAXIMA);
    }
}

/// Baja `url` entera. `al_recibir(bytes, total)` se llama con cada pedazo. None: el servidor no da trozos.
pub async fn bajar(cliente: Client, url: Url, reglas: Reglas, mut al_recibir: impl FnMut(u64, u64)) -> Result<Option<Bajado>, String> {
    let Some(total) = medir(&cliente, &url, &reglas).await? else { return Ok(None) };
    let cuantos = total.div_ceil(reglas.trozo) as usize;
    let cola: Arc<Mutex<VecDeque<usize>>> = Arc::new(Mutex::new((0..cuantos).collect()));
    let (avisos, mut llegan) = unbounded_channel();
    // Si uno falla o se deja de esperar, al soltar `obreros` se paran todos.
    let mut obreros = JoinSet::new();
    for _ in 0..reglas.conexiones.min(cuantos) {
        let (cliente, url, cola, avisos) = (cliente.clone(), url.clone(), cola.clone(), avisos.clone());
        obreros.spawn(async move {
            let mut hechos = Vec::new();
            loop {
                let Some(i) = cola.lock().unwrap().pop_front() else { return Ok::<_, String>(hechos) };
                let desde = i as u64 * reglas.trozo;
                let hasta = (desde + reglas.trozo).min(total) - 1;
                hechos.push((i, trozo(cliente.clone(), url.clone(), desde, hasta, total, reglas, avisos.clone()).await?));
            }
        });
    }
    drop(avisos);
    let mut cambios = 0;
    let mut trozos: Vec<Vec<u8>> = vec![Vec::new(); cuantos];
    let mut abiertos = true;
    loop {
        tokio::select! {
            a = llegan.recv(), if abiertos => match a {
                Some(Aviso::Recibido(n)) => al_recibir(n, total),
                Some(Aviso::Cambio) => cambios += 1,
                None => abiertos = false,
            },
            h = obreros.join_next() => match h {
                Some(h) => for (i, datos) in h.map_err(|e| e.to_string())?? { trozos[i] = datos },
                None => break,
            },
        }
    }
    // Los avisos que quedaran por leer al acabar el último.
    while let Ok(a) = llegan.try_recv() {
        match a {
            Aviso::Recibido(n) => al_recibir(n, total),
            Aviso::Cambio => cambios += 1,
        }
    }
    let mut bytes = Vec::with_capacity(total as usize);
    for t in &mut trozos {
        bytes.append(t);
    }
    Ok(Some(Bajado { bytes, cambios }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    const PRUEBA: Reglas = Reglas { trozo: 10_000, conexiones: 3, ventana: Duration::from_millis(200), minimo: 20_000, vacias: 3 };

    fn archivo() -> Vec<u8> {
        (0..95_123u32).map(|i| (i % 251) as u8).collect()
    }

    #[derive(Clone, Copy, PartialEq)]
    enum Modo {
        Bien,
        /// Una de cada tres peticiones manda un poco y se queda callada.
        SeParan,
        /// Una de cada tres peticiones gotea: siempre llega algo, pero poquísimo.
        Gotean,
        /// Todas cortan a mitad de trozo.
        SeCortan,
        /// Nunca manda datos.
        Muda,
        SinTrozos,
    }

    async fn servidor(modo: Modo) -> Url {
        let oyente = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/kywai.exe", oyente.local_addr().unwrap()).parse().unwrap();
        let cuenta = Arc::new(AtomicU32::new(0));
        tokio::spawn(async move {
            loop {
                let (mut s, _) = oyente.accept().await.unwrap();
                let cuenta = cuenta.clone();
                tokio::spawn(async move {
                    let mut pedido = Vec::new();
                    while !pedido.ends_with(b"\r\n\r\n") {
                        pedido.push(s.read_u8().await?);
                    }
                    let pedido = String::from_utf8_lossy(&pedido).to_lowercase();
                    let (a, b) = pedido.split("bytes=").nth(1).unwrap().lines().next().unwrap().split_once('-').unwrap();
                    let (a, b): (usize, usize) = (a.parse().unwrap(), b.parse().unwrap());
                    let todo = archivo();
                    if modo == Modo::SinTrozos {
                        s.write_all(format!("HTTP/1.1 200 OK\r\ncontent-length: {}\r\n\r\n", todo.len()).as_bytes()).await?;
                        return s.write_all(&todo).await;
                    }
                    let cabecera = format!(
                        "HTTP/1.1 206 Partial Content\r\nconnection: close\r\ncontent-length: {}\r\ncontent-range: bytes {a}-{b}/{}\r\n\r\n",
                        b - a + 1, todo.len()
                    );
                    s.write_all(cabecera.as_bytes()).await?;
                    let datos = &todo[a..=b];
                    let mala = b > 0 && cuenta.fetch_add(1, Ordering::SeqCst) % 3 == 0;
                    match modo {
                        Modo::SeParan if mala => {
                            s.write_all(&datos[..datos.len() / 3]).await?;
                            tokio::time::sleep(Duration::from_secs(60)).await;
                        }
                        Modo::Gotean if mala => {
                            for x in datos {
                                s.write_all(&[*x]).await?;
                                tokio::time::sleep(Duration::from_millis(20)).await;
                            }
                        }
                        Modo::SeCortan if datos.len() > 4000 => s.write_all(&datos[..4000]).await?,
                        Modo::Muda if b > 0 => tokio::time::sleep(Duration::from_secs(60)).await,
                        _ => s.write_all(datos).await?,
                    }
                    Ok::<_, std::io::Error>(())
                });
            }
        });
        url
    }

    async fn probar(modo: Modo) -> (Result<Option<Bajado>, String>, u64, Duration) {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let cliente = Client::builder().no_proxy().build().unwrap();
        let (mut recibido, empezo) = (0, Instant::now());
        let r = bajar(cliente, servidor(modo).await, PRUEBA, |n, total| {
            assert_eq!(total, archivo().len() as u64);
            recibido += n;
        })
        .await;
        (r, recibido, empezo.elapsed())
    }

    #[tokio::test]
    async fn baja_a_trozos_y_queda_entera() {
        let (r, recibido, _) = probar(Modo::Bien).await;
        let b = r.unwrap().unwrap();
        assert!(b.bytes == archivo());
        assert_eq!((recibido, b.cambios), (archivo().len() as u64, 0));
    }

    #[tokio::test]
    async fn una_conexion_parada_lenta_o_cortada_se_cambia_sin_perder_lo_bajado() {
        for modo in [Modo::SeParan, Modo::Gotean, Modo::SeCortan] {
            let (r, recibido, tardo) = probar(modo).await;
            let b = r.unwrap().unwrap();
            assert!(b.bytes == archivo());
            assert!(b.cambios > 0);
            // Nada se baja dos veces.
            assert_eq!(recibido, archivo().len() as u64);
            assert!(tardo < Duration::from_secs(10), "tardó {tardo:?}");
        }
    }

    #[tokio::test]
    async fn si_no_llega_nada_por_ninguna_lo_dice() {
        let (r, recibido, tardo) = probar(Modo::Muda).await;
        assert!(r.is_err());
        assert_eq!(recibido, 0);
        assert!(tardo < Duration::from_secs(10), "tardó {tardo:?}");
    }

    #[tokio::test]
    async fn un_servidor_que_no_da_trozos_se_deja_para_la_descarga_de_siempre() {
        assert!(probar(Modo::SinTrozos).await.0.unwrap().is_none());
    }
}
