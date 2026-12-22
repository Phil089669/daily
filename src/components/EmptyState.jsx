export default function EmptyState({ icon: Icon, tone = 'violet', title, text, children }) {
  return (
    <div className={`empty tone-${tone}`}>
      <span className="empty__icon" aria-hidden="true">
        <Icon size={21} />
      </span>
      <strong>{title}</strong>
      {text ? <p>{text}</p> : null}
      {children ? <div className="empty__action">{children}</div> : null}
    </div>
  );
}
