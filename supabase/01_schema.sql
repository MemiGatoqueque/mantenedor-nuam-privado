-- =============================================================================
-- Mantenedor de Calificaciones Tributarias — nuam Exchange
-- Fase 1 — Script 01: Esquema Relacional PostgreSQL (3FN), Restricciones CHECK e Índices
-- Idempotente y ordenado para ejecución en Supabase SQL Editor.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tabla: corredora
-- Entidades corredoras de bolsa aisladas bajo modelo multi-tenant (corredora_id).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.corredora (
  corredora_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rut_entidad VARCHAR(15) NOT NULL UNIQUE,
  razon_social VARCHAR(150) NOT NULL,
  activa BOOLEAN NOT NULL DEFAULT TRUE
);

-- -----------------------------------------------------------------------------
-- 2. Tabla: usuario_perfil
-- Extiende auth.users con rol RBAC y pertenencia obligatoria a corredora si rol = 'corredor'.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.usuario_perfil (
  usuario_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  corredora_id UUID NULL REFERENCES public.corredora(corredora_id) ON DELETE RESTRICT,
  rol VARCHAR(20) NOT NULL,
  nombre_completo VARCHAR(120) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_usuario_perfil_rol CHECK (
    rol IN ('corredor', 'admin_bolsa', 'auditor')
  ),
  CONSTRAINT chk_usuario_perfil_corredora_rol CHECK (
    (rol = 'corredor' AND corredora_id IS NOT NULL)
    OR (rol IN ('admin_bolsa', 'auditor') AND corredora_id IS NULL)
  )
);

-- -----------------------------------------------------------------------------
-- 3. Tabla: tipo_mercado
-- Catálogo normalizado de mercados bursátiles (ACCIONES, CFI, FFMM).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tipo_mercado (
  mercado_id SMALLINT PRIMARY KEY,
  codigo VARCHAR(20) NOT NULL UNIQUE,
  nombre VARCHAR(80) NOT NULL
);

-- -----------------------------------------------------------------------------
-- 4. Tabla: instrumento_financiero
-- Catálogo de instrumentos cotizados asociados a un tipo de mercado.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.instrumento_financiero (
  instrumento_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mercado_id SMALLINT NOT NULL REFERENCES public.tipo_mercado(mercado_id) ON DELETE RESTRICT,
  nemonico VARCHAR(30) NOT NULL UNIQUE,
  isin VARCHAR(20),
  descripcion VARCHAR(150) NOT NULL
);

-- -----------------------------------------------------------------------------
-- 5. Tabla: calificacion_oficial
-- Calificaciones tributarias oficiales publicadas por la Bolsa (Factor 8 a Factor 37).
-- Precisión exacta NUMERIC(18,8) y regla Suma(F8..F16) <= 1.00000000.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.calificacion_oficial (
  calif_oficial_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instrumento_id UUID NOT NULL REFERENCES public.instrumento_financiero(instrumento_id) ON DELETE RESTRICT,
  ejercicio_comercial SMALLINT NOT NULL,
  secuencia_evento INTEGER NOT NULL,
  fecha_pago DATE NOT NULL,
  monto_reajustado NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_08 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_09 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_10 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_11 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_12 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_13 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_14 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_15 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_16 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_17 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_18 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_19 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_20 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_21 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_22 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_23 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_24 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_25 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_26 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_27 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_28 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_29 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_30 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_31 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_32 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_33 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_34 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_35 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_36 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_37 NUMERIC(18,8) NOT NULL DEFAULT 0,
  estado_publicacion VARCHAR(20) NOT NULL DEFAULT 'VIGENTE',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_por UUID NULL REFERENCES public.usuario_perfil(usuario_id) ON DELETE SET NULL,
  CONSTRAINT uq_calificacion_oficial_evento UNIQUE (instrumento_id, ejercicio_comercial, secuencia_evento),
  CONSTRAINT chk_calificacion_oficial_ejercicio CHECK (ejercicio_comercial BETWEEN 1990 AND 2100),
  CONSTRAINT chk_calificacion_oficial_secuencia CHECK (secuencia_evento > 0),
  CONSTRAINT chk_calificacion_oficial_no_negativos CHECK (
    monto_reajustado >= 0
    AND factor_08 >= 0 AND factor_09 >= 0 AND factor_10 >= 0 AND factor_11 >= 0 AND factor_12 >= 0
    AND factor_13 >= 0 AND factor_14 >= 0 AND factor_15 >= 0 AND factor_16 >= 0 AND factor_17 >= 0
    AND factor_18 >= 0 AND factor_19 >= 0 AND factor_20 >= 0 AND factor_21 >= 0 AND factor_22 >= 0
    AND factor_23 >= 0 AND factor_24 >= 0 AND factor_25 >= 0 AND factor_26 >= 0 AND factor_27 >= 0
    AND factor_28 >= 0 AND factor_29 >= 0 AND factor_30 >= 0 AND factor_31 >= 0 AND factor_32 >= 0
    AND factor_33 >= 0 AND factor_34 >= 0 AND factor_35 >= 0 AND factor_36 >= 0 AND factor_37 >= 0
  ),
  CONSTRAINT chk_calificacion_oficial_suma_f8_f16 CHECK (
    (factor_08 + factor_09 + factor_10 + factor_11 + factor_12 + factor_13 + factor_14 + factor_15 + factor_16) <= 1.00000000
  )
);

