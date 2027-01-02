import { SlidersHorizontalIcon, type Icon } from "@phosphor-icons/react";
import averageImage from "../../assets/humanize/average.webp";
import noobImage from "../../assets/humanize/noob.webp";
import proImage from "../../assets/humanize/pro.webp";

export interface HumanizeTile {
  name: "Noob" | "Average" | "Pro" | "Custom";
  description: string;
  image?: string;
  icon?: Icon;
}

export const HUMANIZE_TILES: readonly HumanizeTile[] = [
  { name: "Noob", description: "Sloppy and uneven, with the odd wrong note.", image: noobImage },
  { name: "Average", description: "Natural, with small slips now and then.", image: averageImage },
  { name: "Pro", description: "Tight and steady, with no wrong notes.", image: proImage },
  { name: "Custom", description: "Set every humanization control yourself.", icon: SlidersHorizontalIcon },
];
