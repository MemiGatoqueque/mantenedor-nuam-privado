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
import { EtiquetaCargando } from './Cargando.jsx';

const FACTORES_COMPLEMENTARIOS = TODOS_LOS_FACTORES.filter(
  (clave) => !FACTORES_SUMA_8_16.includes(clave)
);

const ESTADOS_PUBLICACION_OFICIAL = [
  { valor: 'VIGENTE', etiqueta: 'Vigente' },
  { valor: 'PUBLICADO', etiqueta: 'Publicado' },
  { valor: 'BORRADOR', etiqueta: 'Borrador' },
  { valor: 'RECTIFICADA', etiqueta: 'Rectificada' },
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
  layout = 'modal',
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
      if (FACTORES_COMPLEMENTARIOS.some((clave) => nuevosErrores[clave])) {
        setMostrarComplementarios(true);
      }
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

  const esPagina = layout === 'pagina';
  const esIngresoNuevo = !registroInicial;
  const excede = evaluacionEnVivo.excedeLimite;

  const etiquetaCampo =
    'block text-xs font-semibold uppercase tracking-wide text-slate-600';
  const claseInputBase =
    'mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100';

  const claseInputFijo = bloquearClaveEvento
    ? claseInputBase.replace(
        'disabled:bg-slate-100',
        'disabled:cursor-default disabled:appearance-none disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-600'
      )
    : claseInputBase;

  function claseInputFactor(clave, tieneError) {
    const base =
      'numeric-tabular mt-1 block w-full min-w-0 rounded-lg border px-3 py-2 text-right text-sm focus:outline-none focus:ring-2 disabled:bg-slate-100';
    if (tieneError) {
      return `${base} border-error bg-red-50/40 text-primary focus:border-error focus:ring-error/20`;
    }
    if (esFactorCero(valores[clave])) {
      return `${base} border-slate-300 bg-white text-slate-400 focus:border-accent focus:text-primary focus:ring-accent/20`;
    }
    return `${base} border-accent/50 bg-badge-bolsa-bg/40 font-semibold text-primary focus:border-accent focus:ring-accent/20`;
  }

  function limpiarFormulario() {
    setValores(crearEstadoInicial(null));
    setErroresCampo({});
    setErrorGeneral(null);
    setMostrarComplementarios(false);
    setMontoTotalCalc('');
    setMontosCalc(crearMontosCalculadoraVacios());
    setErrorCalculadora(null);
    setMensajeCalculadora(null);
  }

  const AVISOS_ESTADO_OFICIAL = {
    BORRADOR: {
      titulo: 'Borrador',
      texto:
        'Se guarda sin publicarse: las corredoras todavía no lo ven. Sus ajustes privados no se modifican.',
    },
    RECTIFICADA: {
      titulo: 'Rectificada',
      texto:
        'Corrige el valor oficial anterior y será visible para todas las corredoras. Sus ajustes privados no se modifican.',
    },
  };
  const avisoEstadoOficial = AVISOS_ESTADO_OFICIAL[valores.estado_publicacion] ?? {
    titulo: valores.estado_publicacion === 'PUBLICADO' ? 'Publicado' : 'Vigente',
    texto:
      'Se publica como valor oficial de Bolsa y será visible para todas las corredoras. Sus ajustes privados no se modifican.',
  };

  const notaEducativa =
    modo === 'oficial'
      ? 'Este registro se publicará como calificación oficial de Bolsa y quedará visible para todas las corredoras. Sus ajustes privados no se modifican.'
      : 'Este registro quedará guardado como ajuste privado de tu corredora, sin modificar los datos oficiales de Bolsa.';

  return (
    <form
      onSubmit={manejarSubmit}
      noValidate
      className={`grid grid-cols-1 gap-6 ${esPagina ? 'lg:grid-cols-[minmax(0,68fr)_minmax(0,32fr)] lg:items-start' : ''
        }`}
    >
      {/* Control de Validación: un único nodo en el DOM, reposicionado con CSS Grid */}
      <div
        className={
          esPagina
            ? 'contents lg:col-start-2 lg:row-start-1 lg:block lg:min-w-0 lg:space-y-4 lg:self-start lg:sticky lg:top-6 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-bg-surface lg:p-5 lg:shadow-sm'
            : 'contents'
        }
      >
        <div
          role={excede ? 'alert' : 'status'}
          className={`order-1 min-w-0 rounded-xl border p-3 shadow-sm transition-colors lg:p-4 ${esPagina ? 'max-lg:sticky max-lg:top-2 max-lg:z-10' : 'sticky top-2 z-10'
            } ${excede
              ? 'border-error bg-red-50 text-error'
              : 'border-slate-200 bg-bg-surface text-primary'
            }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <p className="whitespace-nowrap text-xs font-semibold uppercase tracking-wider">
              Control de Validación
            </p>
            {excede ? (
              <span className="numeric-tabular inline-block max-w-full break-words rounded-full bg-error px-2 py-0.5 text-[11px] font-semibold leading-tight text-white">
                Excedido en +{evaluacionEnVivo.exceso}
              </span>
            ) : (
              <span className="inline-block max-w-full rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold leading-tight text-success">
                Dentro del límite permitido
              </span>
            )}
          </div>

          <p className="mt-2">
            <span className="block text-xs font-medium text-slate-600">Suma F8–F16:</span>{' '}
            <span className="numeric-tabular flex flex-wrap items-baseline gap-x-2">
              <span className="text-xl font-semibold">{evaluacionEnVivo.suma}</span>{' '}
              <span className="text-xs font-medium text-slate-600">
                / {LIMITE_SUMA_FACTORES_8_16}
              </span>
            </span>
          </p>

          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full transition-all ${excede ? 'bg-error' : 'bg-success'}`}
              style={{ width: `${evaluacionEnVivo.porcentajeBarra}%` }}
            />
          </div>

          {excede ? (
            <p className="mt-2 text-xs font-medium text-error">
              La suma de los factores 8 al 16 supera 1.00000000. Ajusta los valores antes de poder
              guardar.
            </p>
          ) : (
            <p className="numeric-tabular mt-2 text-xs text-slate-600">
              Disponible: {evaluacionEnVivo.disponible}
            </p>
          )}
        </div>

        {esPagina && modo !== 'oficial' && (
          <p className="rounded-lg border border-accent/20 bg-badge-bolsa-bg/40 px-3 py-2.5 text-xs leading-relaxed text-badge-bolsa-text max-lg:hidden">
            {notaEducativa}
          </p>
        )}

        <div
          className={`order-3 ${esPagina
              ? 'flex flex-col-reverse gap-3 sm:flex-row sm:justify-end lg:flex-col-reverse lg:items-stretch'
              : 'flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end'
            }`}
        >
          {esIngresoNuevo && (
            <button
              type="button"
              onClick={limpiarFormulario}
              disabled={enviando}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-primary disabled:opacity-60"
            >
              Limpiar formulario
            </button>
          )}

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
            <EtiquetaCargando cargando={enviando} claro>{enviando ? 'Guardando...' : textoBotonGuardar}</EtiquetaCargando>
          </button>
        </div>
      </div>

      <div
        className={`order-2 min-w-0 space-y-6 ${esPagina ? 'lg:col-start-1 lg:row-start-1' : ''
          }`}
      >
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
            role="note"
            className="rounded-lg border border-badge-bolsa-text/20 bg-badge-bolsa-bg/40 px-4 py-3 text-xs text-badge-bolsa-text"
          >
            <span className="font-semibold">{avisoEstadoOficial.titulo}:</span>{' '}
            {avisoEstadoOficial.texto}
          </div>
        )}

        {errorGeneral && (
          <div
            role="alert"
            className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
          >
            {errorGeneral}
          </div>
        )}

        {/* Bloque 1: Identificación del evento */}
        <div className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
          <h2 className="border-b border-slate-100 pb-3 text-base font-semibold text-primary">
            1. Identificación del evento
          </h2>
          {bloquearClaveEvento && (
            <p className="mt-2 text-xs text-slate-500">Datos fijos del evento original</p>
          )}

          <div
            className={`mt-4 grid grid-cols-1 items-end gap-4 sm:grid-cols-2 ${
              modo === 'oficial' ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            }`}
          >
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="ft-instrumento" className={etiquetaCampo}>
                Instrumento Financiero
              </label>
              <select
                id="ft-instrumento"
                value={valores.instrumento_id}
                onChange={(e) => actualizarCampo('instrumento_id', e.target.value)}
                disabled={bloquearClaveEvento || enviando}
                aria-invalid={Boolean(erroresCampo.instrumento_id)}
                className={claseInputFijo}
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

            <div className="min-w-0">
              <label htmlFor="ft-ejercicio" className={etiquetaCampo}>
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
                className={`numeric-tabular ${claseInputFijo}`}
              />
              {erroresCampo.ejercicio_comercial && (
                <p className="mt-1 text-xs font-medium text-error">
                  {erroresCampo.ejercicio_comercial}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <label htmlFor="ft-secuencia" className={etiquetaCampo}>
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
                className={`numeric-tabular ${claseInputFijo}`}
              />
              {erroresCampo.secuencia_evento && (
                <p className="mt-1 text-xs font-medium text-error">
                  {erroresCampo.secuencia_evento}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <label htmlFor="ft-fecha-pago" className={etiquetaCampo}>
                Fecha de Pago
              </label>
              <input
                id="ft-fecha-pago"
                type="date"
                value={valores.fecha_pago}
                onChange={(e) => actualizarCampo('fecha_pago', e.target.value)}
                disabled={enviando}
                aria-invalid={Boolean(erroresCampo.fecha_pago)}
                className={`numeric-tabular ${claseInputBase}`}
              />
              {erroresCampo.fecha_pago && (
                <p className="mt-1 text-xs font-medium text-error">{erroresCampo.fecha_pago}</p>
              )}
            </div>

            <div className="min-w-0 sm:col-span-1">
              <label htmlFor="ft-monto-reajustado" className={etiquetaCampo}>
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
                className={`numeric-tabular text-right ${claseInputBase.replace('px-3', 'px-2')}`}
              />
              {erroresCampo.monto_reajustado && (
                <p className="mt-1 text-xs font-medium text-error">
                  {erroresCampo.monto_reajustado}
                </p>
              )}
            </div>

            {modo === 'oficial' && (
              <div className="min-w-0 sm:col-span-2">
                <label htmlFor="ft-estado-publicacion" className={etiquetaCampo}>
                  Estado de Publicación
                </label>
                <select
                  id="ft-estado-publicacion"
                  value={valores.estado_publicacion}
                  onChange={(e) => actualizarCampo('estado_publicacion', e.target.value)}
                  disabled={enviando}
                  aria-invalid={Boolean(erroresCampo.estado_publicacion)}
                  className={claseInputBase}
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
            <span>Calcular factores a partir de montos (opcional)</span>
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

        {/* Bloque 2: Factores tributarios principales F08–F16 */}
        <div className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
          <h2 className="text-base font-semibold text-primary">
            2. Factores tributarios principales (F08 – F16)
          </h2>
          <p className="mt-1 border-b border-slate-100 pb-3 text-xs text-slate-600">
            Ingresa los factores principales (hasta 8 decimales). Su suma no puede superar{' '}
            <span className="numeric-tabular">{LIMITE_SUMA_FACTORES_8_16}</span>.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FACTORES_SUMA_8_16.map((clave) => {
              const tieneError =
                Boolean(erroresCampo[clave]) || evaluacionEnVivo.camposInvalidos.includes(clave);
              return (
                <div key={clave} className="min-w-0">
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
                    className={claseInputFactor(clave, tieneError)}
                  />
                  {erroresCampo[clave] && (
                    <p className="mt-1 text-xs font-medium text-error">{erroresCampo[clave]}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bloque 3: Factores complementarios F17–F37 (acordeón) */}
        <div className="rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
          <button
            type="button"
            onClick={() => setMostrarComplementarios((prev) => !prev)}
            aria-expanded={mostrarComplementarios}
            aria-controls="ft-complementarios"
            className="flex w-full items-center justify-between gap-3 rounded-xl px-5 py-4 text-left transition-colors hover:bg-slate-50"
          >
            <span className="min-w-0">
              <span className="block text-base font-semibold text-primary">
                3. Factores complementarios (F17 – F37)
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <span>Opcional</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    cantidadComplementariosActivos > 0
                      ? 'rounded-full bg-badge-bolsa-bg px-2 py-0.5 font-semibold text-badge-bolsa-text'
                      : ''
                  }
                >
                  {cantidadComplementariosActivos > 0
                    ? cantidadComplementariosActivos === 1
                      ? '1 factor con valor'
                      : `${cantidadComplementariosActivos} factores con valor`
                    : 'Sin valores cargados'}
                </span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-accent">
              <span className="hidden sm:inline">
                {mostrarComplementarios ? 'Ocultar campos' : 'Mostrar campos'}
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className={`h-5 w-5 transition-transform ${mostrarComplementarios ? 'rotate-180' : ''}`}
              >
                <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  clipRule="evenodd"
                />
              </svg>
            </span>
          </button>

          {mostrarComplementarios && (
            <div
              id="ft-complementarios"
              className="grid grid-cols-1 gap-4 border-t border-slate-200 p-5 sm:grid-cols-2 lg:grid-cols-3"
            >
              {FACTORES_COMPLEMENTARIOS.map((clave) => (
                <div key={clave} className="min-w-0">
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
                    className={claseInputFactor(clave, Boolean(erroresCampo[clave]))}
                  />
                  {erroresCampo[clave] && (
                    <p className="mt-1 text-xs font-medium text-error">{erroresCampo[clave]}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
