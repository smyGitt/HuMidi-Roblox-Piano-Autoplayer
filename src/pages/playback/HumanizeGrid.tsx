import { HUMANIZE_PRESETS, type HumanizePresetName } from "./humanizePresets";
import { HUMANIZE_TILES } from "./humanizeTiles";
import { TileGrid, type TileGridTile } from "./TileGrid";

interface HumanizeGridProps {
  active: string;
  onSelect: (name: HumanizePresetName) => void;
  onCustom: () => void;
}

const OFF: HumanizePresetName = "Off";

function isPresetTile(name: string): name is HumanizePresetName {
  return HUMANIZE_PRESETS.some((preset) => preset === name);
}

export function HumanizeGrid({ active, onSelect, onCustom }: HumanizeGridProps) {
  const customActive = active !== OFF && !isPresetTile(active);

  const tiles: TileGridTile[] = HUMANIZE_TILES.map((tile) => {
    const custom = tile.name === "Custom";
    const pressed = custom ? customActive : active === tile.name;
    return {
      key: tile.name,
      label: tile.name,
      description: tile.description,
      image: tile.image,
      icon: tile.icon,
      pressed,
      onSelect: () => {
        if (custom) onCustom();
        else if (isPresetTile(tile.name)) onSelect(pressed ? OFF : tile.name);
      },
    };
  });

  return (
    <div className="humanize-grid-wrap">
      <TileGrid ariaLabel="Humanization" tiles={tiles} />
    </div>
  );
}
