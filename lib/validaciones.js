/** Validaciones compartidas para entradas de formularios y peticiones HTTP. */
export function crearErrorValidacion(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function validarTextoObligatorio(value, field, maxLength) {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized) throw crearErrorValidacion(400, `El campo ${field} es obligatorio.`);
  if (normalized.length > maxLength) throw crearErrorValidacion(400, `El campo ${field} admite hasta ${maxLength} caracteres.`);
  return normalized;
}

export function validarEntero(value, field, min = 0, max = 2_000_000_000) {
  // Rechaza cadenas vacías y booleanos: Number("") y Number(false) serían cero.
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") {
    throw crearErrorValidacion(400, `${field} debe ser un número entero válido.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw crearErrorValidacion(400, `${field} debe ser un número entero entre ${min} y ${max}.`);
  }
  return parsed;
}

export function validarOpcion(value, allowed, label) {
  if (!allowed.includes(value)) throw crearErrorValidacion(400, `${label} no es válido.`);
  return value;
}

export function validarFechaISO(value, field) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw crearErrorValidacion(400, `${field} debe tener el formato AAAA-MM-DD.`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const isRealDate = parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
  if (!isRealDate) throw crearErrorValidacion(400, `${field} debe ser una fecha real en formato AAAA-MM-DD.`);
  return value;
}

/**
 * Fecha "de hoy" según el navegador de la persona (cabecera X-Fecha-Local).
 * El servidor trabaja en UTC, que a ciertas horas ya es otro día para quien usa la app.
 * Se acepta solo un día real dentro de ±1 día de la fecha UTC (rango de husos horarios); si no, devuelve null.
 */
export function fechaLocalDelCliente(valor, ahora = new Date()) {
  if (typeof valor !== "string") return null;
  try { validarFechaISO(valor, "La fecha"); } catch { return null; }
  const base = Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate());
  const [y, m, d] = valor.split("-").map(Number);
  const dias = Math.abs(Date.UTC(y, m - 1, d) - base) / 86_400_000;
  return dias <= 1 ? valor : null;
}

export function normalizarTexto(value) {
  return String(value ?? "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
