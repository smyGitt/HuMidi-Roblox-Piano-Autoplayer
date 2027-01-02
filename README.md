<div align="center">

# 【 HuMidi (Aarchfel's fork) 】

*A MIDI player, and a bridge from your MIDI keyboard to Roblox piano.*

*Also for people who want to sound like they practiced, without the inconvenience of practicing.*

</div>

<br/>

This started as an autoplayer. It still is one: load a `.mid`, press play, alt-tab, and watch your Roblox avatar perform Liszt while you eat instant noodles.

It now also works for people who can actually play. Plug in a MIDI keyboard and HuMidi turns what you play into **MIDI Connect** messages or **piano keystrokes** as you play it, velocity included. One group gets to show off. The other group gets to press play. We do not judge. (We judge a little.)

This is a fork of [HuMidi](https://github.com/smyGitt/HuMidi-Roblox-Piano-Autoplayer) by **smyGitt**, who built the engine this stands on. The original is very much alive. If you want the official thing, go there.

> [!IMPORTANT]
> **Read this before you embarrass yourself**
>
> - **Use at your own risk.** Some games and servers forbid autoplayers and input tools. You can be muted, kicked or banned. Check the rules first. Nobody here can get your account back.
> - **Do not claim you played it.** Using an autoplayer is fine where it is allowed. Saying "been practicing for 8 years" while the app does the work makes you a `CERTIFIED LARPER`.
> - The humanizer exists to make playback sound less robotic. It is not an alibi. Someone will ask you to play "just the intro again, but slower", and that is between you and God.

## For players with a MIDI keyboard

The **Live MIDI** page, separate from the autoplayer. This part is new and **has not been tested with a physical keyboard yet**, so reports are welcome.

- **Pick your controller**, or listen to all of them
- **Two outputs:** MIDI Connect (a velocity for every note) or piano keys (with optional `Alt` velocity keys)
- **Sustain pedal** support
- **Live visualizer** with the velocity of every note
- **Chord names** for what you are holding, and interval names for two notes
- **Velocity shaping:** presets, volume, minimum, maximum and curve
- **Echo** synced to a BPM you set, for your MIDI keyboard or your computer keyboard

Sending to the game is off every time the app opens. Turn it off before you chat, unless your chat message is supposed to be `asdfasdf`.

## For people who press play

- **Playlists** with folders, covers, queue, search, shuffle, loop and drag and drop
- **MIDI Connect output** with real velocity
- **A humanizer with worse posture:** drifting tempo, mistakes that favour fast and busy passages, velocity feel, uneven chord releases
- **Per-song settings**
- **Live delay**, synced to the beat
- **Sheet view** through MuseScore, with highlighting
- **Hands from MIDI tracks**, pedal from the file, and a velocity lane in the visualizer
- A darker, roomier interface

## What it does not do

- It does not record your playing or export `.mid` files.
- It does not teach you piano. The chord names are as close as it gets.

## Download

Get it from [Releases](https://github.com/Aarchfel/HuMidi-Roblox-Piano-Autoplayer/releases).

| System | File | State |
|---|---|---|
| Linux | `.AppImage`, `.deb`, `.rpm` | Developed and used on NixOS with KDE Plasma (Wayland) |
| Windows | `.exe` installer | **Experimental.** Built by CI, barely tested by a human |

Sheet view needs [MuseScore](https://musescore.org) installed. Auto focus and popups on Linux need KDE.

### Linux permissions

HuMidi types through `/dev/uinput`. On NixOS:

```nix
hardware.uinput.enable = true;
users.users.<you>.extraGroups = [ "uinput" ];
```

Hotkeys and computer keyboard echo also need to read the keyboard (the `input` group). That lets **every program running as you** read your keystrokes, so decide with your eyes open.

Black window on NVIDIA and Wayland? Try:

```bash
GDK_BACKEND=x11 WEBKIT_DISABLE_DMABUF_RENDERER=1 ./HuMidi*.AppImage
```

## Build it yourself

Install Node, Rust and the [Tauri prerequisites](https://tauri.app/start/prerequisites/), then:

```bash
npm ci
npm run tauri build
```

On NixOS, run `nix-shell` first. For an AppImage, run `build-appimage.sh` inside an Ubuntu container.

## Known quirks

- Playlists, humanizer and MIDI Connect have far more hours on Linux than on Windows.
- After MIDI Connect playback, Sober's text boxes can stop accepting letters. Restarting Sober fixes it.

## Credits

- [HuMidi](https://github.com/smyGitt/HuMidi-Roblox-Piano-Autoplayer) by smyGitt, the project this is forked from.
- [PedalAI](https://github.com/smyGitt/PedalAI) for sustain pedal generation. Read its notes on training data.
- MIDI Connect mode follows the protocol and key layout of [MIDI++](https://github.com/Zephkek/MIDIPlusPlus), which is GPL-3.
- MIDI files belong to whoever made them. Only play what you have the right to use.

## License

HuMidi (Aarchfel's fork)  
Copyright (C) 2026 smyGitt  
Copyright (C) 2026-2027 Aarchfel

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version. It is distributed WITHOUT ANY WARRANTY. See [LICENSE](LICENSE).

The original HuMidi code was released under the MIT License. See [LICENSE.MIT](LICENSE.MIT).
