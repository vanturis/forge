//! Runs the Node sidecar, or finds the one that is already running. The webview never gets a socket or
//! shell: it can only send protocol lines through `sidecar_send`, and receives the sidecar's lines as
//! `sidecar://messages` events (a batch of lines each).
//!
//! The sidecar is a process of its own and outlives a window that crashed, hung or is replaced by an
//! update, together with everything its sessions run. Both talk over a loopback socket: the sidecar
//! writes port, process id and a random key into its run file (packages/sidecar/src/rpc/standalone.ts),
//! which only this user can read. Quitting FORGE says so on the socket, and the sidecar ends too.

use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::i18n::tr;
use crate::job;
use crate::proc::Proc;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
/// FORGE itself may run in a job that ends with it.
#[cfg(windows)]
const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;

const LOG_TAIL_BYTES: u64 = 8 * 1024;
/// Most lines per event. While text streams, lines arrive faster than events can be delivered;
/// sending what has piled up in one event saves the webview one task per token.
const MAX_BATCH: usize = 256;
/// How long the sidecar gets to stop its Claude processes and dev servers on its own. Must stay
/// above SHUTDOWN_LIMIT_MS in packages/sidecar/src/app.ts (5 s) plus time to end the processes.
const SHUTDOWN_GRACE: Duration = Duration::from_secs(7);

/// Connecting to a port on this computer answers at once, or nobody listens there.
const CONNECT_TIMEOUT: Duration = Duration::from_millis(500);
/// A sidecar in the middle of heavy work may take a moment to say hello.
const HELLO_TIMEOUT: Duration = Duration::from_secs(4);
/// Control lines next to the protocol lines, see standalone.ts.
const SAY_QUIT: &str = r#"{"forge":"quit"}"#;
const SAYS_STAYS: &str = r#"{"forge":"stays"}"#;

#[derive(Default)]
pub struct Sidecar {
    proc: Mutex<Option<Arc<Proc>>>,
    /// Lines for the sidecar; a writer thread owns the socket so a slow sidecar never blocks a command.
    input: Mutex<Option<Sender<String>>>,
    generation: AtomicU64,
    hello: Mutex<Option<Hello>>,
    /// Another FORGE window uses the same sidecar: it goes on without this one.
    stays: AtomicBool,
    /// Kept only where the sidecar cannot hold its own job.
    job: Mutex<Option<job::Job>>,
}

/// What the sidecar writes into its run file.
#[derive(Deserialize)]
struct RunFile {
    port: u16,
    pid: u32,
    key: String,
    script: PathBuf,
}

/// First line of the sidecar on a connection. Both are compared with the window's own: after an update
/// the window is new while the sidecar goes on until its sessions are done.
#[derive(Clone, Deserialize)]
pub struct Hello {
    pub version: String,
    pub protocol: String,
}

/// `forge-desktop.exe --start-sidecar` starts the sidecar and ends at once. With its parent gone the
/// sidecar belongs to no process tree: Task Manager ends a hung FORGE together with its whole tree, and
/// the sessions must not be in it.
#[cfg(windows)]
pub const START_SIDECAR: &str = "--start-sidecar";

/// Takes no program from outside: only the one of this installation. Everything else comes from the
/// environment and the handles the window passed on. Prints the process id.
#[cfg(windows)]
pub fn start_sidecar() {
    let shipped = std::env::current_exe().ok().and_then(|e| Some(strip_verbatim(e.parent()?.join("runtime"))));
    let runtime = dev_runtime().or(shipped.filter(|r| r.exists()));
    let Ok(script) = sidecar_script(runtime.as_ref()) else { std::process::exit(1) };
    let mut cmd = Command::new(node_binary(runtime.as_ref()));
    cmd.arg("--no-warnings").arg(&script).stdin(Stdio::null()).stdout(Stdio::null());
    if let Some(dir) = script.parent() {
        cmd.current_dir(dir);
    }
    let started = cmd.creation_flags(CREATE_NO_WINDOW | CREATE_BREAKAWAY_FROM_JOB).spawn().or_else(|_| cmd.creation_flags(CREATE_NO_WINDOW).spawn());
    let Ok(mut child) = started else { std::process::exit(1) };
    let handed_over = job::Job::for_child(&child).is_ok_and(|j| j.hand_over(&child).is_none());
    if !handed_over {
        // Without its job a crash would leave everything behind it running; the window starts it itself then.
        let _ = child.kill();
        std::process::exit(1);
    }
    println!("{}", child.id());
}

