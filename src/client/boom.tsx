/** ISO 10625 nozzle colours, in size order. The rigs take the ones that can't be mistaken for go, careful or stop. */
const nozzles = ["#e07b1f", "#2e9e5b", "#f2c230", "#8a63b8", "#1f5fbf", "#c8372d", "#7a4b2a", "#8b979c"];
export const rigColours = ["#1f5fbf", "#8a4fa8", "#b4570b", "#6b4226", "#59686e", "#0f7480", "#9c2f6d", "#3b3f8f"];

/** A sprayer boom seen from behind. The spray leans with the wind and thins as it blows away. */
export function Boom({ wind, count = 24, label }: { wind: number; count?: number; label?: string }) {
  const lean = Math.min(62, wind * 3.1), gap = 1200 / count;
  return (
    <svg className="boom" viewBox="0 0 1200 150" preserveAspectRatio="xMidYMin slice" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {Array.from({ length: count }, (_, i) => {
        const x = gap * (i + 0.5), c = nozzles[i % nozzles.length];
        return (
          <g key={i} transform={`translate(${x} 30)`}>
            <g className="fan" style={{ transform: `skewX(${-lean}deg)` }}><path d={`M-2 6 L2 6 L${gap * 0.56} 122 L${-gap * 0.56} 122 Z`} fill={c} opacity={Math.max(0.16, 0.62 - wind * 0.022)} /></g>
            <path d="M-5 -10h10v10l-3 8h-4l-3 -8z" fill={c} />
          </g>
        );
      })}
      <path d="M-300 6H1500V14H-300zM-300 18H1500V22H-300z" fill="#12313a" />
      {Array.from({ length: count / 2 + 8 }, (_, i) => <path key={i} d={`M${(i - 2) * gap * 2} 20l${gap} -12 l${gap} 12`} fill="none" stroke="#12313a" strokeWidth="2.5" />)}
    </svg>
  );
}
