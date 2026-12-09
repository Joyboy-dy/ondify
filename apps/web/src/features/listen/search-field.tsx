import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useRouterState } from "@tanstack/react-router";
import { CircleNotchIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { Input } from "@ui-sdk/react/input";
import { useShortcut } from "@ui-sdk/react/shortcuts";

/** Typing searches as you go: the results page follows the field, and "/" focuses it. */
export function SearchField() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const onResults = pathname === "/recherche";
  const query = onResults && typeof search.q === "string" ? search.q : "";
  const [text, setText] = useState(query);
  const field = useRef<HTMLInputElement>(null);
  // The platforms take a moment to answer: the loupe turns while the results come.
  const searching = useRouterState({
    select: (state) => state.status === "pending" && state.location.pathname === "/recherche",
  });
  useShortcut("/", () => field.current?.focus(), { description: "Rechercher" });

  // Back, forward or a link changed the page: show its search, unless the person is typing.
  useEffect(() => {
    if (document.activeElement !== field.current) setText(query);
  }, [query]);

  useEffect(() => {
    const wanted = text.trim();
    if (wanted === query.trim()) return;
    const timer = setTimeout(() => {
      void navigate({ to: "/recherche", search: { q: wanted }, replace: onResults });
    }, 250);
    return () => clearTimeout(timer);
  }, [text, query, onResults, navigate]);

  return (
    <form
      role="search"
      onSubmit={(event) => event.preventDefault()}
      className="flex h-10 min-w-0 flex-[0_1_420px] items-center gap-2.5 rounded-[10px] border border-line bg-hover pr-2 pl-3 text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)]"
    >
      {searching ? (
        <CircleNotchIcon
          size={18}
          aria-hidden="true"
          className="flex-none animate-spin motion-reduce:animate-none"
        />
      ) : (
        <MagnifyingGlassIcon size={18} aria-hidden="true" className="flex-none" />
      )}
      <Input
        ref={field}
        type="search"
        aria-label="Rechercher"
        placeholder="Un titre, un artiste"
        value={text}
        onValueChange={(value: string) => setText(value)}
        className="search-input min-w-0 flex-1 bg-transparent text-sm leading-5 text-text outline-none placeholder:text-muted"
      />
      <kbd
        aria-hidden="true"
        className="hidden rounded-md border border-line px-1.5 text-xs leading-4 font-medium text-muted md:block"
      >
        /
      </kbd>
    </form>
  );
}
