-- =============================================================================
-- Mantenedor de Calificaciones Tributarias — nuam Exchange
-- Fase 1 — Script 02: Funciones Auxiliares, Políticas RLS, Triggers JSONB,
--                     Inmutabilidad, Realtime y Supabase Storage Privado
-- Idempotente y ordenado para ejecución en Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Funciones auxiliares SECURITY DEFINER (evitan recursión infinita en RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_rol()
RETURNS VARCHAR
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT up.rol
  FROM public.usuario_perfil up
  WHERE up.usuario_id = auth.uid()
    AND up.activo = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_corredora_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT up.corredora_id
  FROM public.usuario_perfil up
  WHERE up.usuario_id = auth.uid()
    AND up.activo = TRUE
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_rol() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_rol() TO authenticated, postgres, service_role;

REVOKE ALL ON FUNCTION public.get_my_corredora_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_corredora_id() TO authenticated, postgres, service_role;

-- -----------------------------------------------------------------------------
-- 2. Activación de ROW LEVEL SECURITY en las 8 tablas y endurecimiento de permisos
-- -----------------------------------------------------------------------------
ALTER TABLE public.corredora ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario_perfil ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tipo_mercado ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrumento_financiero ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calificacion_oficial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calificacion_particular ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carga_masiva_csv ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_operacion ENABLE ROW LEVEL SECURITY;

-- Revocar todos los permisos heredados por defecto al rol anon y limpiar authenticated
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- Otorgar únicamente los privilegios mínimos necesarios al rol authenticated
GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT ON public.corredora TO authenticated;
GRANT SELECT ON public.tipo_mercado TO authenticated;
GRANT SELECT ON public.instrumento_financiero TO authenticated;

GRANT SELECT ON public.usuario_perfil TO authenticated;
GRANT UPDATE (nombre_completo) ON public.usuario_perfil TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.calificacion_oficial TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.calificacion_particular TO authenticated;
GRANT SELECT, INSERT ON public.carga_masiva_csv TO authenticated;
GRANT SELECT ON public.auditoria_operacion TO authenticated;

-- Garantía explícita AM-07 / CP-16: inmutabilidad real sobre auditoria_operacion
REVOKE INSERT, UPDATE, DELETE ON public.auditoria_operacion FROM authenticated, anon;

-- -----------------------------------------------------------------------------
-- 3. Políticas RLS obligatorias (RLS-01 a RLS-06)
-- -----------------------------------------------------------------------------

-- RLS-01: calificacion_oficial — SELECT para corredor, auditor y admin_bolsa sobre registros vigentes
DROP POLICY IF EXISTS rls_01_calificacion_oficial_select ON public.calificacion_oficial;
CREATE POLICY rls_01_calificacion_oficial_select
  ON public.calificacion_oficial
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND activo = TRUE
    AND public.get_my_rol() IN ('corredor', 'auditor', 'admin_bolsa')
  );

-- RLS-02: calificacion_oficial — INSERT y UPDATE exclusivo para admin_bolsa
DROP POLICY IF EXISTS rls_02_calificacion_oficial_insert ON public.calificacion_oficial;
CREATE POLICY rls_02_calificacion_oficial_insert
  ON public.calificacion_oficial
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_rol() = 'admin_bolsa'
  );

DROP POLICY IF EXISTS rls_02_calificacion_oficial_update ON public.calificacion_oficial;
CREATE POLICY rls_02_calificacion_oficial_update
  ON public.calificacion_oficial
  FOR UPDATE
  TO authenticated
  USING (
    public.get_my_rol() = 'admin_bolsa'
  )
  WITH CHECK (
    public.get_my_rol() = 'admin_bolsa'
  );

-- RLS-03: calificacion_particular — SELECT aislado por corredora_id para corredor o lectura transversal para auditor
DROP POLICY IF EXISTS rls_03_calificacion_particular_select ON public.calificacion_particular;
CREATE POLICY rls_03_calificacion_particular_select
  ON public.calificacion_particular
  FOR SELECT
  TO authenticated
  USING (
    (public.get_my_rol() = 'corredor' AND corredora_id = public.get_my_corredora_id())
    OR public.get_my_rol() = 'auditor'
  );

-- RLS-04: calificacion_particular — INSERT exclusivo para corredor sobre su propia corredora_id
DROP POLICY IF EXISTS rls_04_calificacion_particular_insert ON public.calificacion_particular;
CREATE POLICY rls_04_calificacion_particular_insert
  ON public.calificacion_particular
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_rol() = 'corredor'
    AND corredora_id = public.get_my_corredora_id()
  );

