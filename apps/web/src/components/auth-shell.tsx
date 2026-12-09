import type { ReactNode } from "react";

/** Mobile-sized column of the access pages, with the playing cover's light behind it. */
export function AuthShell({
  children,
  glow = "top",
}: {
  children: ReactNode;
  glow?: "top" | "corner";
}) {
  return (
    <div className="relative min-h-svh overflow-hidden bg-bg">
      <div
        aria-hidden="true"
        className={`cv c2 absolute size-80 rounded-full opacity-30 blur-[80px] ${
          glow === "top" ? "top-15 left-1/2 -translate-x-1/2" : "-top-20 -right-30"
        }`}
      />
      <main className="relative mx-auto flex min-h-svh w-full max-w-[420px] flex-col px-6 pt-14 pb-10">
        {children}
      </main>
    </div>
  );
}
