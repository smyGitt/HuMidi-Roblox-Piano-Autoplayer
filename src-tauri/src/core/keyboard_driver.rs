use std::error::Error;
use std::fmt;

use enigo::{Direction, Enigo, Keyboard, Settings};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Key {
    Char(char),
    Space,
    Ctrl,
    Shift,
    Alt,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Platform {
    Windows,
    MacOs,
    Linux,
    Other,
}

impl Platform {
    pub fn current() -> Self {
        platform_from_os_str(std::env::consts::OS)
    }
}

fn platform_from_os_str(os: &str) -> Platform {
    match os {
        "windows" => Platform::Windows,
        "macos" => Platform::MacOs,
        "linux" => Platform::Linux,
        _ => Platform::Other,
    }
}

const MAC_DIGIT_VK: [(char, u32); 10] = [
    ('1', 0x12),
    ('2', 0x13),
    ('3', 0x14),
    ('4', 0x15),
    ('5', 0x17),
    ('6', 0x16),
    ('7', 0x1A),
    ('8', 0x1C),
    ('9', 0x19),
    ('0', 0x1D),
];

fn mac_digit_vk(ch: char) -> Option<u32> {
    MAC_DIGIT_VK
        .iter()
        .find(|&&(c, _)| c == ch)
        .map(|&(_, vk)| vk)
}

const MAC_LETTER_VK: [(char, u32); 26] = [
    ('a', 0x00),
    ('s', 0x01),
    ('d', 0x02),
    ('f', 0x03),
    ('h', 0x04),
    ('g', 0x05),
    ('z', 0x06),
    ('x', 0x07),
    ('c', 0x08),
    ('v', 0x09),
    ('b', 0x0B),
    ('q', 0x0C),
    ('w', 0x0D),
    ('e', 0x0E),
    ('r', 0x0F),
    ('y', 0x10),
    ('t', 0x11),
    ('o', 0x1F),
    ('u', 0x20),
    ('i', 0x22),
    ('p', 0x23),
    ('l', 0x25),
    ('j', 0x26),
    ('k', 0x28),
    ('n', 0x2D),
    ('m', 0x2E),
];

fn mac_letter_vk(ch: char) -> Option<u32> {
    MAC_LETTER_VK
        .iter()
        .find(|&&(c, _)| c == ch)
        .map(|&(_, vk)| vk)
}

pub fn resolve_enigo_key(key: Key, platform: Platform) -> enigo::Key {
    match key {
        Key::Space => enigo::Key::Space,
        Key::Ctrl => enigo::Key::Control,
        Key::Shift => enigo::Key::Shift,
        Key::Alt => enigo::Key::Alt,
        Key::Char(c) => {
            if platform == Platform::MacOs {
                if let Some(vk) = mac_digit_vk(c).or_else(|| mac_letter_vk(c)) {
                    return enigo::Key::Other(vk);
                }
            }
            enigo::Key::Unicode(c)
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KeyActionError(pub String);

impl fmt::Display for KeyActionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl Error for KeyActionError {}

pub type KeyActionResult = Result<(), KeyActionError>;

pub trait KeyboardDriver {
    fn press(&mut self, key: Key) -> KeyActionResult;
    fn release(&mut self, key: Key) -> KeyActionResult;
}

impl KeyboardDriver for Box<dyn KeyboardDriver + Send> {
    fn press(&mut self, key: Key) -> KeyActionResult {
        (**self).press(key)
    }

    fn release(&mut self, key: Key) -> KeyActionResult {
        (**self).release(key)
    }
}

pub struct PressedGuard<'a> {
    driver: &'a mut dyn KeyboardDriver,
    modifiers: Vec<Key>,
}

impl<'a> PressedGuard<'a> {
    pub fn press(&mut self, key: Key) -> KeyActionResult {
        self.driver.press(key)
    }

    pub fn release(&mut self, key: Key) -> KeyActionResult {
        self.driver.release(key)
    }
}

impl<'a> Drop for PressedGuard<'a> {
    fn drop(&mut self) {
        for &m in self.modifiers.iter().rev() {
            let _ = self.driver.release(m);
        }
    }
}

pub fn pressed<'a>(driver: &'a mut dyn KeyboardDriver, modifiers: &[Key]) -> PressedGuard<'a> {
    for &m in modifiers {
        let _ = driver.press(m);
    }
    PressedGuard {
        driver,
        modifiers: modifiers.to_vec(),
    }
}

#[derive(Debug)]
pub enum BuildDriverError {
    MacosAccessibilityDenied,
    Enigo(enigo::NewConError),
}

impl fmt::Display for BuildDriverError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            BuildDriverError::MacosAccessibilityDenied => write!(
                f,
                "macOS Accessibility permission is required for key injection.\n\
                 Open System Settings > Privacy & Security > Accessibility, \
                 enable this application, then restart HuMidi."
            ),
            BuildDriverError::Enigo(e) => write!(f, "{e}"),
        }
    }
}

