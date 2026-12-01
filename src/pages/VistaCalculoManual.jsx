import { useState } from 'react';
import { Link } from 'react-router-dom';
import FormularioTributario from '../components/FormularioTributario.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useCalificaciones } from '../hooks/useCalificaciones.js';

export default function VistaCalculoManual() {
  const { razonSocial } = useAuth();
  const {
    instrumentos,
    cargando,
    error,
    guardarCalificacionParticular,
  } = useCalificaciones({ suscribirRealtime: false });

  const [registroGuardado, setRegistroGuardado] = useState(null);
  const [formKey, setFormKey] = useState(0);

  async function manejarGuardar(payload) {
    const resultado = await guardarCalificacionParticular(payload);
    if (resultado.ok) {
      const instrumento = instrumentos.find(
        (inst) => inst.instrumento_id === payload.instrumento_id
      );
      setRegistroGuardado({
        nemonico: instrumento?.nemonico ?? 'Instrumento',
        ejercicio_comercial: payload.ejercicio_comercial,
        secuencia_evento: payload.secuencia_evento,
        fecha_pago: payload.fecha_pago,
        monto_reajustado: payload.monto_reajustado,
      });
    }
    return resultado;
  }

  function manejarNuevoIngreso() {
    setRegistroGuardado(null);
    setFormKey((prev) => prev + 1);
  }

  return (
    <section className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
          Cálculo y Registro Manual
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Registra un ajuste tributario particular para{' '}
          <strong className="font-semibold text-primary">{razonSocial ?? 'tu corredora'}</strong>.
          El sistema valida automáticamente la precisión a 8 decimales.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
        >
          {error}
        </div>
      )}

      {registroGuardado ? (
        <div
          role="status"
          className="rounded-xl border border-success/30 bg-emerald-50 p-6 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-lg font-semibold text-success">
            <svg
              className="h-5 w-5 shrink-0 text-success"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                clipRule="evenodd"
              />
            </svg>
            <span>Calificación particular guardada correctamente</span>
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            El registro de{' '}
            <strong className="font-semibold text-primary">{registroGuardado.nemonico}</strong>{' '}
            (Ejercicio{' '}
            <span className="numeric-tabular">{registroGuardado.ejercicio_comercial}</span> · Sec.{' '}
            <span className="numeric-tabular">#{registroGuardado.secuencia_evento}</span> · Fecha{' '}
            <span className="numeric-tabular">{registroGuardado.fecha_pago}</span>) quedó vigente en
            el sistema con monto reajustado{' '}
            <span className="numeric-tabular font-semibold">
              {registroGuardado.monto_reajustado}
            </span>
            .
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary"
            >
              Volver al Dashboard
            </Link>
            <button
              type="button"
              onClick={manejarNuevoIngreso}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-slate-50"
            >
              Ingresar otro registro
            </button>
          </div>
        </div>
      ) : cargando && instrumentos.length === 0 ? (
        <div
          aria-busy="true"
          className="rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-sm"
        >
          <div className="space-y-3">
            <div className="h-6 w-56 animate-pulse rounded bg-slate-200" />
            <div className="h-12 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-32 w-full animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ) : (
        <FormularioTributario
          key={formKey}
          modo="particular"
          layout="pagina"
          instrumentos={instrumentos}
          onGuardar={manejarGuardar}
          textoBotonGuardar="Calcular y Guardar"
        />
      )}
    </section>
  );
}
