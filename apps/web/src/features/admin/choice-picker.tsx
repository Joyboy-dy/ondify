import { useState } from "react";
import { CaretDownIcon, CheckIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import type { Choice, ChoiceKind } from "@ondify/shared";
import { useAsyncOptions } from "@ui-sdk/react/async-options";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@ui-sdk/react/combobox";

type Option = { value: string; label: string };

/** The value of the first item, standing for "no choice". */
const NONE = "";

async function search(kind: ChoiceKind, query: string, signal: AbortSignal): Promise<Option[]> {
  const response = await fetch(`/api/admin/choices/${kind}?${new URLSearchParams({ q: query })}`, {
    signal,
  });
  if (!response.ok) throw new Error("choices");
  const choices = (await response.json()) as Choice[];
  return choices.map((choice) => ({ value: choice.id, label: choice.name }));
}

const NOTHING: Record<ChoiceKind, string> = {
  genres: "Aucun genre à ce nom.",
  categories: "Aucune catégorie à ce nom.",
  artists: "Aucun artiste à ce nom.",
};

/**
 * Picks a genre, a category or an artist from a list of any length: the popup searches the server
 * as you type and shows the first matches, never the whole list. `none` adds a first item for no
 * choice at all ("Tous les genres").
 */
export function ChoicePicker({
  kind,
  label,
  value,
  onChange,
  placeholder,
  none,
}: {
  kind: ChoiceKind;
  /** Names the button for screen readers and agents. */
  label: string;
  value: Choice | null;
  onChange: (choice: Choice | null) => void;
  placeholder: string;
  none?: string;
}) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const options = useAsyncOptions(
    (query: string, { signal }: { signal: AbortSignal }) => search(kind, query, signal),
    { debounce: 200, query: "", immediate: true },
  );
  const [query, setQuery] = useState("");
  const items: Option[] = [
    ...(none && !query.trim() ? [{ value: NONE, label: none }] : []),
    ...options.items,
  ];
  const labelOf = (id: string) =>
    id === value?.id ? value.name : (items.find((item) => item.value === id)?.label ?? "");

  return (
    <Combobox
      items={items}
      filter={false}
      autoHighlight="always"
      status={options.status}
      value={value?.id ?? NONE}
      itemToLabel={labelOf}
      onValueChange={(id: string | null) => onChange(id ? { id, name: labelOf(id) } : null)}
      query={query}
      onQueryChange={(next: string) => {
        setQuery(next);
        options.setQuery(next);
      }}
      onOpenChange={(open: boolean) => {
        if (!open) return;
        setQuery("");
        options.setQuery("");
      }}
      onOpenChangeComplete={(open: boolean) => !open && button?.focus()}
    >
      <ComboboxTrigger
        ref={setButton}
        aria-label={label}
        className="flex h-10 w-full min-w-0 items-center gap-2 rounded-[10px] border border-line bg-hover pr-2.5 pl-3 text-left text-sm leading-5 text-text"
      >
        <span className="min-w-0 flex-1 truncate">
          <ComboboxValue>
            {(state: { label: string }) =>
              state.label || <span className="text-muted">{placeholder}</span>
            }
          </ComboboxValue>
        </span>
        <CaretDownIcon size={14} aria-hidden="true" className="flex-none text-muted" />
      </ComboboxTrigger>
      <ComboboxContent
        anchor={button}
        className="picker-content !flex !min-w-64 flex-col !overflow-hidden !p-0"
      >
        <div className="flex flex-none items-center gap-2 border-b border-line px-3 text-muted">
          <MagnifyingGlassIcon size={16} aria-hidden="true" className="flex-none" />
          <ComboboxInput autoFocus aria-label={`Chercher : ${label}`} placeholder="Chercher…" />
        </div>
        <ComboboxEmpty className="px-3 py-2">
          {(state: { empty: boolean; loading: boolean }) =>
            state.empty && !state.loading ? NOTHING[kind] : null
          }
        </ComboboxEmpty>
        <ComboboxList className="fade-y min-h-0 overflow-y-auto p-1.5">
          {(state: { items: unknown[] }) =>
            (state.items as Option[]).map((item) => (
              <ComboboxItem key={item.value || "none"} value={item.value} label={item.label}>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <ComboboxItemIndicator>
                  <CheckIcon size={16} aria-hidden="true" />
                </ComboboxItemIndicator>
              </ComboboxItem>
            ))
          }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
