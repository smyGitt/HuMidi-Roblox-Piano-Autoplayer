const SIGN_AD_HOC: &str = "-";

fn bundle() -> serde_json::Value {
    let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    config["bundle"].clone()
}

#[test]
fn the_macos_app_is_signed_ad_hoc_so_apple_silicon_does_not_call_it_damaged() {
    assert_eq!(bundle()["macOS"]["signingIdentity"], SIGN_AD_HOC);
}

#[test]
fn the_macos_app_and_dmg_are_still_built() {
    let targets = bundle()["targets"].clone();
    for target in ["app", "dmg"] {
        assert!(targets.as_array().unwrap().iter().any(|t| t == target), "{target}");
    }
}

#[test]
fn the_package_description_is_the_app_description_not_the_template_one() {
    let line = include_str!("../Cargo.toml").lines().find(|l| l.starts_with("description")).unwrap();
    assert_eq!(line, "description = \"Piano MIDI autoplayer for Roblox\"");
}

fn windows(config: &str) -> Vec<serde_json::Value> {
    let config: serde_json::Value = serde_json::from_str(config).unwrap();
    config["app"]["windows"].as_array().unwrap().clone()
}

#[test]
fn the_linux_config_turns_the_window_transparency_off() {
    let linux = windows(include_str!("../tauri.linux.conf.json"));
    assert_eq!(linux.len(), 1);
    assert_eq!(linux[0]["transparent"], false);
}

#[test]
fn the_main_window_cannot_be_made_smaller_than_the_measured_window() {
    let main = windows(include_str!("../tauri.conf.json"));
    assert_eq!(main[0]["minWidth"], 796);
    assert_eq!(main[0]["minHeight"], 567);
}

#[test]
fn every_other_platform_keeps_the_window_transparent() {
    let main = windows(include_str!("../tauri.conf.json"));
    assert_eq!(main.len(), 1);
    assert_eq!(main[0]["transparent"], true);
}

#[test]
fn the_linux_window_has_the_same_title_and_size_as_the_main_one() {
    let main = windows(include_str!("../tauri.conf.json"));
    let linux = windows(include_str!("../tauri.linux.conf.json"));
    for key in ["title", "width", "height", "minWidth", "minHeight"] {
        assert_eq!(linux[0][key], main[0][key], "{key}");
    }
}

fn merged_window_transparency(target: tauri_utils::platform::Target) -> serde_json::Value {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let (merged, _) = tauri_utils::config::parse::read_from(target, root).unwrap();
    merged["app"]["windows"][0]["transparent"].clone()
}

#[test]
fn tauri_itself_merges_the_linux_config_so_only_linux_loses_transparency() {
    use tauri_utils::platform::Target;
    assert_eq!(merged_window_transparency(Target::Linux), false);
    assert_eq!(merged_window_transparency(Target::Windows), true);
    assert_eq!(merged_window_transparency(Target::MacOS), true);
}

const RULES_DESTINATION: &str = "/usr/lib/udev/rules.d/70-humidi-input.rules";
const MODULES_DESTINATION: &str = "/usr/lib/modules-load.d/humidi.conf";
const PACKAGE_FORMATS: [&str; 2] = ["deb", "rpm"];

fn linux_package(format: &str) -> serde_json::Value {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let (merged, _) = tauri_utils::config::parse::read_from(tauri_utils::platform::Target::Linux, root).unwrap();
    merged["bundle"]["linux"][format].clone()
}

fn packaged_file(relative: &str) -> String {
    std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join(relative)).unwrap()
}

#[test]
fn both_linux_packages_install_the_udev_rules_and_the_module_list() {
    for format in PACKAGE_FORMATS {
        let files = &linux_package(format)["files"];
        assert!(files[RULES_DESTINATION].is_string(), "{format} rules");
        assert!(files[MODULES_DESTINATION].is_string(), "{format} modules");
    }
}

