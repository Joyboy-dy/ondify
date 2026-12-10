import { useEffect, useRef, useState } from "react";
import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react/ssr";
import { Input } from "@ui-sdk/react/input";
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from "@ui-sdk/react/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";

/**
 * What is typed in a search field. It is searched 250 ms after the last key, and follows the
 * address when Back, forward or a link changes the query, unless the person is typing.
 */
export function useSearchText(value: string, onSearch: (query: string) => void) {
  const [text, setText] = useState(value);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement !== field.current) setText(value);
  }, [value]);

  useEffect(() => {
    const wanted = text.trim();
    if (wanted === value.trim()) return;
    const timer = setTimeout(() => onSearch(wanted), 250);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return { text, setText, field };
}

/** Filters a long list as you type. The query lives in the address, so Back and a reload keep it. */
export function ListSearch({
  value,
  label,
  placeholder,
  onSearch,
  size = "w-full flex-none sm:w-[360px]",
}: {
  value: string;
  label: string;
  placeholder: string;
  onSearch: (query: string) => void;
  /** Its width; beside other tools, it can grow and shrink with the room left. */
  size?: string;
}) {
  const { text, setText, field } = useSearchText(value, onSearch);

  return (
    <form
      role="search"
      onSubmit={(event) => event.preventDefault()}
      className={`${size} flex h-10 max-w-full items-center gap-2.5 rounded-[10px] border border-line bg-hover px-3 text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)]`}
    >
      <MagnifyingGlassIcon size={18} aria-hidden="true" className="flex-none" />
      <Input
        ref={field}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onValueChange={(next: string) => setText(next)}
        className="search-input min-w-0 flex-1 bg-transparent text-sm leading-5 text-text outline-none placeholder:text-muted"
      />
    </form>
  );
}

const step =
  "inline-flex size-9 items-center justify-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text aria-disabled:opacity-40 aria-disabled:hover:bg-transparent";

/** "51–100 sur 312" and the pages, under a list longer than one page. */
export function Pager({
  page,
  total,
  pageSize,
  label,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  label: string;
  onPage: (page: number) => void;
}) {
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3">
      <p className="m-0 text-sm leading-5 text-muted tabular-nums">
        {first}–{last} sur {total}
      </p>
      <Pagination
        aria-label={label}
        total={total}
        pageSize={pageSize}
        page={page}
        onPageChange={(next: number) => onPage(next)}
      >
        <PaginationList className="m-0 flex list-none items-center gap-1 p-0">
          {({ items }) => (
            <>
              <PaginationItem>
                <PaginationPrevious className={step} aria-label="Page précédente">
                  <CaretLeftIcon size={18} aria-hidden="true" />
                </PaginationPrevious>
              </PaginationItem>
              {items.map((item) => (
                <PaginationItem key={item}>
                  {typeof item === "number" ? (
                    <PaginationLink
                      page={item}
                      className={`${step} text-sm font-medium tabular-nums aria-[current=page]:bg-selected aria-[current=page]:text-text`}
                    />
                  ) : (
                    <PaginationEllipsis className="inline-flex w-6 justify-center text-muted" />
                  )}
                </PaginationItem>
              ))}
              <PaginationItem>
                <PaginationNext className={step} aria-label="Page suivante">
                  <CaretRightIcon size={18} aria-hidden="true" />
                </PaginationNext>
              </PaginationItem>
            </>
          )}
        </PaginationList>
      </Pagination>
    </div>
  );
}

/** A compact choice beside a list's search, like a genre or an order. */
export function FilterSelect<V extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: V;
  items: { value: V; label: string }[];
  onChange: (value: V) => void;
}) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        const item = items.find((entry) => entry.value === next);
        if (item) onChange(item.value);
      }}
    >
      <SelectTrigger aria-label={label} className="filter-select">
        <SelectValue className="flex-1 truncate" />
        <CaretDownIcon size={14} aria-hidden="true" className="flex-none text-muted" />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <SelectItemIndicator>
              <CheckIcon size={16} aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
