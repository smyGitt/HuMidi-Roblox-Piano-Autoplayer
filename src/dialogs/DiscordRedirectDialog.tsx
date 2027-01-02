import { openUrl } from "@tauri-apps/plugin-opener";
import { DiscordLogoIcon } from "@phosphor-icons/react";
import { MessageModal } from "../components/MessageModal";

export const DISCORD_URL = "https://discord.gg/bRaXP9gYZN";

const MODAL_WIDTH = 420;
const MODAL_HEIGHT = 224;

interface DiscordRedirectDialogProps {
  onClose: () => void;
}

export function DiscordRedirectDialog({ onClose }: DiscordRedirectDialogProps) {
  return (
    <MessageModal
      title="Open Discord"
      width={MODAL_WIDTH}
      height={MODAL_HEIGHT}
      onClose={onClose}
      body="This will redirect you to your web browser or the Discord app to join the HuMidi community. Continue?"
      buttons={[
        {
          label: "Continue",
          variant: "accent",
          leadingIcon: DiscordLogoIcon,
          onClick: () => {
            void openUrl(DISCORD_URL);
            onClose();
          },
        },
        { label: "Cancel", onClick: onClose },
      ]}
    />
  );
}
