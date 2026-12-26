//! The sidecar as a process: started by this FORGE, or by an earlier one whose window is gone. A child
//! can be waited for, any other process is only known by its id.

use std::process::Child;
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

#[cfg(windows)]
use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, WAIT_TIMEOUT};
#[cfg(windows)]
use windows_sys::Win32::System::Threading::{
    GetExitCodeProcess, OpenProcess, TerminateProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
};

pub struct Proc {
    pid: u32,
    child: Mutex<Option<Child>>,
    /// Holding the handle keeps Windows from giving the id to another process.
    #[cfg(windows)]
    handle: Option<Handle>,
}

#[cfg(windows)]
struct Handle(HANDLE);

// SAFETY: a process handle is a kernel object handle, usable from any thread and closed once in Drop.
#[cfg(windows)]
unsafe impl Send for Handle {}
#[cfg(windows)]
unsafe impl Sync for Handle {}

#[cfg(windows)]
impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: closing the handle we own exactly once.
        unsafe {
            CloseHandle(self.0);
        }
    }
}

impl Proc {
    pub fn owned(child: Child) -> Proc {
        Proc {
            pid: child.id(),
            child: Mutex::new(Some(child)),
            #[cfg(windows)]
            handle: None,
        }
    }

    /// None: no such process, or not ours to end.
    pub fn by_id(pid: u32) -> Option<Proc> {
        if pid == 0 || pid > i32::MAX as u32 {
            return None;
        }
        #[cfg(windows)]
        let handle = {
            // SAFETY: the handle is checked and owned by Handle.
            let h = unsafe { OpenProcess(PROCESS_SYNCHRONIZE | PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
            if h.is_null() {
                return None;
            }
            Some(Handle(h))
        };
        let proc = Proc {
            pid,
            child: Mutex::new(None),
            #[cfg(windows)]
            handle,
        };
        proc.alive().then_some(proc)
    }

    pub fn pid(&self) -> u32 {
        self.pid
    }

    pub fn alive(&self) -> bool {
        if let Some(c) = self.child.lock().unwrap().as_mut() {
            return matches!(c.try_wait(), Ok(None));
        }
        #[cfg(windows)]
        // SAFETY: the handle is valid until Drop.
        return self.handle.as_ref().is_some_and(|h| unsafe { WaitForSingleObject(h.0, 0) } == WAIT_TIMEOUT);
        #[cfg(unix)]
        // SAFETY: signal 0 only checks whether the process exists.
        return unsafe { libc::kill(self.pid as libc::pid_t, 0) } == 0;
    }

    /// True once the process is gone.
    pub fn wait(&self, grace: Duration) -> bool {
        let deadline = Instant::now() + grace;
        while self.alive() {
            if Instant::now() >= deadline {
                return false;
            }
            thread::sleep(Duration::from_millis(50));
        }
        true
    }

    /// Of an ended process. On macOS and Linux only known for one this FORGE started.
    pub fn exit_code(&self) -> Option<i32> {
        #[cfg(windows)]
        if let Some(h) = self.handle.as_ref().filter(|_| !self.alive()) {
            let mut code = 0u32;
            // SAFETY: the handle is valid until Drop and may be queried.
            return (unsafe { GetExitCodeProcess(h.0, &mut code) } != 0).then_some(code as i32);
        }
        self.child.lock().unwrap().as_mut().and_then(|c| c.try_wait().ok().flatten()).and_then(|s| s.code())
    }

    pub fn kill(&self) {
        if let Some(c) = self.child.lock().unwrap().as_mut() {
            let _ = c.kill();
            let _ = c.wait();
            return;
        }
        #[cfg(windows)]
        if let Some(h) = &self.handle {
            // SAFETY: the handle is valid until Drop and has the right to terminate.
            unsafe {
                TerminateProcess(h.0, 1);
            }
        }
        #[cfg(unix)]
        // SAFETY: a plain signal to a process id checked in by_id.
        unsafe {
            libc::kill(self.pid as libc::pid_t, libc::SIGKILL);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Proc;
    use std::process::{Command, Stdio};
    use std::time::Duration;

    #[test]
    fn a_process_known_by_its_id_can_be_watched_and_ended() {
        let mut cmd = if cfg!(windows) { Command::new("ping") } else { Command::new("sleep") };
        cmd.args(if cfg!(windows) { &["-n", "30", "127.0.0.1"][..] } else { &["30"][..] });
        let owned = Proc::owned(cmd.stdout(Stdio::null()).spawn().expect("starts"));
        let other = Proc::by_id(owned.pid()).expect("found");
        assert!(other.alive() && owned.alive());
        assert!(!other.wait(Duration::from_millis(100)));
        other.kill();
        assert!(owned.wait(Duration::from_secs(5)));
        assert!(Proc::by_id(0).is_none());
    }
}
