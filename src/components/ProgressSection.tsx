const progressData = [
  { name: "Mathematics", percent: 65, colorClass: "bg-stat-blue" },
  { name: "Physics", percent: 45, colorClass: "bg-stat-purple" },
  { name: "Chemistry", percent: 78, colorClass: "bg-stat-green" },
];

const ProgressSection = () => (
  <div className="bg-card p-6 rounded-xl shadow-sm border border-border">
    <h3 className="text-lg font-heading font-semibold text-card-foreground flex items-center gap-2 mb-5">
      <span>📊</span> Your Progress
    </h3>
    <div className="space-y-5">
      {progressData.map((item) => (
        <div key={item.name}>
          <div className="flex justify-between mb-1.5">
            <span className="text-sm font-medium text-card-foreground">{item.name}</span>
            <span className="text-sm font-medium text-muted-foreground">{item.percent}%</span>
          </div>
          <div className="w-full bg-secondary rounded-full h-2.5">
            <div
              className={`${item.colorClass} h-2.5 rounded-full transition-all duration-700`}
              style={{ width: `${item.percent}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export default ProgressSection;
