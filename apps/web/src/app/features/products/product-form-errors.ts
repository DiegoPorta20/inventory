import { apiError, fieldErrors } from '../../core/http/api-utils';

export const BARCODE_PATTERN = /^[\x21-\x7E]*$/;
export const BARCODE_MAX_LENGTH = 64;

export const BARCODE_HINT =
  'Opcional. Lo que lee el lector USB al escanear; sin espacios, hasta 64 caracteres y único por producto.';

/** Messages for the server's field errors on a product, in Spanish and tied to the right control. */
export function productFieldErrors(error: unknown): Record<string, string> {
  const errors = fieldErrors(error);
  if (errors['barcode']) {
    errors['barcode'] = 'El código de barras no puede tener espacios ni caracteres especiales.';
  }

  const body = apiError(error);
  if (body?.code === 'CONFLICT') {
    if (/barcode/i.test(body.message ?? '')) {
      errors['barcode'] = 'Este código de barras ya pertenece a otro producto.';
    } else {
      errors['code'] = 'Ya existe un producto con este código.';
    }
  }
  return errors;
}
