export default function CardHead({ icon: Icon, tone = 'violet', title, titleId, subtitle, action }) {
  return (
    <header className="card-head">
      <div className="card-head__main">
        <span className={`icon-tile tone-${tone}`} aria-hidden="true">
          <Icon size={18} />
        </span>
        <div className="card-head__text">
          <h2 id={titleId}>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="card-head__action">{action}</div> : null}
    </header>
  );
}
