import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useRouterState } from "@tanstack/react-router";
import { CircleNotchIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { Input } from "@ui-sdk/react/input";

export const SEARCH_FIELD_ID = "search-field";

/** The search page's field: typing searches as you go, and the address keeps what was typed. */
export function SearchField() {
  const navigate = useNavigate();
  const search = useLocation({ select: (location) => location.search });
  const query = typeof search.q === "string" ? search.q : "";
  const [text, setText] = useState(query);
  const field = useRef<HTMLInputElement>(null);
  // On a slow network the loupe turns while the results come.
  const searching = useRouterState({
    select: (state) => state.status === "pending" && state.location.pathname === "/recherche",
  });

  // Arriving on the page means wanting to type, with a keyboard at hand: a phone keeps its
  // keyboard closed until the field is touched.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, []);

  // Back, forward or a link changed the page: show its search, unless the person is typing.
  useEffect(() => {
    if (document.activeElement !== field.current) setText(query);
  }, [query]);

  useEffect(() => {
    const wanted = text.trim();
    if (wanted === query.trim()) return;
    const timer = setTimeout(() => {
      void navigate({ to: "/recherche", search: { q: wanted }, replace: true });
    }, 250);
    return () => clearTimeout(timer);
  }, [text, query, navigate]);

  return (
    <form
      role="search"
      onSubmit={(event) => event.preventDefault()}
      className="flex h-12 w-full max-w-[560px] min-w-0 items-center gap-3 rounded-full border border-line bg-surface/85 px-5 text-muted shadow-[0_12px_40px_rgb(0_0_0/0.35)] backdrop-blur-md focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)] md:h-14"
    >
      {searching ? (
        <CircleNotchIcon
          size={20}
          aria-hidden="true"
          className="flex-none animate-spin motion-reduce:animate-none"
        />
      ) : (
        <MagnifyingGlassIcon size={20} aria-hidden="true" className="flex-none" />
      )}
      <Input
        ref={field}
        id={SEARCH_FIELD_ID}
        type="search"
        aria-label="Rechercher"
        placeholder="Un titre, un artiste, un genre"
        value={text}
        onValueChange={(value: string) => setText(value)}
        className="search-input min-w-0 flex-1 bg-transparent text-base leading-6 text-text outline-none placeholder:text-muted"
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
