import { useMemo } from "react";
import { faceArt } from "@/lib/generated-art";

/** A person's face drawn from their account id: the same one wherever they appear. Decorative. */
export function Face({ seed, className }: { seed: string; className: string }) {
  const src = useMemo(() => faceArt(seed), [seed]);
  return <img src={src} alt="" decoding="async" className={`${className} rounded-full`} />;
}
