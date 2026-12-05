import React, { useState } from 'react';
import { BarChart3, ShieldCheck, AlertTriangle } from 'lucide-react';

interface DualSeriesChartProps {
  title: string;
  subtitle: string;
  points: Array<{
    year: number;
    leftValue: number | null;
    rightValue: number | null;
  }>;
  leftLabel: string;
  rightLabel: string;
  leftColor?: string;
  rightColor?: string;
}

export const DualSeriesSvgChart: React.FC<DualSeriesChartProps> = ({
  title,
  subtitle,
  points,
  leftLabel,
  rightLabel,
  leftColor = '#C2410C',
  rightColor = '#44403C',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const validLeft = points.map((p) => p.leftValue).filter((v): v is number => v !== null);
  const validRight = points.map((p) => p.rightValue).filter((v): v is number => v !== null);

  if (points.length === 0 || validLeft.length === 0 || validRight.length === 0) {
    return (
      <div className="p-6 border-2 border-stone-400 rounded-xl bg-[#f2e4d8] text-xs text-stone-800">
        Pas assez de chiffres pour dessiner la courbe.
      </div>
    );
  }

  const w = 720;
  const h = 280;
  const padL = 56;
  const padR = 62;
  const padT = 24;
  const padB = 36;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const minL = Math.min(...validLeft, 0);
  const maxL = Math.max(...validLeft, 0.5);
  const spanL = Math.max(1e-6, maxL - minL);
  const padMinL = minL - spanL * 0.1;
  const padMaxL = maxL + spanL * 0.1;

  const minR = Math.min(...validRight);
  const maxR = Math.max(...validRight);
  const spanR = Math.max(1e-6, maxR - minR);
  const padMinR = minR - spanR * 0.1;
  const padMaxR = maxR + spanR * 0.1;

  const xPos = (i: number) =>
    padL + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2);
  const yPosL = (v: number) =>
    padT + innerH - ((v - padMinL) / (padMaxL - padMinL)) * innerH;
  const yPosR = (v: number) =>
    padT + innerH - ((v - padMinR) / (padMaxR - padMinR)) * innerH;

  const buildPath = (
    getter: (p: (typeof points)[number]) => number | null,
    yFn: (v: number) => number
  ) => {
    let d = '';
    points.forEach((p, idx) => {
      const val = getter(p);
      if (val === null) return;
      const cmd = d === '' || getter(points[idx - 1]) === null ? 'M' : 'L';
      d += `${cmd}${xPos(idx).toFixed(1)},${yFn(val).toFixed(1)} `;
    });
    return d;
  };

  const leftPath = buildPath((p) => p.leftValue, yPosL);
  const rightPath = buildPath((p) => p.rightValue, yPosR);
  const zeroY = padMinL < 0 && padMaxL > 0 ? yPosL(0) : null;

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-orange-700" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-stone-700 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-xs bg-orange-200 px-3 py-1.5 rounded-lg border border-orange-400">
          <span className="inline-flex items-center gap-1.5 text-stone-950 font-semibold">
            <span className="w-3 h-1 inline-block rounded" style={{ backgroundColor: leftColor }} />
            <span>{leftLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-stone-900 font-semibold">
            <span
              className="w-3 h-0.5 inline-block border-t-2 border-dashed"
              style={{ borderColor: rightColor }}
            />
            <span>{rightLabel}</span>
          </span>
        </div>
      </div>

      <div className="relative overflow-x-auto bg-[#ebd9cb] border border-stone-400 rounded-lg p-2">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto min-w-[520px]">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + t * innerH;
            const valL = padMaxL - t * (padMaxL - padMinL);
            const valR = padMaxR - t * (padMaxR - padMinR);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#D6C4B6" strokeWidth="1" />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-stone-800 text-[10px] font-mono tabular-nums"
                >
                  {valL.toFixed(1)}
                </text>
                <text
                  x={w - padR + 8}
                  y={y + 3}
                  textAnchor="start"
                  className="fill-orange-900 text-[10px] font-mono tabular-nums font-bold"
                >
                  {Math.round(valR)}
                </text>
              </g>
            );
          })}

          {zeroY !== null && (
            <line
              x1={padL}
              y1={zeroY}
              x2={w - padR}
              y2={zeroY}
              stroke="#78716C"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          <path d={leftPath} fill="none" stroke={leftColor} strokeWidth="2.8" />
          <path
            d={rightPath}
            fill="none"
            stroke={rightColor}
            strokeWidth="2.2"
            strokeDasharray="5 3"
          />

          {points.map((p, idx) => {
            const x = xPos(idx);
            const showLabel = points.length <= 12 || idx % 2 === 0 || idx === points.length - 1;
            return (
              <g key={p.year}>
                {showLabel && (
                  <text
                    x={x}
                    y={h - 10}
                    textAnchor="middle"
                    className="fill-stone-800 text-[10px] font-mono tabular-nums"
                  >
                    {p.year}
                  </text>
                )}
                {p.leftValue !== null && (
                  <circle cx={x} cy={yPosL(p.leftValue)} r={hoverIdx === idx ? 5 : 3.2} fill={leftColor} />
                )}
                {p.rightValue !== null && (
                  <circle cx={x} cy={yPosR(p.rightValue)} r={hoverIdx === idx ? 5 : 3} fill={rightColor} />
                )}
                <rect
                  x={x - innerW / Math.max(1, points.length * 2)}
                  y={padT}
                  width={innerW / Math.max(1, points.length)}
                  height={innerH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div className="mt-2 px-3 py-1.5 bg-orange-200 border border-orange-500 rounded-md text-xs text-stone-950 flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span className="font-bold text-orange-900">{hovered.year}</span>
            <span>
              {leftLabel}: {hovered.leftValue !== null ? hovered.leftValue.toFixed(2) : 'n/a'}
            </span>
            <span>
              {rightLabel}: {hovered.rightValue !== null ? hovered.rightValue.toFixed(2) : 'n/a'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface CusumChartProps {
  values: number[];
  upper: number[];
  lower: number[];
  stable: boolean;
}

export const CusumSvgChart: React.FC<CusumChartProps> = ({
  values,
  upper,
  lower,
  stable,
}) => {
  if (values.length < 2) {
    return (
      <div className="p-4 border-2 border-stone-400 rounded-xl text-xs text-stone-800 bg-[#f2e4d8]">
        Trop peu d’années pour dessiner le test de stabilité CUSUM.
      </div>
    );
  }

  const w = 480;
  const h = 190;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const allVals = [...values, ...upper, ...lower];
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const padMin = minV * 1.1;
  const padMax = maxV * 1.1;

  const xPos = (i: number) =>
    padL + (values.length > 1 ? (i / (values.length - 1)) * innerW : innerW / 2);
  const yPos = (v: number) =>
    padT + innerH - ((v - padMin) / Math.max(1e-6, padMax - padMin)) * innerH;

  const pathOf = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(' ');

  return (
    <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-stone-950 flex items-center gap-1.5">
          {stable ? (
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-700" />
          )}
          <span>Stabilité dans le temps (CUSUM — reste entre les lignes rouges ?)</span>
        </span>
        <span className={`text-xs font-bold ${stable ? 'text-emerald-800' : 'text-red-700'}`}>
          {stable ? 'OUI, stable' : 'NON, instable'}
        </span>
      </div>
      <div className="bg-[#ebd9cb] border border-stone-400 rounded-lg p-2">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
          <line
            x1={padL}
            y1={yPos(0)}
            x2={w - padR}
            y2={yPos(0)}
            stroke="#78716C"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          <path d={pathOf(upper)} fill="none" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4 3" />
          <path d={pathOf(lower)} fill="none" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4 3" />
          <path d={pathOf(values)} fill="none" stroke="#C2410C" strokeWidth="2.6" />
          <text x={padL} y={h - 6} className="fill-stone-700 text-[10px] font-mono">
            Début
          </text>
          <text
            x={w - padR}
            y={h - 6}
            textAnchor="end"
            className="fill-stone-700 text-[10px] font-mono"
          >
            Fin ({values.length} étapes)
          </text>
        </svg>
      </div>
    </div>
  );
};
