import { apiReal } from './cliente';
import { apiSimulada } from './simulado';

// La API simulada se usa SOLO si web/.env.local dice VITE_API_SIMULADA=true.
// Sin esa línea (por ejemplo, en el servidor) el portal siempre llama a la API .NET real.
export const usandoSimulada = import.meta.env.VITE_API_SIMULADA === 'true';
export const api = usandoSimulada ? apiSimulada : apiReal;
export * from './tipos';
