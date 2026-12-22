export default function ViewLoading({ label = 'Bereich wird geladen …' }) {
  return (
    <div className="view-loading" role="status" aria-live="polite">
      <span className="view-loading__spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
