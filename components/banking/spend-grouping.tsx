import Link from "next/link";
import type { SpendGrouping, SpendSeries } from "@/lib/flow-report";
import { groupTokens } from "@/lib/money";
import "./spend-grouping.css";

const HABIT_SWATCH = {
  habitat: "var(--blue)",
  food: "var(--oxide)",
  transit: "var(--desk-ink-soft)",
  unclassified: "var(--desk-ink-faint)",
} as const;

const AXIS_SWATCH = [
  "var(--blue)",
  "var(--oxide)",
  "var(--desk-ink-soft)",
  "var(--desk-ink-faint)",
] as const;

function habitSwatch(key: string): string | undefined {
  if (
    key === "habitat" ||
    key === "food" ||
    key === "transit" ||
    key === "unclassified"
  ) {
    return HABIT_SWATCH[key];
  }
  return undefined;
}

function seriesSwatch(
  grouping: SpendGrouping,
  row: SpendSeries,
  index: number,
): string {
  const fallback = AXIS_SWATCH[index % AXIS_SWATCH.length] ?? "var(--blue)";
  if (grouping.axis === "habit") {
    return habitSwatch(row.key) ?? fallback;
  }
  return fallback;
}

function shareLabel(share: SpendSeries["share"]): string {
  const percent = share / 100;
  return `${percent % 1 === 0 ? percent.toFixed(0) : percent.toFixed(1)}%`;
}

function plotLabel(grouping: SpendGrouping): string {
  if (grouping.series.length === 0) {
    return "No outgoing spend to plot";
  }
  return grouping.series
    .map((row) => `${row.label} ${shareLabel(row.share)}`)
    .join(", ");
}

function seriesName(row: SpendSeries): string {
  return `${row.label}, ${shareLabel(row.share)}, −${groupTokens(row.amount)} MT`;
}

export function SpendGroupingPanel({
  grouping,
  title,
  copy,
  emptyCopy = "No outgoing spend on this register yet.",
}: {
  grouping: SpendGrouping;
  title: string;
  copy: string;
  emptyCopy?: string;
}) {
  return (
    <section className="desk-card">
      <div className="desk-card-heading">
        <div>
          <h2>{title}</h2>
          <p>
            {copy} {groupTokens(grouping.total)} MT posted out.
          </p>
        </div>
      </div>
      {grouping.series.length === 0 ? (
        <p className="reports-pending">{emptyCopy}</p>
      ) : (
        <>
          <p className="sr-only">{plotLabel(grouping)}</p>
          <div className="spend-plot">
            {grouping.series.map((row, index) => {
              const segStyle = {
                flexGrow: row.share,
                background: seriesSwatch(grouping, row, index),
              };
              if (row.href) {
                return (
                  <Link
                    key={row.key}
                    href={row.href}
                    className="spend-plot-seg"
                    style={segStyle}
                    aria-label={seriesName(row)}
                  />
                );
              }
              return (
                <span
                  key={row.key}
                  className="spend-plot-seg"
                  style={segStyle}
                  aria-hidden="true"
                />
              );
            })}
          </div>
          <ul className="spend-series">
            {grouping.series.map((row, index) => {
              const ink = seriesSwatch(grouping, row, index);
              const content = (
                <>
                  <span className="spend-swatch" style={{ background: ink }} />
                  <span>{row.label}</span>
                  <strong>
                    −{groupTokens(row.amount)} <small>MT</small>
                  </strong>
                  <span className="spend-share">{shareLabel(row.share)}</span>
                </>
              );
              return (
                <li key={row.key}>
                  {row.href ? (
                    <Link href={row.href} aria-label={seriesName(row)}>
                      {content}
                    </Link>
                  ) : (
                    <div className="spend-series-row">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
