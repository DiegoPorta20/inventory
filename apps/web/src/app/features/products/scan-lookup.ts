import { catchError, map, of, type Observable } from 'rxjs';

/**
 * What a USB scanner does: types the code and presses Enter. Resolves the id of the product whose
 * barcode or code is exactly `term`; null when there is none (or the lookup failed), so the caller
 * falls back to filtering the list.
 */
export function findScannedProductId(
  term: string,
  lookup: (code: string) => Observable<{ id: number }>,
): Observable<number | null> {
  const code = term.trim();
  if (!code) return of(null);
  return lookup(code).pipe(
    map((product) => product.id),
    catchError(() => of(null)),
  );
}
