import { invoke } from "@tauri-apps/api/core";

export interface CustomThemeColors {
  name: string;
  bg_primary: string;
  bg_surface: string;
  bg_input: string;
  text_primary: string;
  text_muted: string;
  border: string;
  accent: string;
  accent_play: string;
  accent_stop: string;
  pedal_color: string;
  accent_loaded: string;
  knob_color: string;
  viz_note_left: string;
  viz_note_right: string;
  viz_note_other: string;
  viz_progress_line: string;
  viz_measure_line: string;
  viz_key_white: string;
  viz_key_black: string;
  viz_key_pressed: string;
  image?: string;
  image_scale?: number;
  image_x?: number;
  image_y?: number;
  builtin: boolean;
}

export async function getThemesFile(): Promise<string> {
  return invoke("get_themes_file");
}

export async function setThemesDir(path: string): Promise<string> {
  return invoke("set_themes_dir", { path });
}

export async function getActiveThemeName(): Promise<string | null> {
  return invoke("get_active_theme_name");
}

export async function setActiveThemeName(name: string): Promise<void> {
  return invoke("set_active_theme_name", { name });
}

export async function getCustomThemes(): Promise<CustomThemeColors[]> {
  return invoke("get_custom_themes");
}

export async function saveCustomTheme(theme: CustomThemeColors): Promise<void> {
  return invoke("save_custom_theme", { theme });
}

export async function deleteCustomTheme(name: string): Promise<void> {
  return invoke("delete_custom_theme", { name });
}

export async function exportThemeFile(path: string, theme: CustomThemeColors): Promise<void> {
  return invoke("export_theme_file", { path, theme });
}

export async function readCoverImage(path: string): Promise<string> {
  return invoke("read_cover_image", { path });
}

export async function readImageDataUrl(path: string): Promise<string> {
  return invoke("read_image_data_url", { path });
}

export async function importThemeFile(path: string): Promise<CustomThemeColors> {
  return invoke("import_theme_file", { path });
}
