//! What Windows needs that Linux gets from KWin and evdev: bringing the Roblox
//! window forward, and reading the keys the player really pressed.

use std::sync::mpsc;
use std::sync::OnceLock;

use windows_sys::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, EnumWindows, GetMessageW, GetWindowThreadProcessId, IsIconic,
    IsWindowVisible, SetForegroundWindow, SetWindowsHookExW, ShowWindow, KBDLLHOOKSTRUCT,
    LLKHF_INJECTED, MSG, SW_RESTORE, WH_KEYBOARD_LL, WM_KEYDOWN, WM_SYSKEYDOWN,
};

use crate::managers::hotkey_manager::{Modifier, RawKey};

const ROBLOX_EXE: &str = "robloxplayerbeta.exe";

fn process_of(window: HWND) -> Option<String> {
    let mut pid = 0;
    // SAFETY: `pid` outlives the call; the handle is checked and closed.
    unsafe {
        GetWindowThreadProcessId(window, &mut pid);
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let mut path = [0u16; 1024];
        let mut length = path.len() as u32;
        let found = QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut length) != 0;
        CloseHandle(process);
        found.then(|| String::from_utf16_lossy(&path[..length as usize]))
    }
}

unsafe extern "system" fn find_roblox(window: HWND, found: LPARAM) -> i32 {
    // SAFETY: `found` is the `*mut HWND` passed to `EnumWindows` below.
    unsafe {
        let is_roblox = IsWindowVisible(window) != 0
            && process_of(window).is_some_and(|path| path.to_lowercase().ends_with(ROBLOX_EXE));
        if is_roblox {
            *(found as *mut HWND) = window;
            return 0;
        }
    }
    1
}

/// Windows lets this through while HuMidi is the window in use, which is the
/// case when Play was clicked. Nothing happens if Roblox is not running.
pub fn focus_roblox() -> Result<(), String> {
    let mut window: HWND = std::ptr::null_mut();
    // SAFETY: the callback only writes through the pointer during this call.
    unsafe {
        EnumWindows(Some(find_roblox), std::ptr::addr_of_mut!(window) as LPARAM);
        if window.is_null() {
            return Ok(());
        }
        if IsIconic(window) != 0 {
            ShowWindow(window, SW_RESTORE);
        }
        SetForegroundWindow(window);
    }
    Ok(())
}

fn raw_key(vk: u32) -> Option<RawKey> {
    Some(match vk {
        0x30..=0x39 | 0x41..=0x5A => RawKey::Char((vk as u8 as char).to_ascii_lowercase()),
        0x10 | 0xA0 | 0xA1 => RawKey::Mod(Modifier::Shift),
        0x11 | 0xA2 | 0xA3 => RawKey::Mod(Modifier::Ctrl),
        0x12 | 0xA4 | 0xA5 => RawKey::Mod(Modifier::Alt),
        0x5B | 0x5C => RawKey::Mod(Modifier::Cmd),
        0x0D => RawKey::Named("Enter"),
        0x1B => RawKey::Named("Escape"),
        // "/" on US layouts.
        0xBF => RawKey::Char('/'),
        _ => return None,
    })
}

static KEYS: OnceLock<mpsc::Sender<(RawKey, bool)>> = OnceLock::new();

unsafe extern "system" fn on_key(code: i32, message: WPARAM, data: LPARAM) -> LRESULT {
    if code >= 0 {
        // SAFETY: for a keyboard hook, `data` points to a `KBDLLHOOKSTRUCT`.
        let event = unsafe { &*(data as *const KBDLLHOOKSTRUCT) };
        // Injected keys include everything HuMidi types, so an echo cannot echo itself.
        if event.flags & LLKHF_INJECTED == 0 {
            if let (Some(key), Some(sender)) = (raw_key(event.vkCode), KEYS.get()) {
                let pressed = matches!(message as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
                // The hook delays every key on the system, so only hand over.
                let _ = sender.send((key, pressed));
            }
        }
    }
    // SAFETY: passes the event on unchanged.
    unsafe { CallNextHookEx(std::ptr::null_mut(), code, message, data) }
}

/// Starts reporting physical key presses. Only the first call does anything.
pub fn watch_typing(report: impl Fn(RawKey, bool) + Send + 'static) {
    let (sender, keys) = mpsc::channel();
    if KEYS.set(sender).is_err() {
        return;
    }
    std::thread::spawn(move || {
        for (key, pressed) in keys {
            report(key, pressed);
        }
    });
    std::thread::spawn(|| {
        // SAFETY: a low level hook is served by this thread's message loop.
        unsafe {
            if SetWindowsHookExW(WH_KEYBOARD_LL, Some(on_key), std::ptr::null_mut(), 0).is_null() {
                return;
            }
            let mut message: MSG = std::mem::zeroed();
            while GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) > 0 {}
        }
    });
}
