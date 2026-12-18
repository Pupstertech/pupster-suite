#![cfg_attr(windows, windows_subsystem = "windows")]

use std::env;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn hide_window(cmd: &mut Command) {
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
    }
}

fn open_url(url: &str) {
    #[cfg(windows)]
    {
        let mut c = Command::new("cmd");
        c.args(["/C", "start", "", url]);
        hide_window(&mut c);
        let _ = c.spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("open").arg(url).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = Command::new("xdg-open").arg(url).spawn();
    }
}

fn json_str(raw: &str, key: &str) -> Option<String> {
    let needle = format!("\"{key}\"");
    let pos = raw.find(&needle)?;
    let rest = &raw[pos + needle.len()..];
    let colon = rest.find(':')?;
    let after = rest[colon + 1..].trim_start();
    if !after.starts_with('"') {
        return None;
    }
    let mut out = String::new();
    let mut chars = after[1..].chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            if let Some(n) = chars.next() {
                out.push(n);
            }
        } else if c == '"' {
            return Some(out);
        } else {
            out.push(c);
        }
    }
    None
}

fn generate_token() -> String {
    let mut state = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(1)
        ^ ((std::process::id() as u128) << 64);
    let mut out = String::with_capacity(64);
    for _ in 0..64 {
        state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        let nib = ((state >> 60) & 0xf) as u8;
        out.push(match nib {
            0..=9 => (b'0' + nib) as char,
            _ => (b'a' + (nib - 10)) as char,
        });
    }
    out
}

fn find_node(dir: &Path) -> PathBuf {
    let candidates = if cfg!(windows) {
        vec![dir.join("runtime/node.exe"), dir.join("runtime/win-x64/node.exe")]
    } else {
        vec![dir.join("runtime/node"), dir.join("runtime/linux-x64/node")]
    };
    for c in candidates {
        if c.is_file() {
            return c;
        }
    }
    PathBuf::from(if cfg!(windows) { "node.exe" } else { "node" })
}

fn run_node_hq(dir: &Path) -> i32 {
    let node = find_node(dir);
    let entry = dir.join("HQ/server/local.mjs");
    let port = env::var("PORT").unwrap_or_else(|_| "4387".into());
    let mut cmd = Command::new(&node);
    cmd.arg(&entry)
        .current_dir(dir.join("HQ"))
        .env("PORT", &port)
        .env("HOST", "127.0.0.1")
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    hide_window(&mut cmd);
    let Ok(mut child) = cmd.spawn() else {
        return 127;
    };
    let addr = format!("127.0.0.1:{port}");
    for _ in 0..80 {
        if TcpStream::connect(&addr).is_ok() {
            open_url(&format!("http://{addr}"));
            break;
        }
        thread::sleep(Duration::from_millis(100));
    }
    child.wait().ok().and_then(|s| s.code()).unwrap_or(0)
}

fn run_node_assistant(dir: &Path) -> i32 {
    let node = find_node(dir);
    let entry = dir.join("Assistant/server/local.mjs");
    let token = generate_token();
    let mut cmd = Command::new(&node);
    cmd.arg(&entry)
        .current_dir(dir.join("Assistant"))
        .env("PUPSTER_ASSISTANT_TOKEN", &token)
        .env("PORT", "0")
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    hide_window(&mut cmd);
    let Ok(mut child) = cmd.spawn() else {
        return 127;
    };
    if let Some(stdout) = child.stdout.take() {
        let mut reader = BufReader::new(stdout);
        let mut line = String::new();
        if reader.read_line(&mut line).is_ok() {
            if let Some(idx) = line.find("\"port\":") {
                let digits: String = line[idx + 7..]
                    .trim_start()
                    .chars()
                    .take_while(|c| c.is_ascii_digit())
                    .collect();
                if !digits.is_empty() {
                    open_url(&format!("http://127.0.0.1:{digits}/launch?token={token}"));
                }
            }
        }
    }
    child.wait().ok().and_then(|s| s.code()).unwrap_or(0)
}

fn mime_type(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "json" => "application/json",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    }
}

fn run_static_web(dir: &Path, sub: &str) -> i32 {
    let root = match dir.join(sub).canonicalize() {
        Ok(p) => p,
        Err(_) => return 2,
    };
    let Ok(listener) = TcpListener::bind("127.0.0.1:0") else {
        return 3;
    };
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(0);
    open_url(&format!("http://127.0.0.1:{port}/"));
    for stream in listener.incoming().flatten() {
        let root_clone = root.clone();
        thread::spawn(move || handle_http(stream, &root_clone));
    }
    0
}

