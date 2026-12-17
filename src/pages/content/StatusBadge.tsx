type Props = {
  /** Never published (or unpublished). */
  draftOnly: boolean;
  hasUnpublishedChanges: boolean;
  /** Local edits not saved yet. */
  dirty?: boolean;
};

export function StatusBadge({ draftOnly, hasUnpublishedChanges, dirty }: Props) {
  const [label, tone] = dirty
    ? ["Unsaved changes", "bg-amber-100 text-amber-800"]
    : draftOnly
      ? ["Draft – not live", "bg-gray-100 text-gray-700"]
      : hasUnpublishedChanges
        ? ["Saved draft differs from live", "bg-blue-100 text-blue-800"]
        : ["Live", "bg-green-100 text-green-800"];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>;
}
