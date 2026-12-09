/** Fecha legible en Chile. Acepta 'AAAA-MM-DD' (sin hora, se toma a mediodía para evitar desfases) o ISO 8601. */
export const fecha = (iso: string) =>
  new Date(iso + (iso.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-CL');

/** Tamaño de archivo legible (KB o MB). */
export const tamano = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Fecha AAAA-MM-DD a N días desde hoy. */
export const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
