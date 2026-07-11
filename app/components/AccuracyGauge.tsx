"use client";

interface AccuracyGaugeProps {
  score: number;
  className?: string;
}

/** Semi-circular pronunciation accuracy meter. */
export default function AccuracyGauge({ score, className = "" }: AccuracyGaugeProps) {
  const clamped = Math.min(100, Math.max(0, score));
  const progress = clamped / 100;

  const size = 200;
  const stroke = 10;
  const radius = (size - stroke) / 2 - 4;
  const cx = size / 2;
  const cy = size / 2 + 18;
  const startX = cx - radius;
  const startY = cy;
  const endX = cx + radius;
  const endY = cy;

  const describeArc = (fraction: number) => {
    const angle = Math.PI * (1 - fraction);
    const x = cx + radius * Math.cos(Math.PI + angle);
    const y = cy + radius * Math.sin(Math.PI + angle);
    const largeArc = fraction > 0.5 ? 1 : 0;
    return `M ${startX} ${startY} A ${radius} ${radius} 0 ${largeArc} 1 ${x} ${y}`;
  };

  const ticks = [0, 20, 40, 60, 80, 100];

  return (
    <div className={`accuracy-gauge ${className}`.trim()} aria-label={`Accuracy score ${clamped} out of 100`}>
      <svg width={size} height={110} viewBox={`0 0 ${size} 110`} role="img">
        <path
          d={`M ${startX} ${startY} A ${radius} ${radius} 0 0 1 ${endX} ${endY}`}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        <path
          d={describeArc(progress)}
          fill="none"
          stroke="var(--lol-accent, #e84d6b)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {ticks.map((mark) => {
          const angle = Math.PI * (1 - mark / 100);
          const lx = cx + (radius - 18) * Math.cos(Math.PI + angle);
          const ly = cy + (radius - 18) * Math.sin(Math.PI + angle);
          return (
            <text
              key={mark}
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="rgba(255,255,255,0.55)"
              fontSize="9"
            >
              {mark}
            </text>
          );
        })}
      </svg>
      <p className="accuracy-gauge-score">{clamped}/100</p>
    </div>
  );
}
