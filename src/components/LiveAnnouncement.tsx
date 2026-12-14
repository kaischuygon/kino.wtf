/**
 * Visually hidden status text that screen readers announce whenever it
 * changes, for results that are otherwise only shown visually.
 */
export default function LiveAnnouncement({ message }: { message: string | null }) {
  return (
    <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message ?? ''}
    </p>
  );
}
