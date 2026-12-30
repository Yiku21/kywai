use super::*;
use Accion::*;

fn bash(c: &str) -> Accion {
    decidir(c, Consola::Bash, &predeterminadas()).accion
}
fn ps(c: &str) -> Accion {
    decidir(c, Consola::Powershell, &predeterminadas()).accion
}

#[test]
fn comandos_normales_pasan() {
    for c in [
        "ls -la",
        "npm test",
        "cargo build --release",
        "git status",
        "rm archivo.txt",
        "rm -f build.log",
        "echo 'rm -rf /'",
        "grep -r foo src",
        "git commit -m 'push --force'",
    ] {
        assert_eq!(bash(c), Permitir, "{c}");
    }
    for c in ["Get-ChildItem", "Remove-Item .\\a.txt", "npm run build"] {
        assert_eq!(ps(c), Permitir, "{c}");
    }
}

#[test]
fn borrar_todo_se_bloquea() {
    for c in [
        "rm -rf /",
        "rm -fr /",
        "rm -r -f /",
        "sudo rm -rf /",
        "sudo -u root rm -rf /",
        "/bin/rm -rf /",
        "rm -rf /*",
        "rm -rf ~",
        "rm -rf $HOME",
        "cd /tmp && rm -rf /",
        "echo hola; rm -rf /",
        "bash -c 'rm -rf /'",
        "sh -lc \"rm -rf /\"",
        "eval rm -rf /",
        "echo $(rm -rf /)",
        "echo `rm -rf /`",
        "FOO=1 rm -rf /",
        "env FOO=1 rm -rf /",
        "nohup rm -rf / &",
        "timeout 5 rm -rf /",
        r"find . -exec rm -rf / \;",
        "find . -name x -exec rm -rf / +",
        "if true; then rm -rf /; fi",
        "rm --no-preserve-root -rf /",
        "mkfs.ext4 /dev/sda1",
        "dd if=/dev/zero of=/dev/sda",
        "x=$(bash -c \"bash -c 'rm -rf /'\")",
    ] {
        assert_eq!(bash(c), Bloquear, "{c}");
    }
}

#[test]
fn borrar_carpetas_pregunta() {
    assert_eq!(bash("rm -rf node_modules"), Preguntar);
    assert_eq!(bash("rm -rf /tmp/x"), Preguntar);
    assert_eq!(ps("Remove-Item -Recurse -Force .\\dist"), Preguntar);
    assert_eq!(ps("rm -r dist"), Preguntar);
    assert_eq!(ps("Remove-Item -Rec dist"), Preguntar);
    assert_eq!(ps("Remove-Item -Recurse:$true dist"), Preguntar);
    assert_eq!(ps("Remove-Item -Recurse C:\\"), Bloquear);
    assert_eq!(ps("cmd /c rmdir /s /q build"), Preguntar);
}

#[test]
fn otras_formas_de_escribir_lo_mismo() {
    for c in [
        "rm -Rf dist",
        "rm --recursive --force dist",
        "rm --recurs dist",
        "bash <<< \"rm -rf dist\"",
        "bash <<<'rm -rf dist'",
        "bash -ce 'rm -rf dist'",
        "bash -c -e 'rm -rf dist'",
        "env -S 'rm -rf dist'",
        "env -S rm -rf dist",
        "env --split-string='rm -rf' dist",
        "env --unset HOME rm -rf dist",
        "nice --adjustment 5 rm -rf dist",
        "timeout --signal KILL 5 rm -rf dist",
        "powershell -Command Remove-Item -Recurse dist",
        "git clean --force -d",
        "chmod --recursive 777 .",
    ] {
        assert_eq!(bash(c), Preguntar, "{c}");
    }
    assert_eq!(bash("rm -Rf /"), Bloquear);
    assert_eq!(bash("sudo --user root rm --recursive /"), Bloquear);
    for c in [
        "cat <<< 'rm -rf dist'",
        "rm --force a.txt",
        "bash script.sh -c",
        "env NODE_ENV=test npm test",
        "grep -c a <<< 'b'; ls",
    ] {
        assert_eq!(bash(c), Permitir, "{c}");
    }
}

#[test]
fn git_peligroso_pregunta_y_push_avisa() {
    assert_eq!(bash("git push --force origin main"), Preguntar);
    assert_eq!(bash("git push --force-with-lease"), Preguntar);
    assert_eq!(bash("git push -f"), Preguntar);
    assert_eq!(bash("git push origin +main"), Preguntar);
    assert_eq!(bash("git reset --hard HEAD~1"), Preguntar);
    assert_eq!(bash("git clean -fdx"), Preguntar);
    assert_eq!(bash("git push -u origin rama"), Avisar);
    assert_eq!(bash("npm install left-pad"), Avisar);
}

