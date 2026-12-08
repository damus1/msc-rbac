interface Props {
  tipo: 'error' | 'ok';
  texto: string;
}

export function Mensaje({ tipo, texto }: Props) {
  return (
    <div className={tipo === 'error' ? 'msg msg-error' : 'msg msg-ok'} role={tipo === 'error' ? 'alert' : 'status'}>
      {texto}
    </div>
  );
}
