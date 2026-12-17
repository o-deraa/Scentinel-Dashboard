// One icon system: 24px frame, 1.6 stroke, currentColor, no fills except dots.
// Kept inline so the bundle gains no icon dependency.
const PATHS: Record<string, string[]> = {
  overview: ["M4 18a8 8 0 1 1 16 0", "M12 18l4.2-6.4"],
  live: ["M2.5 12.5h3.2l2.3-6 3.6 12 2.5-7.4 1.7 3.4h5.7"],
  architecture: ["M3.5 20.5V9.2L12 3.8l8.5 5.4v11.3", "M9.2 20.5v-6.2h5.6v6.2", "M3.5 20.5h17"],
  flame: ["M12 3.2c3.1 3.3 5.1 6.1 5.1 8.9a5.1 5.1 0 0 1-10.2 0c0-2.8 2-5.6 5.1-8.9z",
          "M12 13.4c1.1 1.2 1.7 2.2 1.7 3.1a1.7 1.7 0 0 1-3.4 0c0-.9.6-1.9 1.7-3.1z"],
  diagnostics: ["M8.5 8.5h7v7h-7z", "M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5"],
  testing: ["M8 4h8", "M9.5 4v6.5L6 18.5A1.6 1.6 0 0 0 7.4 21h9.2a1.6 1.6 0 0 0 1.4-2.5L14.5 10.5V4"],
  collection: ["M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z"],
  datasets: ["M4 6.5h16M4 12h16M4 17.5h10"],
  training: ["M4 4v16h16", "M7.5 15.5l4-4.5 3 2.5 5-6.5"],
  registry: ["M12 3l7.5 4.2v9.6L12 21l-7.5-4.2V7.2L12 3z", "M4.5 7.2L12 11.5l7.5-4.3M12 11.5V21"],
  alarm: ["M12 4.5L21 19.5H3L12 4.5z", "M12 10v4.4", "M12 16.8v.6"],
  settings: ["M4 8h8.5M17.5 8H20M4 16h4.5M13.5 16H20"],
  logout: ["M15 5h3.5A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5H15", "M11 8l-4 4 4 4M7 12h9"],
  refresh: ["M20 12a8 8 0 1 1-2.6-5.9", "M20 4v5h-5"],
  close: ["M6 6l12 12M18 6L6 18"],
  menu: ["M4 7h16M4 12h16M4 17h16"],
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
         aria-hidden="true" focusable="false">
      {PATHS[name]?.map((d) => <path key={d} d={d} />)}
      {name === "collection" && <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />}
      {name === "settings" && (
        <>
          <circle cx="15" cy="8" r="2.2" />
          <circle cx="11" cy="16" r="2.2" />
        </>
      )}
    </svg>
  );
}
