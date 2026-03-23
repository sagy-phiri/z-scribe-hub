const focusItems = [
  {
    name: "Quadratic Equations",
    priority: "High Priority",
    note: "Review needed - Last test score: 65%",
    borderColor: "border-l-destructive",
    bgClass: "bg-destructive/5",
    textColor: "text-destructive",
    badgeBg: "bg-destructive/10",
  },
  {
    name: "Chemical Bonding",
    priority: "Medium Priority",
    note: "Practice recommended - Last test score: 75%",
    borderColor: "border-l-stat-amber",
    bgClass: "bg-stat-amber/5",
    textColor: "text-stat-amber",
    badgeBg: "bg-stat-amber/10",
  },
  {
    name: "Cell Biology",
    priority: "Keep it up!",
    note: "Great progress - Last test score: 92%",
    borderColor: "border-l-accent",
    bgClass: "bg-accent/5",
    textColor: "text-accent",
    badgeBg: "bg-accent/10",
  },
];

const FocusAreas = () => (
  <div className="bg-card p-6 rounded-xl shadow-sm border border-border">
    <h3 className="text-lg font-heading font-semibold text-card-foreground flex items-center gap-2 mb-5">
      <span>🎯</span> Focus Areas
    </h3>
    <div className="space-y-3">
      {focusItems.map((item) => (
        <div key={item.name} className={`${item.bgClass} p-4 rounded-lg border-l-4 ${item.borderColor}`}>
          <div className="flex items-center justify-between">
            <span className={`${item.textColor} font-medium text-sm`}>{item.name}</span>
            <span className={`px-2 py-0.5 text-xs font-medium ${item.textColor} ${item.badgeBg} rounded`}>
              {item.priority}
            </span>
          </div>
          <p className={`text-xs ${item.textColor} opacity-70 mt-1`}>{item.note}</p>
        </div>
      ))}
    </div>
  </div>
);

export default FocusAreas;
