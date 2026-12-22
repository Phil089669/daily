import {
  Atom,
  BookOpen,
  Calculator,
  Code2,
  FlaskConical,
  Globe,
  Landmark,
  Languages,
  Leaf,
  Music,
  Palette,
  Scale,
} from 'lucide-react';

const ICONS = {
  book: BookOpen,
  calculator: Calculator,
  atom: Atom,
  flask: FlaskConical,
  languages: Languages,
  landmark: Landmark,
  globe: Globe,
  code: Code2,
  leaf: Leaf,
  palette: Palette,
  music: Music,
  scale: Scale,
};

export function SubjectGlyph({ icon, size = 18 }) {
  const Icon = ICONS[icon] || BookOpen;
  return <Icon size={size} aria-hidden="true" />;
}

/** Small coloured badge with symbol and subject name. */
export function SubjectBadge({ subject, fallback = 'Ohne Fach' }) {
  if (!subject) return <span className="learn-subject-badge is-muted">{fallback}</span>;
  return (
    <span className={`learn-subject-badge tone-${subject.color || 'blue'}`}>
      <SubjectGlyph icon={subject.icon} size={13} />
      {subject.name}
    </span>
  );
}
