import { useEffect, useMemo, useState } from 'react';
import {
  FACTORES_SUMA_8_16,
  LIMITE_SUMA_FACTORES_8_16,
  TODOS_LOS_FACTORES,
  calcularFactoresProporcionales,
  esFactorCero,
  esquemaRegistroManual,
  evaluarSumaFactores8a16EnVivo,
  formatearDecimalTributario,
} from '../utils/validadorTributario.js';

const FACTORES_COMPLEMENTARIOS = TODOS_LOS_FACTORES.filter(
  (clave) => !FACTORES_SUMA_8_16.includes(clave)
);

const ESTADOS_PUBLICACION_OFICIAL = [
  { valor: 'VIGENTE', etiqueta: 'VIGENTE (Por defecto BD)' },
  { valor: 'PUBLICADO', etiqueta: 'PUBLICADO' },
  { valor: 'BORRADOR', etiqueta: 'BORRADOR' },
  { valor: 'RECTIFICADA', etiqueta: 'RECTIFICADA' },
];

function etiquetaFactor(clave) {
  return `Factor ${clave.replace('factor_', '')}`;
}

function crearEstadoInicial(registroInicial) {
  const base = {
    instrumento_id: registroInicial?.instrumento_id ?? '',
    ejercicio_comercial:
      registroInicial?.ejercicio_comercial !== undefined &&
      registroInicial?.ejercicio_comercial !== null
        ? String(registroInicial.ejercicio_comercial)
        : String(new Date().getFullYear()),
    secuencia_evento:
      registroInicial?.secuencia_evento !== undefined &&
      registroInicial?.secuencia_evento !== null
        ? String(registroInicial.secuencia_evento)
        : '1',
    fecha_pago: registroInicial?.fecha_pago ?? '',
    monto_reajustado: registroInicial
      ? formatearDecimalTributario(registroInicial.monto_reajustado)
      : '0.00000000',
    estado_publicacion: registroInicial?.estado_publicacion ?? 'VIGENTE',
  };

  for (const clave of TODOS_LOS_FACTORES) {
    base[clave] = registroInicial
      ? formatearDecimalTributario(registroInicial[clave])
      : '0.00000000';
  }

  return base;
}

function crearMontosCalculadoraVacios() {
  const montos = {};
  for (const clave of TODOS_LOS_FACTORES) {
    montos[clave] = '';
  }
  return montos;
}

