import { api, usandoSimulada } from '../api';

// Buzón de prueba: solo en modo simulado muestra los correos que "se enviaron", con su enlace.
// Con la API real los correos llegan a Mailpit (http://localhost:8025) o al correo de la empresa.
export function BuzonPrueba({ para }: { para?: string }) {
  if (!usandoSimulada) return null;
  const correos = (api.buzonSimulado?.() ?? []).filter((c) => !para || c.para === para.trim().toLowerCase());
  if (correos.length === 0) return null;

  return (
    <section className="tarjeta buzon">
      <h2>Buzón de prueba (solo modo simulado)</h2>
      {correos.map((c) => (
        <p key={c.token}>
          Para <strong>{c.para}</strong>: {c.asunto}. <a href={`#${c.tipo}=${c.token}`}>Abrir el enlace</a>
        </p>
      ))}
    </section>
  );
}
