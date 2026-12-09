import { hm } from "./api.js";

// Today's screen time against the limit. Fills with the logo gradient; turns red past the limit.
export default function Ring({ used, limit, size = 232 }) {
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const over = used > limit;
  const pct = limit > 0 ? Math.min(used / limit, 1) : 0;
  const left = limit - used;

  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          {/* the ring is rotated -90deg, so local right is the top: start sky there, end violet */}
          <linearGradient id="ring-grad" x1="1" y1="0.5" x2="0" y2="0.5">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="55%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          stroke={over ? "#E5484D" : "url(#ring-grad)"}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-centre" role="img" aria-label={`${hm(used)} of ${hm(limit)} used`}>
        <span className={over ? "ring-number over" : "ring-number"}>{hm(used)}</span>
        <span className="ring-of">of {hm(limit)}</span>
        <span className={over ? "ring-left over" : "ring-left"}>
          {over ? `${hm(-left)} over` : left === 0 ? "Right at your limit" : `${hm(left)} to spare`}
        </span>
      </div>
    </div>
  );
}
