export default function Loading() {
  return (
    <div className="wrap section" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-6 h-5 w-32" />
      <div className="skeleton mb-4 h-12 w-full max-w-xl" />
      <div className="skeleton mb-10 h-5 w-full max-w-md" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="skeleton h-56" />
        <div className="skeleton h-56" />
        <div className="skeleton h-56" />
      </div>
    </div>
  );
}
