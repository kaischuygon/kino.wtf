import { Menu, MenuButton, MenuItems } from '@headlessui/react';
import type { ReactNode } from 'react';

/**
 * Accessible dropdown menu: opens on click, Enter or Space (not on focus, so
 * tabbing past it doesn't walk through every item), supports arrow keys,
 * Home/End and Escape, and closes on outside click. Children should be
 * `MenuItem`s from @headlessui/react.
 */
export default function DropdownMenu({
  label,
  button,
  buttonClassName,
  tooltip,
  anchor = 'bottom start',
  itemsClassName = '',
  disabled = false,
  children,
}: {
  /** Accessible name for the button. */
  label: string;
  button: ReactNode;
  buttonClassName: string;
  /** Visual tooltip (DaisyUI classes and data-tip), if any. */
  tooltip?: { text: string; className: string };
  anchor?: 'bottom start' | 'bottom end';
  itemsClassName?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Menu>
      <MenuButton
        className={[buttonClassName, tooltip ? `tooltip ${tooltip.className}` : ''].join('\x20')}
        data-tip={tooltip?.text}
        aria-label={label}
        disabled={disabled}
      >
        {button}
      </MenuButton>
      <MenuItems
        anchor={{ to: anchor, gap: 4 }}
        modal={false}
        className={[
          'flex flex-col gap-0.5 bg-base-100 border border-base-300 p-2 rounded-field shadow z-50 max-h-[60vh] overflow-auto focus:outline-none',
          itemsClassName,
        ].join('\x20')}
      >
        {children}
      </MenuItems>
    </Menu>
  );
}

/** Shared look for menu entries; `data-focus` is set by Headless UI on the active item. */
export const menuItemClassName =
  'btn btn-sm btn-ghost justify-start w-full font-normal data-focus:bg-base-300';
