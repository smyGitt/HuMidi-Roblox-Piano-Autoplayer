use std::process::Command;

use serde::Serialize;

use super::keyboard_driver::{check_macos_accessibility, Platform};

pub const ACCESSIBILITY_SETTINGS_URL: &str =
    "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";
const OPEN_PROGRAM: &str = "open";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AccessibilityStatus {
    Granted,
    Denied,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenInvocation {
    pub program: &'static str,
    pub args: Vec<&'static str>,
}

pub fn accessibility_status(
    platform: Platform,
    mut is_trusted: impl FnMut() -> bool,
) -> AccessibilityStatus {
    if platform == Platform::MacOs && !is_trusted() {
        return AccessibilityStatus::Denied;
    }
    AccessibilityStatus::Granted
}

pub fn settings_invocation(platform: Platform) -> Option<OpenInvocation> {
    (platform == Platform::MacOs).then(|| OpenInvocation {
        program: OPEN_PROGRAM,
        args: vec![ACCESSIBILITY_SETTINGS_URL],
    })
}

pub fn open_settings(
    platform: Platform,
    run: impl FnOnce(&OpenInvocation) -> Result<(), String>,
) -> Result<(), String> {
    match settings_invocation(platform) {
        Some(invocation) => run(&invocation),
        None => Ok(()),
    }
}

pub fn run_invocation(invocation: &OpenInvocation) -> Result<(), String> {
    let status = Command::new(invocation.program)
        .args(&invocation.args)
        .status()
        .map_err(|e| format!("Could not start {}: {e}", invocation.program))?;
    if status.success() {
        Ok(())
    } else {
        Err(format!("{} exited with {status}", invocation.program))
    }
}

pub fn current_status() -> AccessibilityStatus {
    accessibility_status(Platform::current(), check_macos_accessibility)
}

pub fn prompt_status() -> AccessibilityStatus {
    accessibility_status(Platform::current(), prompt_for_trust)
}

pub fn open_settings_now() -> Result<(), String> {
    open_settings(Platform::current(), run_invocation)
}

#[cfg(target_os = "macos")]
fn prompt_for_trust() -> bool {
    use std::ffi::c_void;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        static kAXTrustedCheckOptionPrompt: *const c_void;
        fn AXIsProcessTrustedWithOptions(options: *const c_void) -> bool;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFBooleanTrue: *const c_void;
        static kCFTypeDictionaryKeyCallBacks: c_void;
        static kCFTypeDictionaryValueCallBacks: c_void;
        fn CFDictionaryCreate(
            allocator: *const c_void,
            keys: *const *const c_void,
            values: *const *const c_void,
            count: isize,
            key_callbacks: *const c_void,
            value_callbacks: *const c_void,
        ) -> *const c_void;
        fn CFRelease(object: *const c_void);
    }

    unsafe {
        let keys = [kAXTrustedCheckOptionPrompt];
        let values = [kCFBooleanTrue];
        let options = CFDictionaryCreate(
            std::ptr::null(),
            keys.as_ptr(),
            values.as_ptr(),
            keys.len() as isize,
            std::ptr::addr_of!(kCFTypeDictionaryKeyCallBacks),
            std::ptr::addr_of!(kCFTypeDictionaryValueCallBacks),
        );
        let trusted = AXIsProcessTrustedWithOptions(options);
        CFRelease(options);
        trusted
    }
}

#[cfg(not(target_os = "macos"))]
fn prompt_for_trust() -> bool {
    true
}

#[cfg(test)]
mod tests;
