export const STALE_PEDAL_TEXT =
  "Tempo or humanize changed after the pedal was generated. Your threshold edits are kept, and the pedal is generated again from them when the song loads.";

export function StalePedalNotice({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <p className="stale-pedal-notice" role="status">
      {STALE_PEDAL_TEXT}
    </p>
  );
}
