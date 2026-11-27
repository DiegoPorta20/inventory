const plural = (count: number, one: string, many: string): string =>
  `${new Intl.NumberFormat('es-PE').format(count)} ${count === 1 ? one : many}`;

const maxFrom = (details: unknown, key: string): number | null => {
  if (typeof details !== 'object' || details === null || Array.isArray(details)) return null;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

/** Friendly Spanish text for the plan-limit error codes; null for any other code. */
export function planLimitMessage(code: string | undefined, details: unknown): string | null {
  if (code === 'PRODUCT_LIMIT_REACHED') {
    const max = maxFrom(details, 'maxProducts');
    const limit =
      max === null ? 'un máximo de productos' : `hasta ${plural(max, 'producto', 'productos')}`;
    return `Tu plan permite ${limit}. No puedes agregar más; desactiva productos que no uses o pide ampliar tu plan al administrador del servicio.`;
  }
  if (code === 'USER_LIMIT_REACHED') {
    const max = maxFrom(details, 'maxUsers');
    const limit =
      max === null
        ? 'un máximo de usuarios activos'
        : `hasta ${plural(max, 'usuario activo', 'usuarios activos')}`;
    return `Tu plan permite ${limit}. Desactiva a otro usuario o pide ampliar tu plan al administrador del servicio.`;
  }
  return null;
}

/** "120 de 500 productos" for the products header. */
export function productUsageLabel(total: number, max: number): string {
  const format = new Intl.NumberFormat('es-PE');
  return `${format.format(total)} de ${format.format(max)} productos`;
}