-- -----------------------------------------------------------------------------
-- 6. Tabla: carga_masiva_csv
-- Registro trazable de archivos CSV procesados por corredora en bucket privado.
-- (Definida antes de calificacion_particular para satisfacer FK carga_id).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.carga_masiva_csv (
  carga_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  corredora_id UUID NOT NULL REFERENCES public.corredora(corredora_id) ON DELETE RESTRICT,
  usuario_id UUID NOT NULL REFERENCES public.usuario_perfil(usuario_id) ON DELETE RESTRICT,
  ruta_storage VARCHAR(255) NOT NULL,
  nombre_archivo VARCHAR(180) NOT NULL,
  total_filas INTEGER NOT NULL DEFAULT 0,
  filas_validas INTEGER NOT NULL DEFAULT 0,
  filas_rechazadas INTEGER NOT NULL DEFAULT 0,
  errores_validacion JSONB NOT NULL DEFAULT '[]'::jsonb,
  fecha_carga TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_carga_masiva_csv_conteos CHECK (
    total_filas >= 0 AND filas_validas >= 0 AND filas_rechazadas >= 0
  )
);

-- -----------------------------------------------------------------------------
-- 7. Tabla: calificacion_particular
-- Calificaciones tributarias particulares ingresadas o cargadas por cada Corredora.
-- Precisión exacta NUMERIC(18,8) y regla Suma(F8..F16) <= 1.00000000.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.calificacion_particular (
  calif_particular_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  corredora_id UUID NOT NULL REFERENCES public.corredora(corredora_id) ON DELETE RESTRICT,
  instrumento_id UUID NOT NULL REFERENCES public.instrumento_financiero(instrumento_id) ON DELETE RESTRICT,
  calif_oficial_id UUID NULL REFERENCES public.calificacion_oficial(calif_oficial_id) ON DELETE SET NULL,
  carga_id UUID NULL REFERENCES public.carga_masiva_csv(carga_id) ON DELETE SET NULL,
  ejercicio_comercial SMALLINT NOT NULL,
  secuencia_evento INTEGER NOT NULL,
  fecha_pago DATE NOT NULL,
  monto_reajustado NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_08 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_09 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_10 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_11 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_12 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_13 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_14 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_15 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_16 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_17 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_18 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_19 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_20 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_21 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_22 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_23 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_24 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_25 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_26 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_27 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_28 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_29 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_30 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_31 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_32 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_33 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_34 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_35 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_36 NUMERIC(18,8) NOT NULL DEFAULT 0,
  factor_37 NUMERIC(18,8) NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  modificado_por UUID NULL REFERENCES public.usuario_perfil(usuario_id) ON DELETE SET NULL,
  CONSTRAINT uq_calificacion_particular_evento UNIQUE (corredora_id, instrumento_id, ejercicio_comercial, secuencia_evento),
  CONSTRAINT chk_calificacion_particular_ejercicio CHECK (ejercicio_comercial BETWEEN 1990 AND 2100),
  CONSTRAINT chk_calificacion_particular_secuencia CHECK (secuencia_evento > 0),
  CONSTRAINT chk_calificacion_particular_no_negativos CHECK (
    monto_reajustado >= 0
    AND factor_08 >= 0 AND factor_09 >= 0 AND factor_10 >= 0 AND factor_11 >= 0 AND factor_12 >= 0
    AND factor_13 >= 0 AND factor_14 >= 0 AND factor_15 >= 0 AND factor_16 >= 0 AND factor_17 >= 0
    AND factor_18 >= 0 AND factor_19 >= 0 AND factor_20 >= 0 AND factor_21 >= 0 AND factor_22 >= 0
    AND factor_23 >= 0 AND factor_24 >= 0 AND factor_25 >= 0 AND factor_26 >= 0 AND factor_27 >= 0
    AND factor_28 >= 0 AND factor_29 >= 0 AND factor_30 >= 0 AND factor_31 >= 0 AND factor_32 >= 0
    AND factor_33 >= 0 AND factor_34 >= 0 AND factor_35 >= 0 AND factor_36 >= 0 AND factor_37 >= 0
  ),
  CONSTRAINT chk_calificacion_particular_suma_f8_f16 CHECK (
    (factor_08 + factor_09 + factor_10 + factor_11 + factor_12 + factor_13 + factor_14 + factor_15 + factor_16) <= 1.00000000
  )
);

