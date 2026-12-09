import { useState } from "react";
import { CopyIcon } from "@phosphor-icons/react/ssr";

export function CopyButton({ text, className = "" }: { text: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    const ok = await navigator.clipboard?.writeText(text).then(
      () => true,
      () => false,
    );
    setState(ok ? "copied" : "failed");
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`flex h-9 items-center gap-2 rounded-[10px] border border-edge bg-transparent pr-3.5 pl-3 text-sm font-medium text-text hover:bg-hover ${className}`}
    >
      <CopyIcon size={16} aria-hidden="true" />
      <span aria-live="polite">
        {state === "copied" ? "Copié" : state === "failed" ? "Copie impossible" : "Copier"}
      </span>
    </button>
  );
}
