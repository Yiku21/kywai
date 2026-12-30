// Sin consola en Windows al abrir la versión de publicación.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    kywai_lib::run()
}