#[test]
fn every_file_the_linux_packages_install_exists_and_is_the_same_for_both() {
    let deb = linux_package("deb");
    let rpm = linux_package("rpm");
    assert_eq!(deb["files"], rpm["files"]);
    for (_, source) in deb["files"].as_object().unwrap() {
        assert!(!packaged_file(source.as_str().unwrap()).is_empty(), "{source}");
    }
}

#[test]
fn the_rules_give_the_logged_in_user_the_uinput_device_and_the_keyboards() {
    let rules = packaged_file(linux_package("deb")["files"][RULES_DESTINATION].as_str().unwrap());
    let lines: Vec<&str> = rules.lines().filter(|l| !l.trim().is_empty()).collect();
    assert_eq!(lines.len(), 2, "{rules}");
    assert!(lines[0].contains("KERNEL==\"uinput\"") && lines[0].contains("TAG+=\"uaccess\""), "{}", lines[0]);
    assert!(
        lines[1].contains("SUBSYSTEM==\"input\"")
            && lines[1].contains("ENV{ID_INPUT_KEYBOARD}==\"1\"")
            && lines[1].contains("TAG+=\"uaccess\""),
        "{}",
        lines[1]
    );
}

#[test]
fn the_uinput_module_is_loaded_at_boot() {
    let modules = packaged_file(linux_package("rpm")["files"][MODULES_DESTINATION].as_str().unwrap());
    assert_eq!(modules.trim(), "uinput");
}

