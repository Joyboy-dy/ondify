import { useSyncExternalStore } from "react";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react/ssr";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { BrandLogo } from "@/components/brand-logo";
import { IconTip } from "@/components/icon-tip";
import type { Viewer } from "@/server/viewer.functions";
import { AccountMenu } from "./account-menu";
import { SEARCH_FIELD_ID } from "./search-field";

const NO_NAVIGATION_API = -1;
const hasNavigationApi = () => typeof window !== "undefined" && "navigation" in window;

function subscribe(change: () => void) {
  if (!hasNavigationApi()) return () => {};
  navigation.addEventListener("currententrychange", change);
  return () => navigation.removeEventListener("currententrychange", change);
}

/** One number, so React sees the same snapshot while nothing moves: 1 = back, 2 = ahead. */
const reach = () =>
  hasNavigationApi()
    ? (navigation.canGoBack ? 1 : 0) + (navigation.canGoForward ? 2 : 0)
    : NO_NAVIGATION_API;

/**
 * Whether the browser has an Ondify page behind and ahead. The browser knows it across reloads
 * (and only counts pages of this site); the router alone forgets everything before the last load.
 * shortcut: a browser older than 2026 (no Navigation API) gets the router's back and no forward.
 */
function useHistoryReach() {
  const routerBack = useCanGoBack();
  const pages = useSyncExternalStore(subscribe, reach, () => 0);
  if (pages === NO_NAVIGATION_API) return { back: routerBack, forward: false };
  return { back: (pages & 1) !== 0, forward: (pages & 2) !== 0 };
}

const step =
  "grid size-8 place-items-center rounded-full bg-black/35 text-text hover:bg-black/55 aria-disabled:opacity-40 aria-disabled:hover:bg-black/35";

/**
 * Stays on top of the page while it scrolls, so the account is always one click away. Its own
 * background fades into the page instead of cutting it.
 */
export function TopBar({ viewer }: { viewer: Viewer }) {
  const { history } = useRouter();
  const { back, forward } = useHistoryReach();
  const navigate = useNavigate();
  // From any page "/" opens the search, whose field takes the focus on arrival.
  useShortcut(
    "/",
    () => {
      const field = document.getElementById(SEARCH_FIELD_ID);
      if (field) field.focus();
      else void navigate({ to: "/recherche", search: { q: "" } });
    },
    { description: "Rechercher" },
  );
  return (
    <header className="top-bar sticky top-0 z-20 flex items-center gap-2 px-4 py-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-linear-to-b after:from-bg after:to-transparent md:px-8 md:pt-5">
      <BrandLogo className="block h-8 w-[88px] md:hidden" />
      <div className="hidden gap-2 md:flex">
        <IconTip
          label="Page précédente"
          side="bottom"
          className={step}
          aria-disabled={!back || undefined}
          onClick={() => back && history.back()}
        >
          <CaretLeftIcon size={18} aria-hidden="true" />
        </IconTip>
        <IconTip
          label="Page suivante"
          side="bottom"
          className={step}
          aria-disabled={!forward || undefined}
          onClick={() => forward && history.forward()}
        >
          <CaretRightIcon size={18} aria-hidden="true" />
        </IconTip>
      </div>
      <div className="ml-auto">
        <AccountMenu viewer={viewer} />
      </div>
    </header>
  );
}
