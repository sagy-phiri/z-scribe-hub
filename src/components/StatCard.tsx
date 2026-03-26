interface StatCardProps {
  value: string | number;
  label: string;
  emoji: string;
  colorClass: string;
}

const StatCard = ({ value, label, emoji, colorClass }: StatCardProps) => (
  <div className="glass rounded-xl p-4 text-center group hover:glow-primary transition-all duration-300">
    <p className={`text-3xl font-heading font-bold ${colorClass} glow-text`}>{value}</p>
    <p className="text-sm text-muted-foreground mt-1">{emoji} {label}</p>
  </div>
);

export default StatCard;