type Reader = BufReader<TcpStream>;

#[derive(Clone, Serialize)]
struct ExitPayload {
    code: Option<i32>,
    stderr: String,
}

/// Directory with the bundled tools (node, git, gh, sidecar). In dev builds the
/// prepared folder next to Cargo.toml is used when it exists.
pub fn runtime_dir(app: &AppHandle) -> Option<PathBuf> {
    if let Some(dev) = dev_runtime() {
        return Some(dev);
    }
    let res = app.path().resource_dir().ok()?.join("runtime");
    res.exists().then(|| strip_verbatim(res))
}

fn dev_runtime() -> Option<PathBuf> {
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("runtime");
    (cfg!(debug_assertions) && dev.exists()).then_some(dev)
}

/// Development override only: a release build always runs the shipped node and sidecar.
fn dev_override(var: &str) -> Option<PathBuf> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var_os(var).map(PathBuf::from)
}

fn node_binary(runtime: Option<&PathBuf>) -> PathBuf {
    if let Some(p) = dev_override("FORGE_NODE") {
        return p;
    }
    #[cfg(windows)]
    let bundled = runtime.map(|r| r.join("node").join("node.exe"));
    // macOS and Linux ship the whole Node distribution as runtime/node.
    #[cfg(unix)]
    let bundled = runtime.map(|r| r.join("node").join("bin").join("node"));
    match bundled {
        Some(p) if p.exists() => p,
        _ => PathBuf::from("node"),
    }
}

fn sidecar_script(runtime: Option<&PathBuf>) -> Result<PathBuf, String> {
    if let Some(p) = dev_override("FORGE_SIDECAR") {
        return Ok(p);
    }
    if cfg!(debug_assertions) {
        let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../packages/sidecar/dist/sidecar.mjs");
        if dev.exists() {
            return Ok(dev);
        }
    }
    match runtime.map(|r| r.join("sidecar").join("sidecar.mjs")) {
        Some(p) if p.exists() => Ok(p),
        _ => Err(tr!("Sidecar not found. The installation is incomplete.", "Sidecar nicht gefunden. Die Installation ist unvollständig.")),
    }
}

/// Tauri returns resource paths as `\\?\C:\...` on Windows; Node's module loader cannot resolve those.
fn strip_verbatim(p: PathBuf) -> PathBuf {
    let s = p.to_string_lossy();
    match s.strip_prefix(r"\\?\") {
        Some(rest) if !rest.starts_with("UNC\\") => PathBuf::from(rest),
        _ => p,
    }
}

/// Folder for the run file and the log. Follows FORGE_DATA_DIR, so a second FORGE with data of its own
/// also has a sidecar of its own.
fn run_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = match std::env::var_os("FORGE_DATA_DIR").filter(|d| !d.is_empty()) {
        Some(d) => PathBuf::from(d),
        None => app.path().app_local_data_dir().map_err(|e| e.to_string())?,
    };
    // A development build never talks to the sidecar of the installed FORGE.
    let dir = base.join(if cfg!(debug_assertions) { "run-dev" } else { "run" });
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn read_run_file(file: &Path) -> Option<RunFile> {
    serde_json::from_slice(&std::fs::read(file).ok()?).ok()
}

enum Greeting {
    Welcome(Reader, Hello),
    /// Something took the connection and stays silent: the sidecar hangs.
    Silent,
    Nobody,
}