export default function FormularioTributario({
  modo = 'particular',
  registroInicial = null,
  instrumentos = [],
  onGuardar,
  onCancelar = null,
  textoBotonGuardar = 'Calcular y Guardar',
}) {
  const [valores, setValores] = useState(() => crearEstadoInicial(registroInicial));
  const [erroresCampo, setErroresCampo] = useState({});
  const [errorGeneral, setErrorGeneral] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const [mostrarComplementarios, setMostrarComplementarios] = useState(() =>
    FACTORES_COMPLEMENTARIOS.some(
      (clave) => registroInicial && !esFactorCero(registroInicial[clave])
    )
  );
  const [mostrarCalculadora, setMostrarCalculadora] = useState(false);
  const [montoTotalCalc, setMontoTotalCalc] = useState('');
  const [montosCalc, setMontosCalc] = useState(crearMontosCalculadoraVacios);
  const [incluirComplementariosCalc, setIncluirComplementariosCalc] = useState(false);
  const [errorCalculadora, setErrorCalculadora] = useState(null);
  const [mensajeCalculadora, setMensajeCalculadora] = useState(null);

  useEffect(() => {
    setValores(crearEstadoInicial(registroInicial));
    setErroresCampo({});
    setErrorGeneral(null);
    setMostrarComplementarios(
      FACTORES_COMPLEMENTARIOS.some(
        (clave) => registroInicial && !esFactorCero(registroInicial[clave])
      )
    );
  }, [registroInicial, modo]);

  const esAjusteDesdeOficial =
    modo === 'particular' &&
    Boolean(registroInicial?.calif_oficial_id) &&
    !registroInicial?.calif_particular_id;
  const esEdicionParticular =
    modo === 'particular' && Boolean(registroInicial?.calif_particular_id);
  const esEdicionOficial =
    modo === 'oficial' && Boolean(registroInicial?.calif_oficial_id);
  const bloquearClaveEvento =
    esAjusteDesdeOficial || esEdicionParticular || esEdicionOficial;

  const opcionesEstadoPublicacion = useMemo(() => {
    const actual = valores.estado_publicacion;
    if (
      actual &&
      !ESTADOS_PUBLICACION_OFICIAL.some((item) => item.valor === actual)
    ) {
      return [...ESTADOS_PUBLICACION_OFICIAL, { valor: actual, etiqueta: actual }];
    }
    return ESTADOS_PUBLICACION_OFICIAL;
  }, [valores.estado_publicacion]);

  const evaluacionEnVivo = useMemo(() => evaluarSumaFactores8a16EnVivo(valores), [valores]);

  const cantidadComplementariosActivos = useMemo(
    () =>
      FACTORES_COMPLEMENTARIOS.filter((clave) => !esFactorCero(valores[clave])).length,
    [valores]
  );

  function actualizarCampo(campo, valor) {
    setValores((prev) => ({
      ...prev,
      [campo]: valor,
    }));
    setErroresCampo((prev) => {
      if (!prev[campo]) {
        return prev;
      }
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
    if (errorGeneral) {
      setErrorGeneral(null);
    }
  }

  function normalizarAlPerderFoco(campo) {
    const actual = valores[campo];
    if (typeof actual !== 'string') {
      return;
    }
    const limpio = actual.trim();
    if (limpio === '') {
      if (campo !== 'monto_reajustado') {
        actualizarCampo(campo, '0.00000000');
      }
      return;
    }
    if (/^\d+(\.\d+)?$/.test(limpio)) {
      actualizarCampo(campo, formatearDecimalTributario(limpio, limpio));
    }
  }

  function manejarAplicarCalculadora() {
    setErrorCalculadora(null);
    setMensajeCalculadora(null);

    const factoresObjetivo = incluirComplementariosCalc
      ? TODOS_LOS_FACTORES
      : FACTORES_SUMA_8_16;

    const montosActivos = {};
    for (const clave of factoresObjetivo) {
      const montoTexto = montosCalc[clave];
      if (typeof montoTexto === 'string' && montoTexto.trim() !== '') {
        montosActivos[clave] = montoTexto.trim();
      }
    }

    if (Object.keys(montosActivos).length === 0) {
      setErrorCalculadora(
        'Ingresa al menos un monto de factor para calcular su proporción.'
      );
      return;
    }

    try {
      const calculados = calcularFactoresProporcionales(montosActivos, montoTotalCalc);
      setValores((prev) => ({
        ...prev,
        ...calculados,
      }));
      if (incluirComplementariosCalc) {
        setMostrarComplementarios(true);
      }
      setMensajeCalculadora(
        `Se aplicaron ${Object.keys(calculados).length} factores proporcionales con 8 decimales exactos.`
      );
      setErrorGeneral(null);
    } catch (err) {
      setErrorCalculadora(err.message);
    }
  }

  async function manejarSubmit(event) {
    event.preventDefault();
    setErrorGeneral(null);
    setErroresCampo({});

    if (evaluacionEnVivo.excedeLimite) {
      setErrorGeneral(
        `La suma de los factores 8 al 16 (${evaluacionEnVivo.suma}) supera el máximo permitido de ${LIMITE_SUMA_FACTORES_8_16}.`
      );
      return;
    }

    const validacion = esquemaRegistroManual.safeParse(valores);
    if (!validacion.success) {
      const nuevosErrores = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path?.[0];
        if (campo && !nuevosErrores[campo]) {
          nuevosErrores[campo] = issue.message;
        }
      }
      setErroresCampo(nuevosErrores);
      setErrorGeneral(
        validacion.error.issues?.[0]?.message ||
          'Revisa los campos con error antes de guardar.'
      );
      return;
    }

    if (typeof onGuardar !== 'function') {
      return;
    }

    const payload = {
      ...validacion.data,
      calif_particular_id: registroInicial?.calif_particular_id ?? null,
      calif_oficial_id: registroInicial?.calif_oficial_id ?? null,
    };

    if (modo === 'oficial') {
      payload.estado_publicacion = valores.estado_publicacion || 'VIGENTE';
    }

    setEnviando(true);
    try {
      const resultado = await onGuardar(payload);
      if (resultado && !resultado.ok) {
        if (resultado.erroresCampo && Object.keys(resultado.erroresCampo).length > 0) {
          setErroresCampo(resultado.erroresCampo);
        }
        setErrorGeneral(
          resultado.error || 'No fue posible guardar la calificación tributaria.'
        );
      }
    } finally {
      setEnviando(false);
    }
  }

  const botonDeshabilitado =
    enviando || evaluacionEnVivo.excedeLimite || instrumentos.length === 0;

  return (
    <form onSubmit={manejarSubmit} noValidate className="space-y-6">
      {esAjusteDesdeOficial && (
        <div
          role="status"
          className="rounded-lg border border-accent/30 bg-badge-bolsa-bg/50 px-4 py-3 text-sm text-badge-bolsa-text"
        >
          <p className="font-semibold">Creando ajuste particular sobre calificación oficial</p>
          <p className="mt-0.5 text-xs">
            El registro oficial publicado por Bolsa permanecerá intacto. Tu ajuste prevalecerá en el
            Dashboard únicamente para tu corredora.
          </p>
        </div>
      )}

      {modo === 'oficial' && (
        <div
          role="status"
          className="rounded-lg border border-badge-bolsa-text/20 bg-badge-bolsa-bg/40 px-4 py-3 text-sm text-badge-bolsa-text"
        >
          <p className="font-semibold">
            {esEdicionOficial
              ? 'Editando calificación tributaria oficial de Bolsa'
              : 'Nueva calificación tributaria oficial de Bolsa'}
          </p>
          <p className="mt-0.5 text-xs">
            Los cambios se registran exclusivamente en{' '}
            <code className="font-mono">calificacion_oficial</code> (estado por defecto:{' '}
            <code className="font-mono">VIGENTE</code>) y nunca sobrescriben los ajustes privados
            de las corredoras.
          </p>
        </div>
      )}

      {/* Contador en vivo FB-03 siempre visible */}
      <div
        role={evaluacionEnVivo.excedeLimite ? 'alert' : 'status'}
        className={`sticky top-2 z-10 rounded-xl border p-4 shadow-sm transition-colors ${
          evaluacionEnVivo.excedeLimite
            ? 'border-error bg-red-50 text-error'
            : 'border-slate-200 bg-bg-surface text-primary'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider">
              Control Tributario en Vivo (F8–F16 ≤ {LIMITE_SUMA_FACTORES_8_16})
            </p>
            <p className="numeric-tabular mt-1 text-lg font-semibold">
              Suma F8–F16: {evaluacionEnVivo.suma} / {LIMITE_SUMA_FACTORES_8_16}
            </p>
          </div>

          <div className="text-right">
            {evaluacionEnVivo.excedeLimite ? (
              <span className="numeric-tabular inline-flex items-center rounded-full bg-error px-3 py-1 text-xs font-semibold text-white">
                Excedido en +{evaluacionEnVivo.exceso}
              </span>
            ) : (
              <span className="numeric-tabular inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-success">
                Disponible: {evaluacionEnVivo.disponible}
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full transition-all ${
              evaluacionEnVivo.excedeLimite ? 'bg-error' : 'bg-success'
            }`}
            style={{ width: `${evaluacionEnVivo.porcentajeBarra}%` }}
          />
        </div>

        {evaluacionEnVivo.excedeLimite && (
          <p className="mt-2 text-xs font-medium text-error">
            La suma de los factores 8 al 16 supera 1.00000000. Ajusta los valores antes de poder
            guardar.
          </p>
        )}
      </div>

      {errorGeneral && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
        >
          {errorGeneral}
        </div>
      )}

      {/* Datos generales del evento */}
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <h2 className="text-base font-semibold text-primary">
          Identificación del Instrumento y Evento
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="md:col-span-2 lg:col-span-1">
            <label
              htmlFor="ft-instrumento"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Instrumento Financiero
            </label>
            <select
              id="ft-instrumento"
              value={valores.instrumento_id}
              onChange={(e) => actualizarCampo('instrumento_id', e.target.value)}
              disabled={bloquearClaveEvento || enviando}
              aria-invalid={Boolean(erroresCampo.instrumento_id)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            >
              <option value="">Selecciona un instrumento...</option>
              {instrumentos.map((inst) => (
                <option key={inst.instrumento_id} value={inst.instrumento_id}>
                  {inst.nemonico} — {inst.descripcion} ({inst.mercado_codigo})
                </option>
              ))}
            </select>
            {erroresCampo.instrumento_id && (
              <p className="mt-1 text-xs font-medium text-error">{erroresCampo.instrumento_id}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="ft-ejercicio"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Ejercicio Comercial (Año)
            </label>
            <input
              id="ft-ejercicio"
              type="text"
              inputMode="numeric"
              value={valores.ejercicio_comercial}
              onChange={(e) => actualizarCampo('ejercicio_comercial', e.target.value)}
              disabled={bloquearClaveEvento || enviando}
              aria-invalid={Boolean(erroresCampo.ejercicio_comercial)}
              placeholder="2025"
              className="numeric-tabular mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            />
            {erroresCampo.ejercicio_comercial && (
              <p className="mt-1 text-xs font-medium text-error">
                {erroresCampo.ejercicio_comercial}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="ft-secuencia"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Secuencia del Evento
            </label>
            <input
              id="ft-secuencia"
              type="text"
              inputMode="numeric"
              value={valores.secuencia_evento}
              onChange={(e) => actualizarCampo('secuencia_evento', e.target.value)}
              disabled={bloquearClaveEvento || enviando}
              aria-invalid={Boolean(erroresCampo.secuencia_evento)}
              placeholder="1001"
              className="numeric-tabular mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            />
            {erroresCampo.secuencia_evento && (
              <p className="mt-1 text-xs font-medium text-error">
                {erroresCampo.secuencia_evento}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="ft-fecha-pago"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Fecha de Pago
            </label>
            <input
              id="ft-fecha-pago"
              type="date"
              value={valores.fecha_pago}
              onChange={(e) => actualizarCampo('fecha_pago', e.target.value)}
              disabled={enviando}
              aria-invalid={Boolean(erroresCampo.fecha_pago)}
              className="numeric-tabular mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            />
            {erroresCampo.fecha_pago && (
              <p className="mt-1 text-xs font-medium text-error">{erroresCampo.fecha_pago}</p>
            )}
          </div>

          <div className={modo === 'oficial' ? 'md:col-span-1' : 'md:col-span-2'}>
            <label
              htmlFor="ft-monto-reajustado"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Monto Reajustado (8 decimales)
            </label>
            <input
              id="ft-monto-reajustado"
              type="text"
              inputMode="decimal"
              value={valores.monto_reajustado}
              onChange={(e) => actualizarCampo('monto_reajustado', e.target.value)}
              onBlur={() => normalizarAlPerderFoco('monto_reajustado')}
              disabled={enviando}
              aria-invalid={Boolean(erroresCampo.monto_reajustado)}
              placeholder="0.00000000"
              className="numeric-tabular mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            />
            {erroresCampo.monto_reajustado && (
              <p className="mt-1 text-xs font-medium text-error">
                {erroresCampo.monto_reajustado}
              </p>
            )}
          </div>

          {modo === 'oficial' && (
            <div>
              <label
                htmlFor="ft-estado-publicacion"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Estado de Publicación
              </label>
              <select
                id="ft-estado-publicacion"
                value={valores.estado_publicacion}
                onChange={(e) => actualizarCampo('estado_publicacion', e.target.value)}
                disabled={enviando}
                aria-invalid={Boolean(erroresCampo.estado_publicacion)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
              >
                {opcionesEstadoPublicacion.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
              {erroresCampo.estado_publicacion && (
                <p className="mt-1 text-xs font-medium text-error">
                  {erroresCampo.estado_publicacion}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Calculadora asistida por montos (opcional) */}
      <div className="rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
        <button
          type="button"
          onClick={() => setMostrarCalculadora((prev) => !prev)}
          aria-expanded={mostrarCalculadora}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-slate-50"
        >
          <span>Calculadora asistida por montos (opcional · Decimal.js)</span>
          <span className="text-xs font-medium text-accent">
            {mostrarCalculadora ? 'Ocultar' : 'Abrir calculadora'}
          </span>
        </button>

        {mostrarCalculadora && (
          <div className="border-t border-slate-200 px-5 py-4">
            <p className="text-xs text-slate-600">
              Ingresa el monto total distribuido y el monto asociado a cada factor; el sistema
              calculará automáticamente la proporción exacta a 8 decimales.
            </p>

            {errorCalculadora && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-xs text-error"
              >
                {errorCalculadora}
              </div>
            )}

            {mensajeCalculadora && (
              <div
                role="status"
                className="mt-3 rounded-lg border border-success/30 bg-emerald-50 px-3 py-2 text-xs font-medium text-success"
              >
                {mensajeCalculadora}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="calc-monto-total"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Monto Total de Distribución
                </label>
                <input
                  id="calc-monto-total"
                  type="text"
                  inputMode="decimal"
                  value={montoTotalCalc}
                  onChange={(e) => setMontoTotalCalc(e.target.value)}
                  placeholder="Ej: 1000000"
                  className="numeric-tabular mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
              <button
                type="button"
                onClick={() => setMontoTotalCalc(valores.monto_reajustado)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-slate-50"
              >
                Usar Monto Reajustado
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(incluirComplementariosCalc ? TODOS_LOS_FACTORES : FACTORES_SUMA_8_16).map(
                (clave) => (
                  <div key={`calc-${clave}`}>
                    <label
                      htmlFor={`calc-${clave}`}
                      className="block text-xs font-medium text-slate-600"
                    >
                      Monto {etiquetaFactor(clave)}
                    </label>
                    <input
                      id={`calc-${clave}`}
                      type="text"
                      inputMode="decimal"
                      value={montosCalc[clave]}
                      onChange={(e) =>
                        setMontosCalc((prev) => ({
                          ...prev,
                          [clave]: e.target.value,
                        }))
                      }
                      placeholder="0"
                      className="numeric-tabular mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                    />
                  </div>
                )
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={incluirComplementariosCalc}
                  onChange={(e) => setIncluirComplementariosCalc(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-accent focus:ring-accent"
                />
                Incluir montos para Factores 17–37
              </label>

              <button
                type="button"
                onClick={manejarAplicarCalculadora}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent"
              >
                Calcular y aplicar factores
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Factores 08 al 16 */}
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-primary">
              Factores Tributarios 08 al 16
            </h2>
            <p className="text-xs text-slate-600">
              Ingresa valores no negativos con hasta 8 decimales exactos.
            </p>
          </div>
          <span className="numeric-tabular text-xs font-semibold text-slate-600">
            Máximo acumulado: {LIMITE_SUMA_FACTORES_8_16}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FACTORES_SUMA_8_16.map((clave) => {
            const tieneError =
              Boolean(erroresCampo[clave]) || evaluacionEnVivo.camposInvalidos.includes(clave);
            return (
              <div key={clave}>
                <label
                  htmlFor={`ft-${clave}`}
                  className="block text-xs font-semibold text-primary"
                >
                  {etiquetaFactor(clave)}
                </label>
                <input
                  id={`ft-${clave}`}
                  type="text"
                  inputMode="decimal"
                  value={valores[clave]}
                  onChange={(e) => actualizarCampo(clave, e.target.value)}
                  onBlur={() => normalizarAlPerderFoco(clave)}
                  disabled={enviando}
                  aria-invalid={tieneError}
                  placeholder="0.00000000"
                  className={`numeric-tabular mt-1 block w-full rounded-lg border px-3 py-2 text-sm text-primary focus:outline-none focus:ring-2 disabled:bg-slate-100 ${
                    tieneError
                      ? 'border-error bg-red-50/40 focus:border-error focus:ring-error/20'
                      : 'border-slate-300 bg-white focus:border-accent focus:ring-accent/20'
                  }`}
                />
                {erroresCampo[clave] && (
                  <p className="mt-1 text-xs font-medium text-error">{erroresCampo[clave]}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Acordeón de factores complementarios 17 al 37 */}
      <div className="rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
        <button
          type="button"
          onClick={() => setMostrarComplementarios((prev) => !prev)}
          aria-expanded={mostrarComplementarios}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-slate-50"
        >
          <span className="flex flex-wrap items-center gap-2">
            <span>Factores Complementarios 17 al 37 (opcionales)</span>
            {cantidadComplementariosActivos > 0 && (
              <span className="rounded-full bg-badge-bolsa-bg px-2 py-0.5 text-[11px] font-semibold text-badge-bolsa-text">
                {cantidadComplementariosActivos} con valor
              </span>
            )}
          </span>
          <span className="text-xs font-medium text-accent">
            {mostrarComplementarios ? 'Contraer' : 'Expandir (21 factores)'}
          </span>
        </button>

        {mostrarComplementarios && (
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {FACTORES_COMPLEMENTARIOS.map((clave) => (
              <div key={clave}>
                <label
                  htmlFor={`ft-${clave}`}
                  className="block text-xs font-semibold text-slate-600"
                >
                  {etiquetaFactor(clave)}
                </label>
                <input
                  id={`ft-${clave}`}
                  type="text"
                  inputMode="decimal"
                  value={valores[clave]}
                  onChange={(e) => actualizarCampo(clave, e.target.value)}
                  onBlur={() => normalizarAlPerderFoco(clave)}
                  disabled={enviando}
                  aria-invalid={Boolean(erroresCampo[clave])}
                  placeholder="0.00000000"
                  className="numeric-tabular mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
                />
                {erroresCampo[clave] && (
                  <p className="mt-1 text-xs font-medium text-error">{erroresCampo[clave]}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Botonera final */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        {typeof onCancelar === 'function' && (
          <button
            type="button"
            onClick={onCancelar}
            disabled={enviando}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            Cancelar
          </button>
        )}

        <button
          type="submit"
          disabled={botonDeshabilitado}
          className="inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-primary focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
        >
          {enviando ? 'Guardando...' : textoBotonGuardar}
        </button>
      </div>
    </form>
  );
}
