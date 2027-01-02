# dl-librescore (third party)

This folder holds an unmodified copy of the dl-librescore userscript by LibreScore, kept apart from HuMidi's own source.

- Project: https://github.com/LibreScore/dl-librescore
- File: https://github.com/LibreScore/dl-librescore/releases/latest/download/dl-librescore.user.js
- Version: 0.35.40
- SHA-256: `ff5f497a66515a201f822c309daf76a6daa78c702bc7300ef1dc569c14e8be6a`
- License: MIT, Copyright (c) 2024 LibreScore. The license text is in `LICENSE` next to the script and is reproduced on HuMidi's License page.
- Not an official MuseScore product.

HuMidi never edits `dl-librescore.user.js`. The script runs inside the "Find MIDI online" window (see `docs/managers/online_midi.md`) together with a small Greasemonkey compatibility layer that lives in HuMidi's own code.

Before the script is injected, HuMidi hashes the exact bytes of the file and compares them with `USERSCRIPT_SHA256` in `src-tauri/src/managers/online_midi.rs`. If the file is missing or the hash differs, the "Find MIDI online" window does not open and an error is shown.

To update:
1. Download the file from the release URL above over the existing one and keep `LICENSE`.
2. Review the new script, then compute its hash (`sha256sum third_party/dl-librescore/dl-librescore.user.js`, or `Get-FileHash -Algorithm SHA256` on Windows).
3. Put the hash in `USERSCRIPT_SHA256` and in the SHA-256 line above, and update the version here.
4. Run the tests: `test_the_bundled_script_matches_the_recorded_hash` fails until the constant matches the file.
