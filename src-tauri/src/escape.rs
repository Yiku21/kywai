//! «Manos libres»: pulsar **Escape dos veces seguidas** lo para todo, en cualquier aplicación (idea de DeskDive,
//! el equipo 18 dic 2026). Mientras la mano está encendida (`kywai-equipo.invalid/manos?on=1`) un hilo mira la tecla cada
//! 30 ms y, si ve dos pulsaciones en menos de 600 ms, avisa a la ventana con el evento `kywai-manos-parar`; la ventana
//! dice «para» a la sesión (src/renderer/src/ui/left/ManosLibres.tsx).
//!
//! Se mira el estado de la tecla, no se registra como atajo: así Escape sigue llegando a la aplicación de delante y el
//! Escape que pulsa el propio agente (uno solo) no lo para.
//! Windows: GetAsyncKeyState. Mac: CGEventSourceKeyState. Linux: aún no (queda «para» y coger el ratón).

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, Runtime};

/// Lo más que separa las dos pulsaciones.
pub const DOBLE: Duration = Duration::from_millis(600);
/// Cada cuánto se mira la tecla (una pulsación dura ~80 ms: no se escapa ninguna).
const PASO: Duration = Duration::from_millis(30);
/// El evento que recibe la ventana.
pub const EVENTO: &str = "kywai-manos-parar";

static ENCENDIDO: AtomicBool = AtomicBool::new(false);
static VUELTA: AtomicU64 = AtomicU64::new(0);

/// Cuenta pulsaciones (bajadas de la tecla) y dice cuándo hay dos seguidas.
#[derive(Default)]
pub struct Doble {
    abajo: bool,
    ultima: Option<Instant>,
}

impl Doble {
    /// Un vistazo a la tecla: `true` si con este se completan dos pulsaciones seguidas.
    pub fn paso(&mut self, abajo: bool, ahora: Instant) -> bool {
        let pulsada = abajo && !self.abajo;
        self.abajo = abajo;
        if !pulsada {
            return false;
        }
        if let Some(antes) = self.ultima {
            if ahora.duration_since(antes) <= DOBLE {
                self.ultima = None;
                return true;
            }
        }
        self.ultima = Some(ahora);
        false
    }
}

/// Enciende o apaga la vigilancia (encender dos veces no lanza otro hilo).
pub fn mirar<R: Runtime>(app: &AppHandle<R>, on: bool) {
    if !on {
        ENCENDIDO.store(false, Ordering::SeqCst);
        VUELTA.fetch_add(1, Ordering::SeqCst);
        return;
    }
    if !se_puede() || ENCENDIDO.swap(true, Ordering::SeqCst) {
        return;
    }
    let mia = VUELTA.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    thread::spawn(move || {
        let mut doble = Doble::default();
        while VUELTA.load(Ordering::SeqCst) == mia {
            if doble.paso(escape_abajo(), Instant::now()) {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.eval(&crate::atajos::evento_js(EVENTO, "escape"));
                }
            }
            thread::sleep(PASO);
        }
    });
}

fn se_puede() -> bool {
    cfg!(any(windows, target_os = "macos"))
}

#[cfg(windows)]
fn escape_abajo() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_ESCAPE};
    // El bit alto: la tecla está abajo ahora mismo.
    (unsafe { GetAsyncKeyState(VK_ESCAPE as i32) } as u16) & 0x8000 != 0
}

#[cfg(target_os = "macos")]
fn escape_abajo() -> bool {
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceKeyState(state: i32, key: u16) -> bool;
    }
    /// kCGEventSourceStateCombinedSessionState y la tecla Escape (kVK_Escape).
    const SESION: i32 = 0;
    const ESCAPE: u16 = 53;
    unsafe { CGEventSourceKeyState(SESION, ESCAPE) }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn escape_abajo() -> bool {
    false
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn en(base: Instant, ms: u64) -> Instant {
        base + Duration::from_millis(ms)
    }

    #[test]
    fn dos_pulsaciones_seguidas_paran() {
        let t = Instant::now();
        let mut d = Doble::default();
        assert!(!d.paso(true, en(t, 0)));
        assert!(!d.paso(true, en(t, 30)), "mantenerla no es otra pulsación");
        assert!(!d.paso(false, en(t, 90)));
        assert!(d.paso(true, en(t, 300)));
    }

    #[test]
    fn una_sola_o_muy_separadas_no_paran() {
        let t = Instant::now();
        let mut d = Doble::default();
        assert!(!d.paso(true, en(t, 0)));
        assert!(!d.paso(false, en(t, 80)));
        assert!(!d.paso(true, en(t, 900)), "a más de 600 ms es otra primera pulsación");
        assert!(!d.paso(false, en(t, 980)));
        assert!(d.paso(true, en(t, 1200)));
    }

    #[test]
    fn tras_parar_vuelve_a_contar_desde_cero() {
        let t = Instant::now();
        let mut d = Doble::default();
        d.paso(true, en(t, 0));
        d.paso(false, en(t, 60));
        assert!(d.paso(true, en(t, 200)));
        d.paso(false, en(t, 260));
        assert!(!d.paso(true, en(t, 400)), "la tercera no cuenta como doble con la segunda");
    }
}
