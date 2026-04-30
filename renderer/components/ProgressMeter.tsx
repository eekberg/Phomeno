interface ProgressMeterProps {
  value: number;
  label: string;
}

export function ProgressMeter({ value, label }: ProgressMeterProps) {
  return (
    <div className="progress-meter">
      <div className="progress-meter__meta">
        <span>{label}</span>
        <strong>{value}%</strong>
      </div>
      <div className="progress-meter__rail">
        <div className="progress-meter__fill" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}