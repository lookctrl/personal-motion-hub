export function StatCard({
  label,
  value,
  caption,
  featured = false,
}: {
  label: string;
  value: string | number;
  caption?: string;
  featured?: boolean;
}) {
  return (
    <div className={`stat-card ${featured ? "featured" : ""}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {caption ? <div className="stat-caption">{caption}</div> : null}
    </div>
  );
}
