/** S3 Loading: the shape of the page, so nothing jumps when content arrives. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-2/3" />
      <div className="skeleton h-4 w-1/2" />
      <div className="skeleton h-36" />
      <div className="skeleton h-24" />
      <div className="skeleton h-24" />
    </div>
  );
}
