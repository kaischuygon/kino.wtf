import React from 'react';
import useModal from '../hooks/useModal';

interface Props {
  children: React.ReactElement<
    {
      onClick?: unknown;
      onKeyDown?: unknown;
      className?: string;
      disabled?: boolean;
      role?: string;
      tabIndex?: number;
      'aria-label'?: string;
      'aria-hidden'?: boolean;
    },
    string
  >;
  disabled?: boolean;
  /** Accessible name for the enlarge control and its dialog. */
  label?: string;
  /**
   * Expose the card as a keyboard button. Turn off when the card contains its
   * own link, since controls can't be nested; it still enlarges on click.
   */
  asButton?: boolean;
}

export default function ExpandableModal({
  children,
  disabled = false,
  label,
  asButton = true,
}: Props) {
  const isButton = asButton && !disabled;
  const { Modal: ExpandedModal, open: openExpandedModal } = useModal();

  return (
    <>
      <ExpandedModal label={label}>{children}</ExpandedModal>

      {React.isValidElement(children)
        ? React.cloneElement(children, {
            onClick: () => (disabled ? null : openExpandedModal()),
            // A real button for keyboard and screen reader users; locked
            // cards are skipped entirely.
            role: isButton ? 'button' : undefined,
            tabIndex: isButton ? 0 : -1,
            'aria-label': isButton ? label : undefined,
            onKeyDown: (event: React.KeyboardEvent) => {
              if (!isButton) return;
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openExpandedModal();
              }
            },
            className: [
              children.props?.className,
              'btn shadow h-full m-0 p-0 font-normal',
              disabled ? '!cursor-not-allowed btn-soft' : 'cursor-pointer',
            ]
              .filter(Boolean)
              .join('\x20'),
          })
        : { children }}
    </>
  );
}
