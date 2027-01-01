// Shown at once while a page's data loads, so the app never sits on a blank screen.
export default function Loading() {
  return (
    <div className="stack g24" role="status" aria-label="Loading">
      <div className="stack g8">
        <div className="skeleton" style={{ width: 180, height: 32 }} />
        <div className="skeleton" style={{ width: 260, height: 16 }} />
      </div>
      <div className="skeleton" style={{ height: 44, maxWidth: 520, animationDelay: '80ms' }} />
      <div className="stack g8">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton" style={{ height: 62, animationDelay: `${120 + i * 60}ms` }} />
        ))}
      </div>
    </div>
  );
}