fn greet(run: &RunFile) -> Greeting {
    let Ok(mut stream) = TcpStream::connect_timeout(&SocketAddr::from((Ipv4Addr::LOCALHOST, run.port)), CONNECT_TIMEOUT) else { return Greeting::Nobody };
    let _ = stream.set_nodelay(true);
    let _ = stream.set_read_timeout(Some(HELLO_TIMEOUT));
    if stream.write_all(format!("{}\n", run.key).as_bytes()).is_err() {
        return Greeting::Nobody;
    }
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    match reader.read_line(&mut line) {
        Ok(n) if n > 0 => match serde_json::from_str::<Hello>(&line) {
            Ok(hello) => {
                let _ = reader.get_ref().set_read_timeout(None);
                Greeting::Welcome(reader, hello)
            }
            Err(_) => Greeting::Nobody,
        },
        Err(e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => Greeting::Silent,
        _ => Greeting::Nobody,
    }
}

/// The end of the sidecar's log, for the start screen after a crash.
fn log_tail(file: &Path) -> String {
    let read = || -> std::io::Result<String> {
        let mut f = std::fs::File::open(file)?;
        let len = f.metadata()?.len();
        f.seek(SeekFrom::Start(len.saturating_sub(LOG_TAIL_BYTES)))?;
        let mut out = Vec::new();
        f.read_to_end(&mut out)?;
        Ok(String::from_utf8_lossy(&out).into_owned())
    };
    read().unwrap_or_default()
}

/// Starts the sidecar through a helper process, see START_SIDECAR.
#[cfg(windows)]
fn start_apart(mut helper: Command) -> Option<Proc> {
    let mut child = helper.arg(START_SIDECAR).stdout(Stdio::piped()).creation_flags(CREATE_NO_WINDOW).spawn().ok()?;
    // Only the line, not to the end: the sidecar inherits the pipe and keeps it open.
    let mut pid = String::new();
    let read = BufReader::new(child.stdout.take()?).read_line(&mut pid);
    let _ = child.wait();
    read.ok()?;
    Proc::by_id(pid.trim().parse().ok()?)
}

impl Sidecar {
    /// Uses the running sidecar if there is one, otherwise starts it.
    pub fn start(&self, app: &AppHandle) -> Result<(), String> {
        let dir = run_dir(app)?;
        if self.attach(app, &dir) {
            return Ok(());
        }
        self.spawn(app, &dir)
    }

    fn attach(&self, app: &AppHandle, dir: &Path) -> bool {
        let Some(run) = read_run_file(&dir.join("sidecar.json")) else { return false };
        // Its program is gone (another AppImage mount, a moved installation): it could not start its tools.
        let usable = run.script.exists();
        let Some(proc) = Proc::by_id(run.pid) else { return false };
        match greet(&run) {
            Greeting::Welcome(reader, hello) if usable => {
                #[cfg(unix)]
                {
                    *self.job.lock().unwrap() = job::Job::for_pid(run.pid).ok();
                }
                let (gen, rx) = self.adopt(Arc::new(proc));
                self.serve(app, gen, reader, hello, rx);
                true
            }
            // Two sidecars on one database would get in each other's way.
            Greeting::Welcome(..) | Greeting::Silent => {
                proc.kill();
                proc.wait(Duration::from_secs(2));
                false
            }
            Greeting::Nobody => false,
        }
    }

    fn adopt(&self, proc: Arc<Proc>) -> (u64, mpsc::Receiver<String>) {
        let gen = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        let (tx, rx) = mpsc::channel::<String>();
        self.stays.store(false, Ordering::SeqCst);
        *self.input.lock().unwrap() = Some(tx);
        *self.proc.lock().unwrap() = Some(proc);
        *self.hello.lock().unwrap() = None;
        (gen, rx)
    }

    fn spawn(&self, app: &AppHandle, dir: &Path) -> Result<(), String> {
        let runtime = runtime_dir(app);
        let script = sidecar_script(runtime.as_ref())?;
        let run_file = dir.join("sidecar.json");
        let _ = std::fs::remove_file(&run_file);
        // The log of the run before stays: it tells why that one ended.
        let log = dir.join("sidecar.log");
        let _ = std::fs::rename(&log, dir.join("sidecar.old.log"));
        let command = |program: &Path| -> Command {
            let mut cmd = Command::new(program);
            if let Some(r) = &runtime {
                cmd.env("FORGE_RUNTIME_DIR", r);
            }
            // The sidecar compares this with the GitHub releases (updates).
            cmd.env("FORGE_APP_VERSION", app.package_info().version.to_string());
            // Which update fits this installation (installer, app bundle, AppImage, package manager).
            cmd.env("FORGE_INSTALL_KIND", crate::update::install_kind());
            cmd.env("FORGE_PLATFORM", crate::update::platform_tag());
            // Only a release build is an installation to check; empty when the build did not know its runtime.
            if !cfg!(debug_assertions) {
                cmd.env("FORGE_RUNTIME_EXPECTED", crate::update::expected_runtime().unwrap_or(""));
            }
            cmd.env("FORGE_RUN_FILE", &run_file);
            // A development build restarts for every change and wants the new sidecar then.
            if cfg!(debug_assertions) && std::env::var_os("FORGE_LINGER").is_none() {
                cmd.env("FORGE_LINGER", "0");
            }
            cmd.stdin(Stdio::null()).stdout(Stdio::null());
            cmd.stderr(std::fs::File::create(&log).map_or_else(|_| Stdio::null(), Stdio::from));
            if let Some(dir) = script.parent() {
                cmd.current_dir(dir);
            }
            cmd
        };
        #[cfg(windows)]
        if let Some(proc) = std::env::current_exe().ok().and_then(|exe| start_apart(command(&exe))) {
            self.connect(app, proc, run_file);
            return Ok(());
        }
        let mut cmd = command(&node_binary(runtime.as_ref()));
        cmd.arg("--no-warnings").arg(&script);
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        #[cfg(unix)]
        job::own_group(&mut cmd);
        let child = cmd.spawn().map_err(|e| {
            let msg = tr!("Could not start Node.js ({e}).", "Node.js konnte nicht gestartet werden ({e}).");
            let _ = app.emit("sidecar://exit", ExitPayload { code: None, stderr: msg.clone() });
            msg
        })?;
        let job = job::Job::for_child(&child).map_err(|e| eprintln!("[forge] job object failed: {e}")).ok();
        #[cfg(windows)]
        let job = job.and_then(|j| j.hand_over(&child));
        *self.job.lock().unwrap() = job;

        self.connect(app, Proc::owned(child), run_file);
        Ok(())
    }

    /// Waits on a thread until the started sidecar listens: once its database is open. Until then the
    /// lines wait in the channel.
    fn connect(&self, app: &AppHandle, proc: Proc, run_file: PathBuf) {
        let proc = Arc::new(proc);
        let (gen, rx) = self.adopt(proc.clone());
        let app = app.clone();
        thread::spawn(move || {
            let state = app.state::<Sidecar>();
            while proc.alive() && state.is_current(gen) {
                if let Some(run) = read_run_file(&run_file).filter(|r| r.pid == proc.pid()) {
                    if let Greeting::Welcome(reader, hello) = greet(&run) {
                        return state.serve(&app, gen, reader, hello, rx);
                    }
                }
                thread::sleep(Duration::from_millis(25));
            }
            state.ended(&app, gen);
        });
    }

    fn is_current(&self, gen: u64) -> bool {
        self.generation.load(Ordering::SeqCst) == gen
    }

    /// Connects the channel and the events with the socket.
    fn serve(&self, app: &AppHandle, gen: u64, reader: Reader, hello: Hello, rx: mpsc::Receiver<String>) {
        *self.hello.lock().unwrap() = Some(hello);
        let Ok(mut out) = reader.get_ref().try_clone() else { return self.ended(app, gen) };
        thread::spawn(move || {
            for line in rx {
                if out.write_all(format!("{line}\n").as_bytes()).is_err() {
                    break;
                }
            }
            // The channel is closed: this window is done. The reader ends with the socket.
            let _ = out.shutdown(std::net::Shutdown::Write);
        });
        let app = app.clone();
        thread::spawn(move || {
            // The reader only reads; a second thread emits. When emitting falls behind, the lines that
            // piled up go out together. A single line is sent at once, nothing waits for a batch.
            let (lines_tx, lines_rx) = mpsc::channel::<String>();
            let app_emit = app.clone();
            let emitter = thread::spawn(move || {
                while let Ok(first) = lines_rx.recv() {
                    let mut batch = vec![first];
                    while batch.len() < MAX_BATCH {
                        match lines_rx.try_recv() {
                            Ok(l) => batch.push(l),
                            Err(_) => break,
                        }
                    }
                    let _ = app_emit.emit("sidecar://messages", batch);
                }
            });
            let state = app.state::<Sidecar>();
            for line in reader.lines() {
                let Ok(line) = line else { break };
                if line == SAYS_STAYS {
                    state.stays.store(true, Ordering::SeqCst);
                    break;
                }
                if lines_tx.send(line).is_err() {
                    break;
                }
            }
            // Every line is delivered before the exit is reported.
            drop(lines_tx);
            let _ = emitter.join();
            state.ended(&app, gen);
        });
    }

    /// The connection is gone. Only acts if it is still the current one.
    fn ended(&self, app: &AppHandle, gen: u64) {
        if !self.is_current(gen) {
            return;
        }
        let proc = self.proc.lock().unwrap().clone();
        if let Some(p) = &proc {
            // Usually the process is going. If only the socket broke, its sessions are worth another try.
            if !p.wait(Duration::from_secs(1)) && self.is_current(gen) {
                if run_dir(app).is_ok_and(|dir| self.attach(app, &dir)) {
                    return;
                }
                p.wait(SHUTDOWN_GRACE);
                p.kill();
            }
        }
        if !self.is_current(gen) {
            return;
        }
        *self.proc.lock().unwrap() = None;
        *self.input.lock().unwrap() = None;
        // A crashed sidecar cannot stop its Claude processes and dev servers any more.
        if let Some(j) = self.job.lock().unwrap().take() {
            j.terminate();
        }
        let stderr = run_dir(app).map(|d| log_tail(&d.join("sidecar.log"))).unwrap_or_default();
        let _ = app.emit("sidecar://exit", ExitPayload { code: proc.and_then(|p| p.exit_code()), stderr });
    }

    /// Queues one protocol line; never blocks on the socket.
    pub fn send(&self, line: &str) -> Result<(), String> {
        let guard = self.input.lock().unwrap();
        let tx = guard.as_ref().ok_or_else(|| tr!("Background service is not running", "Hintergrunddienst läuft nicht"))?;
        tx.send(line.to_owned()).map_err(|_| tr!("Background service is not running", "Hintergrunddienst läuft nicht"))
    }

    pub fn is_running(&self) -> bool {
        self.proc.lock().unwrap().as_ref().is_some_and(|p| p.alive())
    }

    /// None until the sidecar has said hello.
    pub fn hello(&self) -> Option<Hello> {
        self.hello.lock().unwrap().clone()
    }

    /// Lets go of the sidecar without ending it: FORGE restarts for an update, the sessions go on.
    pub fn detach(&self) {
        self.generation.fetch_add(1, Ordering::SeqCst);
        drop(self.input.lock().unwrap().take());
        self.proc.lock().unwrap().take();
        // Dropping the job would end the sidecar.
        std::mem::forget(self.job.lock().unwrap().take());
    }

    /// Tells the sidecar that FORGE quits so it can stop its Claude processes, kills it after a grace
    /// period and then ends everything it left behind.
    pub fn shutdown(&self) {
        // Taken together, so nothing starts a new sidecar in between.
        let input = self.input.lock().unwrap().take();
        self.generation.fetch_add(1, Ordering::SeqCst);
        let connected = self.hello.lock().unwrap().take().is_some();
        let proc = self.proc.lock().unwrap().take();
        let job = self.job.lock().unwrap().take();
        if let Some(tx) = input.filter(|_| connected) {
            let _ = tx.send(SAY_QUIT.to_owned());
        } else if let Some(p) = &proc {
            // Still starting: nobody listens yet, and there is nothing to save.
            p.kill();
        }
        if let Some(p) = proc {
            let deadline = std::time::Instant::now() + SHUTDOWN_GRACE;
            while !p.wait(Duration::from_millis(50)) {
                if self.stays.load(Ordering::SeqCst) {
                    // Dropping the job would end the sidecar of the other window.
                    std::mem::forget(job);
                    return;
                }
                if std::time::Instant::now() >= deadline {
                    p.kill();
                    break;
                }
            }
        }
        if let Some(j) = job {
            j.terminate();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    fn run(port: u16) -> RunFile {
        RunFile { port, pid: 1, key: "k".into(), script: PathBuf::new() }
    }

    #[test]
    fn greets_with_the_key_and_keeps_what_follows() {
        let server = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let port = server.local_addr().unwrap().port();
        let t = thread::spawn(move || {
            let (s, _) = server.accept().unwrap();
            let mut key = String::new();
            BufReader::new(s.try_clone().unwrap()).read_line(&mut key).unwrap();
            // Hello and the first event in one packet.
            (&s).write_all(b"{\"forge\":\"hello\",\"version\":\"2.0.1\",\"protocol\":\"abc\"}\n{\"event\":\"x\"}\n").unwrap();
            key
        });
        let Greeting::Welcome(mut reader, hello) = greet(&run(port)) else { panic!("not welcomed") };
        assert_eq!((hello.version.as_str(), hello.protocol.as_str()), ("2.0.1", "abc"));
        let mut next = String::new();
        reader.read_line(&mut next).unwrap();
        assert_eq!(next.trim(), r#"{"event":"x"}"#);
        assert_eq!(t.join().unwrap(), "k\n");
    }

    #[test]
    fn a_free_port_and_a_foreign_service_are_nobody() {
        let server = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let port = server.local_addr().unwrap().port();
        let t = thread::spawn(move || {
            let (mut s, _) = server.accept().unwrap();
            let _ = s.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n");
        });
        assert!(matches!(greet(&run(port)), Greeting::Nobody));
        t.join().unwrap();
        assert!(matches!(greet(&run(port)), Greeting::Nobody));
    }
}
