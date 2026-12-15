import React, { useState } from 'react';
import { CurrencyCode, formatCompactMoney, formatMoney, MonthFilter, MONTHS_2027 } from '../types';

export interface MonthlyAggregate {
  monthKey: Exclude<MonthFilter, 'all'>;
  shortLabel: string;
  fullLabel: string;
  income: number;
  expense: number;
  net: number;
}

interface CashflowChartProps {
  data: MonthlyAggregate[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onSelectMonth: (month: MonthFilter) => void;
}

export const CashflowChart: React.FC<CashflowChartProps> = ({
  data,
  currency,
  selectedMonth,
  onSelectMonth,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    1000,
    ...data.map((d) => Math.max(d.income, d.expense)),
  );
  const yCeiling = Math.ceil((maxVal * 1.15) / 500) * 500;

  const chartHeight = 236;
  const chartTopPad = 18;
  const chartBottomPad = 30;
  const plotHeight = chartHeight - chartTopPad - chartBottomPad;
  const leftAxisWidth = 68;
  const colWidth = 64;
  const svgWidth = leftAxisWidth + data.length * colWidth + 12;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const hoveredItem = hoveredIdx !== null ? data[hoveredIdx] : null;

  // Build SVG path for Net Cashflow trend line (clamped inside plot height)
  const netPoints = data.map((item, idx) => {
    const x = leftAxisWidth + idx * colWidth + colWidth / 2;
    const clampedNet = Math.max(0, item.net);
    const y = chartTopPad + plotHeight - (clampedNet / yCeiling) * plotHeight;
    return { x, y, hasActivity: item.income > 0 || item.expense > 0, net: item.net };
  });

  const activeNetPoints = netPoints.filter((p) => p.hasActivity);
  const netPathD =
    activeNetPoints.length >= 2
      ? activeNetPoints
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')
      : '';

  return (
    <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            2027 Monthly Cashflow Trajectory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Click any month column to isolate that month across your entire workspace
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-500 inline-block" />
            Income
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-700 dark:bg-slate-500 inline-block" />
            Expenses
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3.5 h-0.5 bg-amber-500 dark:bg-amber-400 inline-block" />
            Net Surplus
          </span>
        </div>
      </div>

      {/* Hover readout strip */}
      <div className="min-h-[30px] mb-3 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-[#1B2230] pb-2.5">
        {hoveredItem ? (
          <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
            <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
              {hoveredItem.fullLabel} 2027
            </span>
            <span className="text-emerald-700 dark:text-emerald-400">
              In: {formatMoney(hoveredItem.income, currency)}
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              Out: {formatMoney(hoveredItem.expense, currency)}
            </span>
            <span
              className={
                hoveredItem.net >= 0
                  ? 'text-amber-700 dark:text-amber-300 font-medium'
                  : 'text-rose-600 dark:text-rose-400 font-medium'
              }
            >
              Net: {formatMoney(hoveredItem.net, currency, true)}
            </span>
            {hoveredItem.income > 0 && (
              <span className="text-slate-500 dark:text-slate-400">
                Saved: {((hoveredItem.net / hoveredItem.income) * 100).toFixed(0)}%
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">
            Hover any month column to inspect income, outflow, net surplus, and savings rate.
          </span>
        )}

        {selectedMonth !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectMonth('all')}
            className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
          >
            Reset to All 2027
          </button>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight}`}
          className="w-full min-w-[680px] h-auto select-none"
          role="img"
          aria-label="2027 Monthly Income, Expense, and Net Surplus Chart"
        >
          {/* Horizontal gridlines and Y-axis labels */}
          {ticks.map((ratio) => {
            const val = yCeiling * ratio;
            const y = chartTopPad + plotHeight - ratio * plotHeight;
            return (
              <g key={ratio}>
                <line
                  x1={leftAxisWidth}
                  x2={svgWidth - 8}
                  y1={y}
                  y2={y}
                  className="stroke-slate-200/80 dark:stroke-[#1E2634]"
                  strokeWidth={1}
                  strokeDasharray={ratio === 0 ? undefined : '3 4'}
                />
                <text
                  x={leftAxisWidth - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {formatCompactMoney(val, currency)}
                </text>
              </g>
            );
          })}

          {/* Month columns */}
          {data.map((item, idx) => {
            const xBase = leftAxisWidth + idx * colWidth;
            const centerX = xBase + colWidth / 2;
            const barWidth = 15;
            const gap = 4;

            const incomeH = Math.max(0, (item.income / yCeiling) * plotHeight);
            const expenseH = Math.max(0, (item.expense / yCeiling) * plotHeight);

            const incomeY = chartTopPad + plotHeight - incomeH;
            const expenseY = chartTopPad + plotHeight - expenseH;

            const isSelected = selectedMonth === item.monthKey;
            const isDimmed = selectedMonth !== 'all' && !isSelected;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={item.monthKey}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() =>
                  onSelectMonth(isSelected ? 'all' : item.monthKey)
                }
              >
                <rect
                  x={xBase + 4}
                  y={chartTopPad - 4}
                  width={colWidth - 8}
                  height={plotHeight + 8}
                  rx={6}
                  className={
                    isSelected
                      ? 'fill-emerald-500/10 dark:fill-emerald-400/10'
                      : isHovered
                        ? 'fill-slate-100/80 dark:fill-[#171D28]'
                        : 'fill-transparent'
                  }
                />

                {/* Income Bar */}
                <rect
                  x={centerX - barWidth - gap / 2}
                  y={incomeY}
                  width={barWidth}
                  height={Math.max(incomeH, item.income > 0 ? 2 : 0)}
                  rx={3}
                  className={`transition-opacity duration-150 ${
                    isDimmed
                      ? 'fill-emerald-600/25 dark:fill-emerald-500/25'
                      : 'fill-emerald-600 dark:fill-emerald-500'
                  }`}
                />

                {/* Expense Bar */}
                <rect
                  x={centerX + gap / 2}
                  y={expenseY}
                  width={barWidth}
                  height={Math.max(expenseH, item.expense > 0 ? 2 : 0)}
                  rx={3}
                  className={`transition-opacity duration-150 ${
                    isDimmed
                      ? 'fill-slate-700/25 dark:fill-slate-500/25'
                      : 'fill-slate-700 dark:fill-slate-500'
                  }`}
                />

                {/* Month label */}
                <text
                  x={centerX}
                  y={chartHeight - 8}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isSelected
                      ? 'fill-emerald-700 dark:fill-emerald-400 font-semibold'
                      : isHovered
                        ? 'fill-slate-900 dark:fill-slate-100'
                        : 'fill-slate-500 dark:fill-slate-400'
                  }`}
                >
                  {MONTHS_2027[idx].short}
                </text>
              </g>
            );
          })}

          {/* Net Cashflow Overlay Line */}
          {netPathD && (
            <path
              d={netPathD}
              fill="none"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-amber-500 dark:stroke-amber-400 pointer-events-none"
            />
          )}

          {/* Net Cashflow Data Nodes */}
          {netPoints.map((pt, idx) =>
            pt.hasActivity ? (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 4.5 : 3}
                className="fill-amber-500 dark:fill-amber-400 stroke-white dark:stroke-[#10141B] pointer-events-none"
                strokeWidth={1.5}
              />
            ) : null,
          )}
        </svg>
      </div>
    </div>
  );
};
