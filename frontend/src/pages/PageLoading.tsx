/** Brand stripe only, while the first page's code loads; avoids a flash of unstyled content. */
export function PageLoading() {
  return (
    <div aria-busy="true" className="flex h-1.5">
      <span className="bg-logo-yellow flex-1" />
      <span className="bg-logo-green flex-1" />
      <span className="bg-logo-blue flex-1" />
    </div>
  );
}
