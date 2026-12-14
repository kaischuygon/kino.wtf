import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { useEffect, useMemo, useState } from 'react';
import {
  normalizeSearchQuery,
  searchTmdb,
  type TmdbSearchKind,
  type TmdbSearchResult,
} from '../../../lib/tmdbSearch';

const SEARCH_DEBOUNCE_MS = 200;
// Free-text entries (no TMDb match picked) use this id.
export const FREE_TEXT_ID = -1;

/**
 * Guess input with TMDb search suggestions (movies or people, never adult).
 *
 * `state` is the guess text. `onSelect` receives the TMDb result behind it, or
 * null when the player submits free text, so callers can match guesses by TMDb
 * id instead of by title.
 */
export default function GuessBox({
  kind,
  state,
  setState,
  onSelect,
  disabled = false,
  placeholder,
}: {
  kind: TmdbSearchKind;
  state: string;
  setState: (value: string) => void;
  onSelect?: (option: TmdbSearchResult | null) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<TmdbSearchResult | null>(null);
  // Headless UI keeps the typed text while the input is focused, so when the
  // parent clears the guess (after a submit) remount the combobox to clear it.
  const [previousState, setPreviousState] = useState(state);
  const [generation, setGeneration] = useState(0);
  if (state !== previousState) {
    setPreviousState(state);
    if (state === '') {
      setGeneration((value) => value + 1);
      setSelected(null);
      setQuery('');
    }
  }
  const [search, setSearch] = useState<{
    key: string;
    results: TmdbSearchResult[];
    failed: boolean;
  } | null>(null);
  const shouldAutoFocus = useMemo(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 640 : false),
    [],
  );

  const searchKey = `${kind}:${normalizeSearchQuery(query)}`;
  const isQueryLongEnough = normalizeSearchQuery(query).length >= 2;

  useEffect(() => {
    if (!isQueryLongEnough) return;
    let active = true;
    const timer = window.setTimeout(() => {
      searchTmdb(kind, query)
        .then((results) => {
          if (active) setSearch({ key: searchKey, results, failed: false });
        })
        .catch(() => {
          if (active) setSearch({ key: searchKey, results: [], failed: true });
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isQueryLongEnough, kind, query, searchKey]);

  const isLoading = isQueryLongEnough && search?.key !== searchKey;
  const results = isQueryLongEnough && search?.key === searchKey ? search.results : [];
  const freeText: TmdbSearchResult | null =
    query.trim() !== '' ? { id: FREE_TEXT_ID, kind, title: query.trim() } : null;
  const options = results.length > 0 ? results : freeText ? [freeText] : [];

  // The parent clears `state` after a guess; drop the selection with it.
  const value = selected && selected.title === state ? selected : null;

  return (
    <Combobox
      key={generation}
      value={value}
      by="id"
      virtual={{ options }}
      onChange={(option: TmdbSearchResult | null) => {
        setSelected(option);
        setState(option?.title ?? '');
        onSelect?.(option && option.id !== FREE_TEXT_ID ? option : null);
      }}
      onClose={() => setQuery('')}
    >
      <div className="relative w-full join-item">
        <ComboboxInput
          type="search"
          className="input w-full rounded-e-none"
          aria-label="Guess"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          displayValue={(option: TmdbSearchResult | null) => option?.title ?? state}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder ?? (kind === 'movie' ? 'Search movies...' : 'Search people...')}
          disabled={disabled}
          autoFocus={shouldAutoFocus || generation > 0}
        />
        {isLoading ? (
          <span className="loading loading-spinner loading-xs absolute right-3 top-1/2 -translate-y-1/2 z-10" />
        ) : null}
      </div>
      <ComboboxOptions
        anchor="bottom start"
        modal={false}
        className="bg-base-200 rounded-field shadow p-1 flex flex-col w-(--input-width) max-h-72! border border-base-300 empty:invisible z-50"
      >
        {({ option }: { option: TmdbSearchResult }) => (
          <ComboboxOption
            value={option}
            className="btn btn-ghost btn-sm h-fit text-left font-normal w-full justify-start gap-2 p-1 data-focus:btn-active! z-0"
          >
            {option.id === FREE_TEXT_ID ? (
              <span className="truncate">
                {option.title}
                {search?.failed && search.key === searchKey ? (
                  <span className="text-xs text-base-content/70"> (search unavailable)</span>
                ) : null}
              </span>
            ) : (
              <>
                {option.image ? (
                  <img
                    src={option.image}
                    alt=""
                    loading="lazy"
                    className="w-8 h-12 object-cover rounded-sm shrink-0"
                  />
                ) : (
                  <span className="w-8 h-12 rounded-sm bg-base-300 shrink-0" />
                )}
                <span className="truncate min-w-0">{option.title}</span>
              </>
            )}
          </ComboboxOption>
        )}
      </ComboboxOptions>
    </Combobox>
  );
}
