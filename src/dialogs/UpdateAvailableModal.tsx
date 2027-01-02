import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { GithubLogoIcon } from "@phosphor-icons/react";
import { MessageModal } from "../components/MessageModal";
import { installAppUpdate } from "../lib/tauri";

export const SOURCEFORGE_URL = "https://sourceforge.net/projects/humidi-roblox-piano-autoplayer/";

const MODAL_WIDTH = 520;
const MODAL_HEIGHT = 224;

interface UpdateAvailableModalProps {
  currentVersion: string;
  latestVersion: string;
  releasesUrl: string;
  onDismiss: () => void;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function UpdateAvailableModal({
  currentVersion,
  latestVersion,
  releasesUrl,
  onDismiss,
}: UpdateAvailableModalProps) {
  const [installing, setInstalling] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function install() {
    if (installing) return;
    setInstalling(true);
    setFailure(null);
    installAppUpdate(latestVersion).catch((error: unknown) => {
      setFailure(reasonOf(error));
      setInstalling(false);
    });
  }

  const offer = `A newer version is available (current: ${currentVersion}, latest: ${latestVersion}). Update now and HuMidi downloads it, installs it and restarts, or get it yourself from GitHub or SourceForge.`;

  return (
    <MessageModal
      title="Update available"
      width={MODAL_WIDTH}
      height={MODAL_HEIGHT}
      onClose={installing ? undefined : onDismiss}
      body={failure ? `${offer} The update failed: ${failure}` : offer}
      buttons={[
        {
          label: installing ? "Updating..." : "Update",
          variant: "accent",
          disabled: installing,
          onClick: install,
        },
        {
          label: "GitHub",
          leadingIcon: GithubLogoIcon,
          disabled: installing,
          onClick: () => void openUrl(releasesUrl),
        },
        {
          label: "SourceForge",
          disabled: installing,
          onClick: () => void openUrl(SOURCEFORGE_URL),
        },
        {
          label: "Cancel",
          disabled: installing,
          onClick: onDismiss,
        },
      ]}
    />
  );
}
