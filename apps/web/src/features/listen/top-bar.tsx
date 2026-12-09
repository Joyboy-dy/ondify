import { useEffect, useState } from "react";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react/ssr";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { BrandLogo } from "@/components/brand-logo";
import { IconTip } from "@/components/icon-tip";
import type { Viewer } from "@/server/viewer.functions";
import { AccountMenu } from "./account-menu";
import { SEARCH_FIELD_ID } from "./search-field";

/**
 * Whether the browser has a page ahead. History keeps no such count, so the bar remembers the
 * furthest page reached since a new page dropped the ones ahead.
 * shortcut: after a reload the pages ahead are unknown until the listener goes back once.
 */
function useCanGoForward() {
  const { history } = useRouter();
  const [ahead, setAhead] = useState(false);
  useEffect(() => {
    let furthest = history.location.state.__TSR_index;
    return history.subscribe(({ location, action }) => {
      const index = location.state.__TSR_index;
      furthest = action.type === "PUSH" ? index : Math.max(furthest, index);
      setAhead(index < furthest);
    });
  }, [history]);
  return ahead;
}

const step =
  "grid size-8 place-items-center rounded-full bg-black/35 text-text hover:bg-black/55 aria-disabled:opacity-40 aria-disabled:hover:bg-black/35";

/**
 * Stays on top of the page while it scrolls, so the account is always one click away. Its own
 * background fades into the page instead of cutting it.
 */
export function TopBar({ viewer }: { viewer: Viewer }) {
  const { history } = useRouter();
  const back = useCanGoBack();
  const forward = useCanGoForward();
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
          label="Précédent"
          side="bottom"
          className={step}
          aria-disabled={!back || undefined}
          onClick={() => back && history.back()}
        >
          <CaretLeftIcon size={18} aria-hidden="true" />
        </IconTip>
        <IconTip
          label="Suivant"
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
