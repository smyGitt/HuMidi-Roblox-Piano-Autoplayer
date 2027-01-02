import type { Icon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";

export interface TileGridTile {
  key: string;
  label: string;
  description: string;
  pressed: boolean;
  onSelect: () => void;
  image?: string;
  icon?: Icon;
  iconWeight?: "fill" | "regular";
}

interface TileGridProps {
  ariaLabel: string;
  tiles: readonly TileGridTile[];
  line?: boolean;
}

const TILES_PER_PAIR = 2;
const DEFAULT_ICON_WEIGHT = "fill";

function pairsOf(tiles: readonly TileGridTile[]): TileGridTile[][] {
  const pairs: TileGridTile[][] = [];
  for (let index = 0; index < tiles.length; index += TILES_PER_PAIR) {
    pairs.push(tiles.slice(index, index + TILES_PER_PAIR));
  }
  return pairs;
}

function TileButton({ tile }: { tile: TileGridTile }) {
  return (
    <Button
      tile
      active={tile.pressed}
      className={`humanize-grid__tile${tile.image ? " humanize-grid__tile--image" : ""}`}
      aria-pressed={tile.pressed}
      onClick={tile.onSelect}
    >
      {tile.image && (
        <span className="humanize-grid__bg" aria-hidden="true" style={{ backgroundImage: `url(${tile.image})` }} />
      )}
      {tile.icon && (
        <span className="humanize-grid__icon" aria-hidden="true">
          <tile.icon weight={tile.iconWeight ?? DEFAULT_ICON_WEIGHT} />
        </span>
      )}
      <span className="humanize-grid__label">{tile.label}</span>
      <span className="humanize-grid__desc">{tile.description}</span>
    </Button>
  );
}

export function TileGrid({ ariaLabel, tiles, line = false }: TileGridProps) {
  if (line) {
    return (
      <div className="humanize-grid humanize-grid--line" role="group" aria-label={ariaLabel}>
        <div className="humanize-grid__line">
          {tiles.map((tile) => (
            <TileButton key={tile.key} tile={tile} />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="humanize-grid" role="group" aria-label={ariaLabel}>
      <div className="humanize-grid__tiles">
        {pairsOf(tiles).map((pair) => (
          <div key={pair[0].key} className="humanize-grid__pair">
            {pair.map((tile) => (
              <TileButton key={tile.key} tile={tile} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