#[test]
fn the_install_script_loads_the_module_and_reloads_udev_without_ever_failing_the_install() {
    for format in PACKAGE_FORMATS {
        let script = packaged_file(linux_package(format)["postInstallScript"].as_str().unwrap());
        assert!(script.starts_with("#!/bin/sh
"), "{format}");
        assert!(script.contains("modprobe uinput"), "{format}");
        assert!(script.contains("udevadm control --reload-rules"), "{format}");
        assert!(script.contains("udevadm trigger"), "{format}");
        assert!(script.trim_end().ends_with("exit 0"), "{format}");
        assert!(script.lines().filter(|l| l.contains("modprobe") || l.contains("udevadm")).all(|l| l.contains("|| true")), "{format}");
    }
}

#[test]
fn the_remove_script_reloads_udev_without_ever_failing_the_removal() {
    for format in PACKAGE_FORMATS {
        let script = packaged_file(linux_package(format)["postRemoveScript"].as_str().unwrap());
        assert!(script.starts_with("#!/bin/sh
"), "{format}");
        assert!(script.contains("udevadm control --reload-rules"), "{format}");
        assert!(script.trim_end().ends_with("exit 0"), "{format}");
    }
}

#[test]
fn the_packaging_files_have_unix_line_endings_so_the_scripts_run() {
    let mut paths: Vec<String> = Vec::new();
    for format in PACKAGE_FORMATS {
        let package = linux_package(format);
        paths.extend(package["files"].as_object().unwrap().values().map(|v| v.as_str().unwrap().to_string()));
        paths.push(package["postInstallScript"].as_str().unwrap().to_string());
        paths.push(package["postRemoveScript"].as_str().unwrap().to_string());
    }
    for path in paths {
        assert!(!packaged_file(&path).contains('\r'), "{path}");
    }
}

#[test]
fn only_the_linux_config_carries_the_linux_packaging() {
    let main: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert!(main["bundle"]["linux"].is_null());
}

#[test]
fn git_checks_the_packaging_files_out_with_unix_line_endings_on_every_system() {
    let attributes = std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../.gitattributes")).unwrap();
    assert!(
        attributes.lines().any(|l| l.trim() == "src-tauri/packaging/linux/* text eol=lf"),
        "{attributes}"
    );
}

#[test]
fn the_program_that_gets_installed_is_called_humidi_with_no_tauri_in_its_name() {
    let manifest = include_str!("../Cargo.toml").replace("\r\n", "\n");
    assert!(
        manifest.contains("[[bin]]\nname = \"HuMidi\"\npath = \"src/main.rs\"\n"),
        "Cargo.toml needs a [[bin]] named HuMidi"
    );
}

#[test]
fn the_tauri_config_does_not_rename_the_program_a_second_time() {
    let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert!(config.get("mainBinaryName").is_none());
}

#[test]
fn nothing_the_linux_packages_install_still_names_the_program_with_tauri_in_it() {
    let linux: serde_json::Value = serde_json::from_str(include_str!("../tauri.linux.conf.json")).unwrap();
    assert!(!linux.to_string().contains("humidi-tauri"));
    let main: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert!(!main["bundle"].to_string().contains("humidi-tauri"));
}

const THIRD_PARTY_SOURCE_DIR: &str = "../third_party/dl-librescore/";
const THIRD_PARTY_BUNDLED_DIR: &str = "third_party/dl-librescore/";
const MODEL_RESOURCE: &str = "resources/pedal_bilstm.safetensors";

#[test]
fn the_bundle_keeps_the_pedal_model_and_ships_the_third_party_folder_apart_from_the_app_code() {
    let resources = bundle()["resources"].clone();
    assert_eq!(resources[MODEL_RESOURCE], MODEL_RESOURCE);
    assert_eq!(resources[THIRD_PARTY_SOURCE_DIR], THIRD_PARTY_BUNDLED_DIR);
}

#[test]
fn the_userscript_is_looked_up_where_the_bundle_puts_it() {
    assert_eq!(
        humidi_tauri_lib::managers::online_midi::USERSCRIPT_RESOURCE,
        format!("{THIRD_PARTY_BUNDLED_DIR}dl-librescore.user.js")
    );
}

#[test]
fn the_third_party_folder_holds_the_unmodified_script_and_its_mit_license() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join(THIRD_PARTY_SOURCE_DIR);
    let script = std::fs::read_to_string(root.join("dl-librescore.user.js")).unwrap();
    assert!(script.starts_with("// ==UserScript=="));
    assert!(script.contains("// @namespace    https://github.com/LibreScore/dl-librescore"));
    assert!(script.contains("// @license      MIT"));
    let license = std::fs::read_to_string(root.join("LICENSE")).unwrap();
    assert!(license.starts_with("MIT License"));
    assert!(license.contains("Copyright (c) 2024 LibreScore"));
}

#[test]
fn the_script_is_not_copied_into_the_app_source_or_the_frontend() {
    let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    assert!(!manifest.join("src").join("dl-librescore.user.js").exists());
    assert!(!manifest.join("resources").join("dl-librescore.user.js").exists());
    assert!(!manifest.join("../src").join("dl-librescore.user.js").exists());
    assert!(!manifest.join("../public").join("dl-librescore.user.js").exists());
}

const UPDATER_PUBLIC_KEY_LABEL: &str = "minisign public key";
const UPDATER_ENDPOINT: &str =
    "https://github.com/smyGitt/HuMidi-Roblox-Piano-Autoplayer/releases/latest/download/latest.json";
const RELEASE_WORKFLOW: &str = include_str!("../../.github/workflows/release.yml");
const SIGNING_KEY_SECRET: &str = "TAURI_SIGNING_PRIVATE_KEY";
const SIGNING_PASSWORD_SECRET: &str = "TAURI_SIGNING_PRIVATE_KEY_PASSWORD";

fn updater_plugin_config() -> serde_json::Value {
    let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    config["plugins"]["updater"].clone()
}

#[test]
fn the_updater_trusts_one_minisign_public_key() {
    use base64::Engine;
    let pubkey = updater_plugin_config()["pubkey"].as_str().unwrap().to_string();
    let decoded = base64::engine::general_purpose::STANDARD.decode(pubkey).unwrap();
    let text = String::from_utf8(decoded).unwrap();
    assert!(text.contains(UPDATER_PUBLIC_KEY_LABEL), "{text}");
    assert!(!text.contains("secret key"), "{text}");
}

#[test]
fn the_updater_reads_latest_json_from_the_latest_github_release_over_https_only() {
    let endpoints = updater_plugin_config()["endpoints"].clone();
    assert_eq!(endpoints, serde_json::json!([UPDATER_ENDPOINT]));
}

#[test]
fn the_base_bundle_config_does_not_demand_a_signing_key() {
    assert!(bundle()["createUpdaterArtifacts"].is_null());
}

#[test]
fn the_updater_config_file_turns_the_signed_artifacts_on() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tauri.updater.conf.json");
    let config: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    assert_eq!(config, serde_json::json!({ "bundle": { "createUpdaterArtifacts": true } }));
}

#[test]
fn tauri_does_not_merge_the_updater_config_file_into_ordinary_builds() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    for target in [
        tauri_utils::platform::Target::Windows,
        tauri_utils::platform::Target::MacOS,
        tauri_utils::platform::Target::Linux,
    ] {
        let (merged, _) = tauri_utils::config::parse::read_from(target, root).unwrap();
        assert!(merged["bundle"]["createUpdaterArtifacts"].is_null());
    }
}

#[test]
fn the_default_capability_grants_no_updater_permission() {
    let capability = include_str!("../capabilities/default.json");
    assert!(!capability.contains("updater"), "{capability}");
    assert!(!capability.contains("process"), "{capability}");
}

#[test]
fn only_the_release_workflow_gets_the_signing_secrets_and_only_once_each() {
    assert_eq!(RELEASE_WORKFLOW.matches(&format!("secrets.{SIGNING_KEY_SECRET} ")).count(), 1);
    assert_eq!(RELEASE_WORKFLOW.matches(&format!("secrets.{SIGNING_PASSWORD_SECRET} ")).count(), 1);
    for workflow in [
        include_str!("../../.github/workflows/build.yml"),
        include_str!("../../.github/workflows/ci.yml"),
        include_str!("../../.github/workflows/pages.yml"),
    ] {
        assert!(!workflow.contains(SIGNING_KEY_SECRET));
    }
}

#[test]
fn the_release_build_passes_the_updater_config_and_the_secrets_to_the_tauri_step() {
    let step_start = RELEASE_WORKFLOW.find("uses: tauri-apps/tauri-action@").unwrap();
    let step_end = RELEASE_WORKFLOW[step_start..].find("- name:").unwrap() + step_start;
    let step = &RELEASE_WORKFLOW[step_start..step_end];
    assert!(step.contains(&format!("secrets.{SIGNING_KEY_SECRET} ")), "{step}");
    assert!(step.contains(&format!("secrets.{SIGNING_PASSWORD_SECRET} ")), "{step}");
    assert!(step.contains("--config src-tauri/tauri.updater.conf.json"), "{step}");
}

#[test]
fn the_secrets_are_never_printed_and_the_build_job_stays_in_the_release_environment() {
    assert!(!RELEASE_WORKFLOW.contains("echo ${{ secrets."));
    assert!(!RELEASE_WORKFLOW.contains("echo \"${{ secrets."));
    let build_job = &RELEASE_WORKFLOW[RELEASE_WORKFLOW.find("\n  build:").unwrap()..];
    assert!(build_job[..build_job.find("runs-on").unwrap()].contains("environment: release"));
}

#[test]
fn every_action_in_the_release_workflow_is_pinned_to_a_commit() {
    for line in RELEASE_WORKFLOW.lines().filter(|l| l.contains("uses:") && !l.contains("uses: ./")) {
        let reference = line.split('@').nth(1).unwrap().trim();
        let sha = reference.split_whitespace().next().unwrap();
        assert!(sha.len() == 40 && sha.chars().all(|c| c.is_ascii_hexdigit()), "{line}");
    }
}
