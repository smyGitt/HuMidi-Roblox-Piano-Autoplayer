import adaptiveImage from "../../assets/pedal/adaptive-tile.png";
import pedalAiImage from "../../assets/pedal/pedalai-tile.png";

export interface PedalModeTile {
  name: "PedalAI" | "Adaptive";
  style: string;
  description: string;
  image: string;
}

export const PEDAL_AI_STYLE = "ai";

export const PEDAL_TILES: readonly PedalModeTile[] = [
  { name: "PedalAI", style: PEDAL_AI_STYLE, description: "AI places the pedal.", image: pedalAiImage },
  { name: "Adaptive", style: "hybrid", description: "Follows the music.", image: adaptiveImage },
];
