import LiveAnnouncement from '../../../components/LiveAnnouncement';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FaArrowDown, FaArrowUp, FaGripVertical } from 'react-icons/fa';

const GAP_PX = 8;

function moveItem<T>(items: T[], from: number, to: number) {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Vertical list reordered by dragging (mouse, pen or touch, via pointer
 * events) or with the up/down buttons for keyboard users. Rows are assumed to
 * be the same height.
 */
export default function SortableList<T>({
  items,
  getKey,
  onChange,
  disabled = false,
  renderItem,
  itemClassName,
  getItemLabel,
}: {
  items: T[];
  getKey: (item: T) => string | number;
  onChange: (items: T[]) => void;
  disabled?: boolean;
  renderItem: (item: T, index: number) => ReactNode;
  itemClassName?: (item: T, index: number) => string;
  /** Name used in the move buttons' labels and move announcements. */
  getItemLabel?: (item: T) => string;
}) {
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const labelOf = (item: T) => getItemLabel?.(item) ?? 'item';
  const moveWithAnnouncement = (from: number, to: number) => {
    onChange(moveItem(items, from, to));
    setAnnouncement(`${labelOf(items[from])} moved to position ${to + 1} of ${items.length}.`);
  };
  const rowRefs = useRef(new Map<string | number, HTMLLIElement>());
  const latest = useRef({ items, getKey, onChange });
  const stopDragRef = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<{ key: string | number; offsetY: number } | null>(null);

  useEffect(() => {
    latest.current = { items, getKey, onChange };
  });

  // Stop listening if the list unmounts mid-drag.
  useEffect(() => () => stopDragRef.current?.(), []);

  function onPointerDown(event: React.PointerEvent<HTMLLIElement>, key: string | number) {
    if (disabled || stopDragRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button, a')) return;

    const pointerId = event.pointerId;
    const pitch = (rowRefs.current.get(key)?.offsetHeight ?? 64) + GAP_PX;
    // Pointer Y the current offset is measured from.
    let originY = event.clientY;

    // Window listeners: React moves the row's DOM node when the order changes,
    // which would drop pointer capture on the row itself.
    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const { items: current, getKey: keyOf, onChange: change } = latest.current;
      const offsetY = moveEvent.clientY - originY;
      const from = current.findIndex((item) => keyOf(item) === key);
      const steps = Math.trunc(offsetY / pitch + Math.sign(offsetY) * 0.5);
      const to = Math.max(0, Math.min(current.length - 1, from + steps));

      if (from !== -1 && to !== from) {
        change(moveItem(current, from, to));
        // The row moved in the layout; re-anchor so it stays under the pointer.
        originY += (to - from) * pitch;
      }
      setDrag({ key, offsetY: moveEvent.clientY - originY });
    };
    const onEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId === pointerId) stop();
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      stopDragRef.current = null;
      setDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    stopDragRef.current = stop;
    setDrag({ key, offsetY: 0 });
  }

  return (
    <>
      <ol className="flex flex-col" style={{ gap: GAP_PX }}>
        {items.map((item, index) => {
          const key = getKey(item);
          const isDragging = drag?.key === key;
          return (
            <li
              key={key}
              ref={(element) => {
                if (element) rowRefs.current.set(key, element);
                else rowRefs.current.delete(key);
              }}
              className={[
                'flex items-center gap-2 rounded-box bg-base-200 shadow p-1 select-none',
                disabled ? '' : 'cursor-grab touch-none',
                isDragging ? 'relative z-10 cursor-grabbing ring-2 ring-primary shadow-lg' : '',
                itemClassName?.(item, index) ?? '',
              ].join('\x20')}
              style={isDragging ? { transform: `translateY(${drag.offsetY}px)` } : undefined}
              onPointerDown={(event) => onPointerDown(event, key)}
            >
              {!disabled ? (
                <FaGripVertical className="shrink-0 text-base-content/40" aria-hidden />
              ) : null}
              <div className="flex-1 min-w-0">{renderItem(item, index)}</div>
              {!disabled ? (
                <div className="flex flex-col shrink-0">
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs btn-square"
                    aria-label={`Move ${labelOf(item)} up`}
                    disabled={index === 0}
                    onClick={() => moveWithAnnouncement(index, index - 1)}
                  >
                    <FaArrowUp aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs btn-square"
                    aria-label={`Move ${labelOf(item)} down`}
                    disabled={index === items.length - 1}
                    onClick={() => moveWithAnnouncement(index, index + 1)}
                  >
                    <FaArrowDown aria-hidden />
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <LiveAnnouncement message={announcement} />
    </>
  );
}
