import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Select } from "../../components/Field";
import { InfoTip } from "../../components/InfoTip";
import { Label } from "../../components/Label";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { liveSettings, setLiveSettings } from "../../lib/liveMidi";
import { isTauri, listMidiInputs } from "../../lib/tauri";
import type { PlaybackConfig } from "../playback/types";

interface MidiCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

export function MidiCard({ config, onChange }: MidiCardProps) {
  const { listen, send, device } = useSyncExternalStore(liveSettings.subscribe, liveSettings.get);
  const [devices, setDevices] = useState<string[]>([]);

  function refresh() {
    if (isTauri()) void listMidiInputs().then(setDevices).catch(() => setDevices([]));
  }
  useEffect(() => {
    refresh();
    // Picks up a keyboard plugged in while the page is open.
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, []);

  const missing = device !== "" && !devices.includes(device);
  return (
    <Card title="MIDI Keyboard">
      <div className="control-row">
        <ToggleSwitch checked={listen} onChange={(v) => setLiveSettings({ listen: v })} label="Listen to MIDI keyboard" />
        <InfoTip text="Shows what you play on a connected MIDI keyboard in the visualizer, with its velocity." />
      </div>
      <div className="control-row">
        <ToggleSwitch checked={send} disabled={!listen} onChange={(v) => setLiveSettings({ send: v })} label="Send to game" />
        <InfoTip text="Types what you play into whatever window is focused, Turn it off before chatting. It starts off each time HuMidi opens." />
      </div>
      <div className="control-row">
        <div className="control-row__label">
          <Label>Input device</Label>
        </div>
        <Select value={device} onChange={(e) => setLiveSettings({ device: e.target.value })}>
          <option value="">All devices</option>
          {devices.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          {missing && <option value={device}>{device} (not connected)</option>}
        </Select>
        <Button size="sm" onClick={refresh}>
          Refresh
        </Button>
      </div>
      <p>{devices.length === 0 ? "No MIDI keyboard found." : `${devices.length} MIDI input(s) found.`}</p>
      <div className="control-row">
        <div className="control-row__label">
          <Label>Output</Label>
        </div>
        <Select aria-label="Output" value={config.midi_connect ? "connect" : "keys"} onChange={(e) => onChange({ midi_connect: e.target.value === "connect" })}>
          <option value="keys">Piano keys</option>
          <option value="connect">MIDI Connect</option>
        </Select>
        <InfoTip text="MIDI Connect gives every note its own velocity, but the piano in the game has to support it." />
      </div>
      {!config.midi_connect && (
        <div className="control-row">
          <ToggleSwitch checked={config.velocity_keys} onChange={(v) => onChange({ velocity_keys: v })} label="Velocity Keys (Alt)" />
        </div>
      )}
    </Card>
  );
}