-- -----------------------------------------------------------------------------
-- 8. Tabla: auditoria_operacion
-- Bitácora inmutable append-only alimentada exclusivamente mediante triggers PostgreSQL.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auditoria_operacion (
  auditoria_id BIGSERIAL PRIMARY KEY,
  usuario_id UUID NULL REFERENCES public.usuario_perfil(usuario_id) ON DELETE SET NULL,
  corredora_id UUID NULL REFERENCES public.corredora(corredora_id) ON DELETE SET NULL,
  tipo_accion VARCHAR(20) NOT NULL,
  origen_datos VARCHAR(20) NOT NULL,
  tabla_afectada VARCHAR(50) NOT NULL,
  registro_id VARCHAR(64) NOT NULL,
  valores_anteriores JSONB NULL,
  valores_posteriores JSONB NULL,
  fecha_evento TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_auditoria_tipo_accion CHECK (
    tipo_accion IN ('INSERT', 'UPDATE', 'ELIMINACION_LOGICA')
  ),
  CONSTRAINT chk_auditoria_origen_datos CHECK (
    origen_datos IN ('Bolsa', 'Corredora')
  )
);

-- -----------------------------------------------------------------------------
-- Índices de rendimiento para filtros operativos y de auditoría
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_usuario_perfil_corredora_rol
  ON public.usuario_perfil (corredora_id, rol)
  WHERE activo = TRUE;

CREATE INDEX IF NOT EXISTS idx_instrumento_financiero_mercado
  ON public.instrumento_financiero (mercado_id);

CREATE INDEX IF NOT EXISTS idx_calificacion_oficial_ejercicio_activo
  ON public.calificacion_oficial (ejercicio_comercial, activo);

CREATE INDEX IF NOT EXISTS idx_calificacion_oficial_instrumento
  ON public.calificacion_oficial (instrumento_id);

CREATE INDEX IF NOT EXISTS idx_calificacion_particular_corredora_ejercicio_activo
  ON public.calificacion_particular (corredora_id, ejercicio_comercial, activo);

CREATE INDEX IF NOT EXISTS idx_calificacion_particular_instrumento
  ON public.calificacion_particular (instrumento_id);

CREATE INDEX IF NOT EXISTS idx_carga_masiva_csv_corredora_fecha
  ON public.carga_masiva_csv (corredora_id, fecha_carga DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_operacion_fecha_evento
  ON public.auditoria_operacion (fecha_evento DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_operacion_corredora_fecha
  ON public.auditoria_operacion (corredora_id, fecha_evento DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_operacion_tabla_fecha
  ON public.auditoria_operacion (tabla_afectada, fecha_evento DESC);
