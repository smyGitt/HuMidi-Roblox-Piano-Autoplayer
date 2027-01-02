import { useEffect, useState } from "react";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { onToast } from "../lib/toast";

const SHOWN_MS = 4000;
const MAX_SHOWN = 3;

/** Short error popups, low in the middle of the window. */
export function Toasts() {
  const [messages, setMessages] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let next = 0;
    return onToast((text) => {
      const id = ++next;
      setMessages((all) => [...all.filter((m) => m.text !== text), { id, text }].slice(-MAX_SHOWN));
      setTimeout(() => setMessages((all) => all.filter((m) => m.id !== id)), SHOWN_MS);
    });
  }, []);
  return (
    <div className="toasts" role="alert">
      {messages.map((m) => (
        <div key={m.id} className="toast">
          <WarningCircleIcon weight="fill" />
          <span>{m.text}</span>
        </div>
      ))}
    </div>
  );
}
