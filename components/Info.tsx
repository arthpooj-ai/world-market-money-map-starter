'use client';
export default function Info({ text, title }: { text: React.ReactNode; title?: string }) {
  return (
    <span className="info" tabIndex={0} aria-label={title ?? 'What does this mean?'}>
      <span className="info-dot">i</span>
      <span className="info-pop" role="tooltip">{title && <b>{title}</b>}{text}</span>
    </span>
  );
}