fn handle_http(mut stream: TcpStream, root: &Path) {
    let mut buf = [0u8; 4096];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let raw_path = req
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .unwrap_or("/");
    let clean = raw_path.split('?').next().unwrap_or("/");
    let rel = if clean == "/" { "index.html" } else { clean.trim_start_matches('/') };
    let candidate = root.join(rel);
    if let Ok(canon) = candidate.canonicalize() {
        if canon.starts_with(root) && canon.is_file() {
            if let Ok(body) = fs::read(&canon) {
                let header = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    mime_type(&canon),
                    body.len()
                );
                let _ = stream.write_all(header.as_bytes());
                let _ = stream.write_all(&body);
                return;
            }
        }
    }
    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 9\r\nConnection: close\r\n\r\nNot Found");
}

fn find_system_python() -> Option<String> {
    let candidates = if cfg!(windows) {
        vec!["python.exe", "python3.exe", "py.exe"]
    } else {
        vec!["python3", "python"]
    };
    for c in candidates {
        let mut cmd = Command::new(c);
        cmd.arg("--version").stdout(Stdio::null()).stderr(Stdio::null());
        hide_window(&mut cmd);
        if cmd.status().is_ok_and(|s| s.success()) {
            return Some(c.to_string());
        }
    }
    None
}

fn run_python_app(dir: &Path, entry_rel: &str, req_rel: Option<&str>) -> i32 {
    let venv_py = if cfg!(windows) {
        dir.join(".venv/Scripts/pythonw.exe")
    } else {
        dir.join(".venv/bin/python3")
    };
    let venv_py_fallback = if cfg!(windows) {
        dir.join(".venv/Scripts/python.exe")
    } else {
        dir.join(".venv/bin/python")
    };
    let bundled_py = if cfg!(windows) {
        dir.join("runtime/python.exe")
    } else {
        dir.join("runtime/bin/python3")
    };

    let py = if bundled_py.is_file() {
        bundled_py
    } else if venv_py.is_file() {
        venv_py
    } else if venv_py_fallback.is_file() {
        venv_py_fallback
    } else if let Some(sys_py) = find_system_python() {
        if let Some(req) = req_rel {
            let req_path = dir.join(req);
            if req_path.is_file() {
                let mut mk = Command::new(&sys_py);
                mk.args(["-m", "venv", ".venv"]).current_dir(dir);
                hide_window(&mut mk);
                if mk.status().is_ok_and(|s| s.success()) {
                    let pip_py = if venv_py_fallback.is_file() { &venv_py_fallback } else { &venv_py };
                    let mut pip = Command::new(pip_py);
                    pip.args(["-m", "pip", "install", "-r"]).arg(&req_path).current_dir(dir);
                    hide_window(&mut pip);
                    let _ = pip.status();
                }
            }
        }
        if venv_py.is_file() {
            venv_py
        } else if venv_py_fallback.is_file() {
            venv_py_fallback
        } else {
            PathBuf::from(sys_py)
        }
    } else {
        return 127;
    };

    let entry = dir.join(entry_rel);
    let args: Vec<String> = env::args().skip(1).collect();
    let mut cmd = Command::new(&py);
    cmd.arg(&entry).args(&args).current_dir(dir);
    hide_window(&mut cmd);
    cmd.status().ok().and_then(|s| s.code()).unwrap_or(0)
}

fn main() {
    let exe = env::current_exe().unwrap_or_else(|_| PathBuf::from("."));
    let dir = exe.parent().unwrap_or_else(|| Path::new("."));
    let manifest_path = dir.join("pupster-app.json");
    let raw = fs::read_to_string(&manifest_path).unwrap_or_default();
    let mode = json_str(&raw, "mode").unwrap_or_else(|| "static-web".into());
    let entry = json_str(&raw, "entry").unwrap_or_else(|| "desktop_entry.py".into());
    let reqs = json_str(&raw, "requirements");

    let code = match mode.as_str() {
        "node-hq" => run_node_hq(dir),
        "node-assistant" => run_node_assistant(dir),
        "static-web" => run_static_web(dir, &entry),
        "python" => run_python_app(dir, &entry, reqs.as_deref()),
        _ => 1,
    };
    std::process::exit(code);
}
