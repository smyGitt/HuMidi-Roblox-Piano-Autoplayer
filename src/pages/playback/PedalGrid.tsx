import { PEDAL_TILES } from "./pedalTiles";
import { TileGrid, type TileGridTile } from "./TileGrid";
import { NO_PEDAL_STYLE } from "./types";

interface PedalGridProps {
  style: string;
  onSelect: (style: string) => void;
}

export function PedalGrid({ style, onSelect }: PedalGridProps) {
  const tiles: TileGridTile[] = PEDAL_TILES.map((tile) => ({
    key: tile.name,
    label: tile.name,
    description: tile.description,
    image: tile.image,
    pressed: style === tile.style,
    onSelect: () => onSelect(style === tile.style ? NO_PEDAL_STYLE : tile.style),
  }));

  return <TileGrid ariaLabel="Pedal" tiles={tiles} line />;
}
