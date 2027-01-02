//! Everything the frontend can call through `invoke`, one file per concern.
//! Items are re-exported here so callers can keep writing `commands::name`.

mod blocking;
pub mod compile;
pub mod desktop;
pub mod hotkeys;
pub mod library;
pub mod logs;
pub mod midi;
pub mod pedal;
pub mod playback;
pub mod playlist;
pub mod save_library;
pub mod save_resume;
pub mod save_write;
pub mod settings;
pub mod sheet;
pub mod themes;

use blocking::run_blocking;
pub use compile::*;
pub use desktop::*;
pub use hotkeys::*;
pub use library::*;
pub use logs::*;
pub use midi::*;
pub use pedal::*;
pub use playback::*;
pub use save_library::*;
pub use save_resume::*;
pub use save_write::*;
pub use settings::*;
pub use sheet::*;
pub use themes::*;

#[cfg(test)]
mod tests;