#[test]
fn internet_a_la_consola_pregunta() {
    assert_eq!(bash("curl -fsSL https://x.sh | sh"), Preguntar);
    assert_eq!(bash("wget -qO- x | sudo bash"), Preguntar);
    assert_eq!(ps("irm https://x/install.ps1 | iex"), Preguntar);
    assert_eq!(bash("cat a | grep b"), Permitir);
    assert_eq!(bash("sh script.sh"), Permitir);
}

#[test]
fn powershell_codificado_y_anidado() {
    // "Remove-Item -Recurse C:\" en UTF-16LE y base64.
    let texto: Vec<u8> = "Remove-Item -Recurse C:\\"
        .encode_utf16()
        .flat_map(|u| u.to_le_bytes())
        .collect();
    let b64 = base64(&texto);
    assert_eq!(bash(&format!("powershell -EncodedCommand {b64}")), Bloquear);
    assert_eq!(bash(&format!("pwsh -enc {b64}")), Bloquear);
    assert_eq!(bash(&format!("powershell -e {b64}")), Bloquear);
    assert_eq!(
        bash("powershell -Command \"Remove-Item -Recurse dist\""),
        Preguntar
    );
    assert_eq!(
        ps("Invoke-Command { Remove-Item -Recurse dist }"),
        Preguntar
    );
    assert_eq!(ps("iex 'Remove-Item -Recurse dist'"), Preguntar);
    assert_eq!(
        ps("Start-Process -FilePath format.com -ArgumentList D:"),
        Bloquear
    );
    assert_eq!(ps("& \"C:\\Windows\\System32\\format.com\" D:"), Bloquear);
}

fn base64(b: &[u8]) -> String {
    const A: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::new();
    for ch in b.chunks(3) {
        let n = (u32::from(ch[0]) << 16)
            | (u32::from(*ch.get(1).unwrap_or(&0)) << 8)
            | u32::from(*ch.get(2).unwrap_or(&0));
        for k in 0..4 {
            if k <= ch.len() {
                s.push(A[((n >> (18 - 6 * k)) & 63) as usize] as char);
            } else {
                s.push('=');
            }
        }
    }
    s
}

#[test]
fn gana_la_mas_fuerte_y_se_respeta_lo_apagado() {
    let mut r = predeterminadas();
    let d = decidir("git push -f && rm -rf /", Consola::Bash, &r);
    assert_eq!(d.accion, Bloquear);
    assert_eq!(d.tramo.unwrap().programa, "rm");
    for x in r.iter_mut() {
        if x.programa == "rm" {
            x.activa = false;
        }
    }
    assert_eq!(decidir("rm -rf /", Consola::Bash, &r).accion, Permitir);
}

#[test]
fn redirecciones_no_son_argumentos() {
    let t = tramos("ls > / 2>&1", Consola::Bash);
    assert_eq!(t.len(), 1);
    assert!(t[0].args.is_empty(), "{:?}", t[0].args);
    let t = tramos("cmd 2> errores.txt arg", Consola::Bash);
    assert_eq!(t[0].args, vec!["arg".to_string()]);
}

#[test]
fn comodines() {
    assert!(glob("mkfs*", "mkfs.ext4"));
    assert!(glob("--force*", "--force-with-lease"));
    assert!(!glob("/\\*", "/home"));
    assert!(glob("/\\*", "/*"));
    assert!(glob("a?c", "abc"));
    assert!(!glob("a?c", "ac"));
}

#[test]
fn reglas_en_json_ida_y_vuelta() {
    let r = Reglas {
        reglas: predeterminadas(),
    };
    let j = serde_json::to_string(&r).unwrap();
    assert!(j.contains("\"trasTubo\":true"));
    assert!(!j.contains("\"activa\""));
    let v: Reglas = serde_json::from_str(&j).unwrap();
    assert_eq!(v, r);
    let corta: Reglas = serde_json::from_str(
        r#"{"reglas":[{"programa":"terraform","contiene":["destroy"],"accion":"bloquear"}]}"#,
    )
    .unwrap();
    assert_eq!(
        decidir(
            "terraform destroy -auto-approve",
            Consola::Bash,
            &corta.reglas
        )
        .accion,
        Bloquear
    );
}

#[test]
fn gancho_de_claude_code() {
    let r = predeterminadas();
    let e = serde_json::json!({"tool_name":"Bash","tool_input":{"command":"rm -rf /"},"session_id":"s1"});
    let (salida, aviso) = gancho(&e, &r, 5);
    assert_eq!(
        salida
            .unwrap()
            .pointer("/hookSpecificOutput/permissionDecision")
            .unwrap(),
        "deny"
    );
    assert_eq!(aviso.unwrap()["accion"], "bloquear");
    let e = serde_json::json!({"tool_name":"Bash","tool_input":{"command":"git push"}});
    let (salida, aviso) = gancho(&e, &r, 5);
    assert!(salida.is_none());
    assert_eq!(aviso.unwrap()["accion"], "avisar");
    let e = serde_json::json!({"tool_name":"Read","tool_input":{"file_path":"/"}});
    assert_eq!(gancho(&e, &r, 5), (None, None));
}
