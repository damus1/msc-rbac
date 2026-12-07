import { apiReal } from './cliente';
import { apiSimulada } from './simulado';

// VITE_API_SIMULADA=false en web/.env.local para usar la API .NET real.
export const usandoSimulada = import.meta.env.VITE_API_SIMULADA !== 'false';
export const api = usandoSimulada ? apiSimulada : apiReal;
export * from './tipos';
