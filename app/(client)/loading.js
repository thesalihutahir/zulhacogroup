export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[640px]" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-11 w-11 !rounded-full" />
      <div className="skeleton mb-5 mt-5 h-8 w-56" />
      <div className="skeleton mb-3 h-36 !rounded-[28px]" />
      <div className="skeleton h-52 !rounded-[24px]" />
    </div>
  );
}
