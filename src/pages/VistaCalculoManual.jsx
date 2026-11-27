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
      <header className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
              Cálculo y Registro Manual
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Ingresa una calificación tributaria particular para{' '}
              <strong className="font-semibold text-primary">
                {razonSocial ?? 'tu corredora'}
              </strong>{' '}
              con control exacto de 8 decimales mediante Decimal.js.
            </p>
          </div>

          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-slate-50"
          >
            Volver al Dashboard
          </Link>
        </div>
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
          <h2 className="text-lg font-semibold text-success">
            Calificación particular guardada correctamente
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
          instrumentos={instrumentos}
          onGuardar={manejarGuardar}
          textoBotonGuardar="Calcular y Guardar"
        />
      )}
    </section>
  );
}
