import { Card } from "../../components/Card";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import type { PlaybackConfig } from "./types";
import { Button } from "../../components/Button";
import { NumberInput } from "../../components/Field";
import { InfoTip } from "../../components/InfoTip";

interface OptionsCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
  onReset: () => void;
}

export function OptionsCard({ config, onChange, onReset }: OptionsCardProps) {
  return (
    <Card
      title="OPTIONS"
      titleButtons={
        <Button variant="icon" subtle danger onClick={onReset} title="Reset">
          <ArrowCounterClockwiseIcon weight="fill" />
        </Button>
      }
      className="options-card"
    >
      <div className="control-row">
        <ToggleSwitch
          checked={config.use_88_key_layout}
          onChange={(v) => onChange({ use_88_key_layout: v })}
          label="88-Key Layout"
        />
        <InfoTip text="Adds Ctrl key combos for the notes below C2 and above C7. Turn it on only if the in-game piano supports 88 keys." />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.midi_connect}
          onChange={(v) => onChange({ midi_connect: v })}
          label="MIDI Connect Output"
        />
        <InfoTip text="Sends every note with its exact velocity as numpad key sequences instead of piano keys. Needs an in-game piano with MIDI Connect support, and NumLock on." />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.velocity_keys}
          onChange={(v) => onChange({ velocity_keys: v })}
          label="Velocity Keys (Alt)"
        />
        <InfoTip text="Taps Alt plus a key before notes to set the loudness level. Only for pianos that support it, and not used with MIDI Connect Output." />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.auto_focus_sober}
          onChange={(v) => onChange({ auto_focus_sober: v })}
          label="Auto Focus Game Window"
        />
        <InfoTip text="Brings the game to the front when playback starts or resumes: Roblox on Windows, Sober on KDE. On KDE it also refreshes Sober's focus after playback stops to help text boxes work again." />
      </div>
      <div className="control-row">
        <ToggleSwitch checked={config.countdown} onChange={(v) => onChange({ countdown: v })} label="Countdown" />
        <InfoTip text="Waits 1 to 10 seconds before the first note so you can get ready in the game." />
        {config.countdown && (
          <>
            <NumberInput
              aria-label="Countdown seconds"
              min={1}
              max={10}
              value={config.countdown_seconds}
              onChange={(e) =>
                onChange({ countdown_seconds: Math.min(10, Math.max(1, Math.round(Number(e.target.value)) || 1)) })
              }
            />
            <span className="control-row__suffix">s</span>
          </>
        )}
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.release_pedal_on_start}
          onChange={(v) => onChange({ release_pedal_on_start: v })}
          label="Release Spacebar at Start"
        />
        <InfoTip text="Releases the sustain pedal (Space) once before the first note, in case it was left held." />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.debug_mode}
          onChange={(v) => onChange({ debug_mode: v })}
          label="Debug Output"
        />
        <InfoTip text="Writes extra detail about playback to the log file. Takes effect from the next Play." />
      </div>
    </Card>
  );
}