impl Error for BuildDriverError {}

fn check_platform_permission(
    platform: Platform,
    mut permission_check: impl FnMut() -> bool,
) -> Result<(), BuildDriverError> {
    if platform == Platform::MacOs && !permission_check() {
        return Err(BuildDriverError::MacosAccessibilityDenied);
    }
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn check_macos_accessibility() -> bool {
    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
    }
    unsafe { AXIsProcessTrusted() }
}

#[cfg(not(target_os = "macos"))]
pub fn check_macos_accessibility() -> bool {
    true
}

#[cfg(target_os = "macos")]
fn run_on_main_sync<F: FnOnce() -> R + Send, R: Send>(f: F) -> R {
    use std::ffi::c_void;

    #[link(name = "System")]
    extern "C" {
        static _dispatch_main_q: c_void;
        fn dispatch_sync_f(
            queue: *const c_void,
            context: *mut c_void,
            work: extern "C" fn(*mut c_void),
        );
        fn pthread_main_np() -> i32;
    }

    struct Job<F, R> {
        work: Option<F>,
        output: Option<R>,
    }

    extern "C" fn trampoline<F: FnOnce() -> R, R>(context: *mut c_void) {
        let job = unsafe { &mut *(context as *mut Job<F, R>) };
        if let Some(work) = job.work.take() {
            job.output = Some(work());
        }
    }

    if unsafe { pthread_main_np() } != 0 {
        return f();
    }

    let mut job = Job {
        work: Some(f),
        output: None,
    };
    unsafe {
        dispatch_sync_f(
            std::ptr::addr_of!(_dispatch_main_q),
            &mut job as *mut Job<F, R> as *mut c_void,
            trampoline::<F, R>,
        );
    }
    match job.output {
        Some(output) => output,
        None => unreachable!("dispatch_sync_f returns only after the job has run"),
    }
}

// Thanks to Lancy for helping troubleshoot the Mac issues behind this main-thread keystroke fix.
#[cfg(target_os = "macos")]
fn on_input_thread<R: Send>(f: impl FnOnce() -> R + Send) -> R {
    run_on_main_sync(f)
}

#[cfg(not(target_os = "macos"))]
fn on_input_thread<R>(f: impl FnOnce() -> R) -> R {
    f()
}

pub struct EnigoDriver {
    enigo: Enigo,
    platform: Platform,
}

impl EnigoDriver {
    pub fn new() -> Result<Self, BuildDriverError> {
        let platform = Platform::current();
        check_platform_permission(platform, check_macos_accessibility)?;
        let settings = Settings {
            open_prompt_to_get_permissions: false,
            ..Settings::default()
        };
        let enigo = Enigo::new(&settings).map_err(BuildDriverError::Enigo)?;
        Ok(EnigoDriver { enigo, platform })
    }
}

impl KeyboardDriver for EnigoDriver {
    fn press(&mut self, key: Key) -> KeyActionResult {
        let resolved = resolve_enigo_key(key, self.platform);
        let enigo = &mut self.enigo;
        on_input_thread(|| enigo.key(resolved, Direction::Press))
            .map_err(|e| KeyActionError(e.to_string()))
    }

    fn release(&mut self, key: Key) -> KeyActionResult {
        let resolved = resolve_enigo_key(key, self.platform);
        let enigo = &mut self.enigo;
        on_input_thread(|| enigo.key(resolved, Direction::Release))
            .map_err(|e| KeyActionError(e.to_string()))
    }
}

#[cfg(test)]
mod tests;