-- RLS-05: calificacion_particular — UPDATE exclusivo para corredor manteniendo corredora_id antes y después
DROP POLICY IF EXISTS rls_05_calificacion_particular_update ON public.calificacion_particular;
CREATE POLICY rls_05_calificacion_particular_update
  ON public.calificacion_particular
  FOR UPDATE
  TO authenticated
  USING (
    public.get_my_rol() = 'corredor'
    AND corredora_id = public.get_my_corredora_id()
  )
  WITH CHECK (
    public.get_my_rol() = 'corredor'
    AND corredora_id = public.get_my_corredora_id()
  );

-- RLS-06: auditoria_operacion — SELECT exclusivo para auditor y admin_bolsa (cero políticas de escritura)
DROP POLICY IF EXISTS rls_06_auditoria_operacion_select ON public.auditoria_operacion;
CREATE POLICY rls_06_auditoria_operacion_select
  ON public.auditoria_operacion
  FOR SELECT
  TO authenticated
  USING (
    public.get_my_rol() IN ('auditor', 'admin_bolsa')
  );

-- -----------------------------------------------------------------------------
-- 4. Políticas RLS complementarias (catálogos, perfil propio y cargas CSV)
-- -----------------------------------------------------------------------------

-- Catálogo tipo_mercado: lectura para usuarios autenticados con perfil activo
DROP POLICY IF EXISTS rls_tipo_mercado_select ON public.tipo_mercado;
CREATE POLICY rls_tipo_mercado_select
  ON public.tipo_mercado
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND public.get_my_rol() IN ('corredor', 'auditor', 'admin_bolsa')
  );

-- Catálogo instrumento_financiero: lectura para usuarios autenticados con perfil activo
DROP POLICY IF EXISTS rls_instrumento_financiero_select ON public.instrumento_financiero;
CREATE POLICY rls_instrumento_financiero_select
  ON public.instrumento_financiero
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND public.get_my_rol() IN ('corredor', 'auditor', 'admin_bolsa')
  );

-- Tabla corredora: corredor solo lee su propia entidad activa; auditor y admin_bolsa leen todas
DROP POLICY IF EXISTS rls_corredora_select ON public.corredora;
CREATE POLICY rls_corredora_select
  ON public.corredora
  FOR SELECT
  TO authenticated
  USING (
    (public.get_my_rol() = 'corredor' AND corredora_id = public.get_my_corredora_id() AND activa = TRUE)
    OR public.get_my_rol() IN ('auditor', 'admin_bolsa')
  );

-- Tabla usuario_perfil: lectura del propio perfil (o transversal para auditor y admin_bolsa)
DROP POLICY IF EXISTS rls_usuario_perfil_select ON public.usuario_perfil;
CREATE POLICY rls_usuario_perfil_select
  ON public.usuario_perfil
  FOR SELECT
  TO authenticated
  USING (
    usuario_id = auth.uid()
    OR public.get_my_rol() IN ('auditor', 'admin_bolsa')
  );

-- Tabla usuario_perfil: actualización únicamente sobre la propia fila sin alterar rol, corredora_id ni activo
DROP POLICY IF EXISTS rls_usuario_perfil_update_propio ON public.usuario_perfil;
CREATE POLICY rls_usuario_perfil_update_propio
  ON public.usuario_perfil
  FOR UPDATE
  TO authenticated
  USING (
    usuario_id = auth.uid()
    AND activo = TRUE
  )
  WITH CHECK (
    usuario_id = auth.uid()
    AND activo = TRUE
    AND rol = public.get_my_rol()
    AND corredora_id IS NOT DISTINCT FROM public.get_my_corredora_id()
  );

-- Tabla carga_masiva_csv: aislamiento por corredora_id para corredor y lectura para auditor
DROP POLICY IF EXISTS rls_carga_masiva_csv_select ON public.carga_masiva_csv;
CREATE POLICY rls_carga_masiva_csv_select
  ON public.carga_masiva_csv
  FOR SELECT
  TO authenticated
  USING (
    (public.get_my_rol() = 'corredor' AND corredora_id = public.get_my_corredora_id())
    OR public.get_my_rol() = 'auditor'
  );

DROP POLICY IF EXISTS rls_carga_masiva_csv_insert ON public.carga_masiva_csv;
CREATE POLICY rls_carga_masiva_csv_insert
  ON public.carga_masiva_csv
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_rol() = 'corredor'
    AND corredora_id = public.get_my_corredora_id()
    AND usuario_id = auth.uid()
  );

-- -----------------------------------------------------------------------------
-- 5. Protección anti-escalamiento de privilegios en usuario_perfil (Trigger)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_proteger_usuario_perfil()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') OR auth.uid() IS NOT NULL THEN
    IF NEW.usuario_id IS DISTINCT FROM OLD.usuario_id
       OR NEW.rol IS DISTINCT FROM OLD.rol
       OR NEW.corredora_id IS DISTINCT FROM OLD.corredora_id
       OR NEW.activo IS DISTINCT FROM OLD.activo THEN
      RAISE EXCEPTION 'Escalamiento de privilegios bloqueado: no puede modificar rol, corredora_id ni estado activo.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_usuario_perfil ON public.usuario_perfil;
