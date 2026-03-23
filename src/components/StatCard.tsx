interface StatCardProps {
  value: string | number;
  label: string;
  emoji: string;
  colorClass: string;
}

const StatCard = ({ value, label, emoji, colorClass }: StatCardProps) => (
  <div className={`bg-card rounded-xl p-4 shadow-sm border border-border text-center`}>
    <p className={`text-3xl font-heading font-bold ${colorClass}`}>{value}</p>
    <p className="text-sm text-muted-foreground mt-1">{emoji} {label}</p>
  </div>
);

export default StatCard;