CREATE TRIGGER trg_proteger_usuario_perfil
  BEFORE UPDATE ON public.usuario_perfil
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_proteger_usuario_perfil();

-- -----------------------------------------------------------------------------
-- 6. Trigger de auditoría inmutable JSONB: fn_registrar_auditoria()
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_registrar_auditoria()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tipo_accion VARCHAR(20);
  v_origen_datos VARCHAR(20);
  v_registro_id VARCHAR(64);
  v_corredora_id UUID;
  v_candidato_usuario_id UUID;
  v_usuario_id UUID;
  v_valores_anteriores JSONB;
  v_valores_posteriores JSONB;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_tipo_accion := 'INSERT';
    v_valores_anteriores := NULL;
    v_valores_posteriores := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.activo = TRUE AND NEW.activo = FALSE THEN
      v_tipo_accion := 'ELIMINACION_LOGICA';
    ELSE
      v_tipo_accion := 'UPDATE';
    END IF;
    v_valores_anteriores := to_jsonb(OLD);
    v_valores_posteriores := to_jsonb(NEW);
  ELSE
    RETURN NULL;
  END IF;

  IF TG_TABLE_NAME = 'calificacion_oficial' THEN
    v_origen_datos := 'Bolsa';
    v_registro_id := NEW.calif_oficial_id::TEXT;
    v_corredora_id := NULL;
    v_candidato_usuario_id := COALESCE(auth.uid(), NEW.creado_por);
  ELSIF TG_TABLE_NAME = 'calificacion_particular' THEN
    v_origen_datos := 'Corredora';
    v_registro_id := NEW.calif_particular_id::TEXT;
    v_corredora_id := NEW.corredora_id;
    v_candidato_usuario_id := COALESCE(auth.uid(), NEW.modificado_por);
  ELSE
    RAISE EXCEPTION 'Tabla no soportada por fn_registrar_auditoria: %', TG_TABLE_NAME;
  END IF;

  IF v_candidato_usuario_id IS NOT NULL THEN
    SELECT up.usuario_id
      INTO v_usuario_id
      FROM public.usuario_perfil up
     WHERE up.usuario_id = v_candidato_usuario_id;
  ELSE
    v_usuario_id := NULL;
  END IF;

  INSERT INTO public.auditoria_operacion (
    usuario_id,
    corredora_id,
    tipo_accion,
    origen_datos,
    tabla_afectada,
    registro_id,
    valores_anteriores,
    valores_posteriores,
    fecha_evento
  ) VALUES (
    v_usuario_id,
    v_corredora_id,
    v_tipo_accion,
    v_origen_datos,
    TG_TABLE_NAME,
    v_registro_id,
    v_valores_anteriores,
    v_valores_posteriores,
    NOW()
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_registrar_auditoria() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_auditoria_calificacion_oficial ON public.calificacion_oficial;
CREATE TRIGGER trg_auditoria_calificacion_oficial
  AFTER INSERT OR UPDATE ON public.calificacion_oficial
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_registrar_auditoria();

DROP TRIGGER IF EXISTS trg_auditoria_calificacion_particular ON public.calificacion_particular;
CREATE TRIGGER trg_auditoria_calificacion_particular
  AFTER INSERT OR UPDATE ON public.calificacion_particular
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_registrar_auditoria();

-- -----------------------------------------------------------------------------
-- 7. Habilitación idempotente de Supabase Realtime
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'calificacion_oficial'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.calificacion_oficial;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'calificacion_particular'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.calificacion_particular;
    END IF;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Bucket privado cargas-csv-privado y políticas en storage.objects
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'cargas-csv-privado',
  'cargas-csv-privado',
  FALSE,
  10485760,
  ARRAY['text/csv', 'application/vnd.ms-excel', 'text/plain']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS storage_cargas_csv_privado_select ON storage.objects;
CREATE POLICY storage_cargas_csv_privado_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'cargas-csv-privado'
    AND auth.uid() IS NOT NULL
    AND public.get_my_rol() = 'corredor'
    AND public.get_my_corredora_id() IS NOT NULL
    AND (storage.foldername(name))[1] = ('corredora_' || public.get_my_corredora_id()::TEXT)
    AND position('..' IN name) = 0
  );

DROP POLICY IF EXISTS storage_cargas_csv_privado_insert ON storage.objects;
CREATE POLICY storage_cargas_csv_privado_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'cargas-csv-privado'
    AND auth.uid() IS NOT NULL
    AND public.get_my_rol() = 'corredor'
    AND public.get_my_corredora_id() IS NOT NULL
    AND (storage.foldername(name))[1] = ('corredora_' || public.get_my_corredora_id()::TEXT)
    AND position('..' IN name) = 0
  );
