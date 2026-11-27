-- =============================================================================
-- Mantenedor de Calificaciones Tributarias — nuam Exchange
-- Fase 1 — Script 04: Suite de Verificación Automatizada de RLS, CHECK e Inmutabilidad
-- Ejecutable en un solo paso en Supabase SQL Editor.
-- Simula sesiones JWT reales (SET LOCAL ROLE authenticated + request.jwt.claims)
-- y revierte automáticamente los datos efímeros al finalizar sin ensuciar la BD.
-- =============================================================================

CREATE OR REPLACE FUNCTION pg_temp.fn_verificar_seguridad_fase1()
RETURNS TABLE (
  codigo_prueba TEXT,
  descripcion TEXT,
  estado TEXT,
  evidencia TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_corredora_a_id UUID;
  v_corredora_b_id UUID;
  v_instrumento_id UUID;
  v_calif_oficial_seed_id UUID;

  v_uid_corredor_a UUID := 'f1000000-0000-4000-8000-00000000000a';
  v_uid_corredor_b UUID := 'f1000000-0000-4000-8000-00000000000b';
  v_uid_auditor    UUID := 'f1000000-0000-4000-8000-00000000000c';
  v_uid_admin      UUID := 'f1000000-0000-4000-8000-00000000000d';

  v_calif_part_a_id UUID := 'c1000000-0000-4000-8000-00000000000a';
  v_calif_part_b_id UUID := 'c1000000-0000-4000-8000-00000000000b';

  v_count_propios INTEGER;
  v_count_ajenos INTEGER;
  v_count_updated INTEGER;
  v_count_auditoria INTEGER;
  v_bloqueo_rls BOOLEAN;
  v_bloqueo_check BOOLEAN;
  v_bloqueo_update_audit BOOLEAN;
  v_bloqueo_delete_audit BOOLEAN;
  v_bloqueo_insert_audit BOOLEAN;
  v_err_msg TEXT;

  v_codigos TEXT[] := ARRAY[]::TEXT[];
  v_descripciones TEXT[] := ARRAY[]::TEXT[];
  v_estados TEXT[] := ARRAY[]::TEXT[];
  v_evidencias TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- Subtransacción aislada: todo cambio de prueba se revierte con SQLSTATE 'P0099'
  BEGIN
    -- 0. Obtener referencias semilla creadas en 03_seed_dev.sql
    SELECT corredora_id INTO v_corredora_a_id FROM public.corredora WHERE rut_entidad = '76.111.111-1';
    SELECT corredora_id INTO v_corredora_b_id FROM public.corredora WHERE rut_entidad = '76.222.222-2';
    SELECT instrumento_id INTO v_instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'CHILE-AC';
    SELECT calif_oficial_id INTO v_calif_oficial_seed_id
      FROM public.calificacion_oficial
     WHERE instrumento_id = v_instrumento_id
     LIMIT 1;

    IF v_corredora_a_id IS NULL OR v_corredora_b_id IS NULL OR v_instrumento_id IS NULL THEN
      RAISE EXCEPTION 'Ejecuta primero 01_schema.sql, 02_rls_triggers_storage.sql y 03_seed_dev.sql antes de 04_verify_rls.sql.';
    END IF;

    -- Crear identidades efímeras de prueba en auth.users y public.usuario_perfil
    INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
    VALUES
      (v_uid_corredor_a, 'authenticated', 'authenticated', 'verify.corredor.a@nuam.internal', NOW(), NOW()),
      (v_uid_corredor_b, 'authenticated', 'authenticated', 'verify.corredor.b@nuam.internal', NOW(), NOW()),
      (v_uid_auditor,    'authenticated', 'authenticated', 'verify.auditor@nuam.internal',    NOW(), NOW()),
      (v_uid_admin,      'authenticated', 'authenticated', 'verify.admin@nuam.internal',      NOW(), NOW());

    INSERT INTO public.usuario_perfil (usuario_id, corredora_id, rol, nombre_completo, activo)
    VALUES
      (v_uid_corredor_a, v_corredora_a_id, 'corredor',    'Test Corredor A', TRUE),
      (v_uid_corredor_b, v_corredora_b_id, 'corredor',    'Test Corredor B', TRUE),
      (v_uid_auditor,    NULL,             'auditor',     'Test Auditor',    TRUE),
      (v_uid_admin,      NULL,             'admin_bolsa', 'Test Admin Bolsa', TRUE);

    -- =========================================================================
    -- Preparación multi-tenant: Corredor B inserta su propio ajuste particular
    -- =========================================================================
    PERFORM set_config(
      'request.jwt.claims',
      json_build_object('sub', v_uid_corredor_b::TEXT, 'role', 'authenticated', 'email', 'verify.corredor.b@nuam.internal')::TEXT,
      TRUE
    );
    PERFORM set_config('request.jwt.claim.sub', v_uid_corredor_b::TEXT, TRUE);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);
    EXECUTE 'SET LOCAL ROLE authenticated';

    INSERT INTO public.calificacion_particular (
      calif_particular_id, corredora_id, instrumento_id, ejercicio_comercial,
      secuencia_evento, fecha_pago, monto_reajustado, factor_08, modificado_por
    ) VALUES (
      v_calif_part_b_id, v_corredora_b_id, v_instrumento_id, 2025,
      9001, DATE '2025-07-01', 500000.00000000, 0.25000000, v_uid_corredor_b
    );

    EXECUTE 'RESET ROLE';

    -- =========================================================================
    -- PRUEBA 1 (CP-14): Aislamiento Multi-Tenant — Corredor A vs Corredora B
    -- =========================================================================
    PERFORM set_config(
      'request.jwt.claims',
      json_build_object('sub', v_uid_corredor_a::TEXT, 'role', 'authenticated', 'email', 'verify.corredor.a@nuam.internal')::TEXT,
      TRUE
    );
    PERFORM set_config('request.jwt.claim.sub', v_uid_corredor_a::TEXT, TRUE);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);
    EXECUTE 'SET LOCAL ROLE authenticated';

    -- Corredor A inserta su propio ajuste válido
    INSERT INTO public.calificacion_particular (
      calif_particular_id, corredora_id, instrumento_id, ejercicio_comercial,
      secuencia_evento, fecha_pago, monto_reajustado, factor_08, modificado_por
    ) VALUES (
      v_calif_part_a_id, v_corredora_a_id, v_instrumento_id, 2025,
      9001, DATE '2025-07-01', 750000.00000000, 0.15000000, v_uid_corredor_a
    );

    SELECT COUNT(*) INTO v_count_propios
      FROM public.calificacion_particular
     WHERE corredora_id = v_corredora_a_id
       AND calif_particular_id = v_calif_part_a_id;

    SELECT COUNT(*) INTO v_count_ajenos
      FROM public.calificacion_particular
     WHERE corredora_id = v_corredora_b_id;

    -- Además verificar que Corredor A no puede insertar a nombre de Corredora B (RLS-04)
    v_bloqueo_rls := FALSE;
    BEGIN
      INSERT INTO public.calificacion_particular (
        corredora_id, instrumento_id, ejercicio_comercial,
        secuencia_evento, fecha_pago, monto_reajustado, factor_08
      ) VALUES (
        v_corredora_b_id, v_instrumento_id, 2025,
        9002, DATE '2025-07-02', 100.00000000, 0.10000000
      );
    EXCEPTION WHEN insufficient_privilege THEN
      v_bloqueo_rls := TRUE;
    END;

    IF v_count_propios = 1 AND v_count_ajenos = 0 AND v_bloqueo_rls THEN
      v_codigos := array_append(v_codigos, 'CP-14');
      v_descripciones := array_append(v_descripciones, 'Aislamiento RLS multi-tenant entre Corredora A y Corredora B');
      v_estados := array_append(v_estados, 'PASS');
      v_evidencias := array_append(
        v_evidencias,
        format('Filas propias visibles = %s | Filas Corredora B visibles = %s | INSERT cruzado bloqueado por RLS-04', v_count_propios, v_count_ajenos)
      );
    ELSE
      RAISE EXCEPTION 'FALLO CP-14: propios=%, ajenos=%, bloqueo_insert=%', v_count_propios, v_count_ajenos, v_bloqueo_rls;
    END IF;

    -- =========================================================================
    -- PRUEBA 2 (CP-15): Corredor A no puede insertar ni editar calificacion_oficial
    -- =========================================================================
    v_bloqueo_rls := FALSE;
    BEGIN
      INSERT INTO public.calificacion_oficial (
        instrumento_id, ejercicio_comercial, secuencia_evento,
        fecha_pago, monto_reajustado, factor_08, estado_publicacion, activo
      ) VALUES (
        v_instrumento_id, 2025, 9999,
        DATE '2025-08-01', 1000.00000000, 0.10000000, 'VIGENTE', TRUE
      );
    EXCEPTION WHEN insufficient_privilege THEN
      v_bloqueo_rls := TRUE;
      v_err_msg := SQLERRM;
    END;

    UPDATE public.calificacion_oficial
       SET factor_08 = 0.99000000
     WHERE calif_oficial_id = v_calif_oficial_seed_id;
    GET DIAGNOSTICS v_count_updated = ROW_COUNT;

    IF v_bloqueo_rls AND v_count_updated = 0 THEN
      v_codigos := array_append(v_codigos, 'CP-15');
      v_descripciones := array_append(v_descripciones, 'Bloqueo de escritura en calificacion_oficial para rol corredor');
      v_estados := array_append(v_estados, 'PASS');
      v_evidencias := array_append(
        v_evidencias,
        format('INSERT rechazado (%s) | Filas oficiales modificadas por UPDATE = %s', v_err_msg, v_count_updated)
      );
    ELSE
      RAISE EXCEPTION 'FALLO CP-15: bloqueo_insert=%, filas_editadas=%', v_bloqueo_rls, v_count_updated;
    END IF;

    -- =========================================================================
    -- PRUEBA 3 (CP-03): Suma F8..F16 = 1.00000001 falla por restricción CHECK
    -- =========================================================================
    v_bloqueo_check := FALSE;
    BEGIN
      INSERT INTO public.calificacion_particular (
        corredora_id, instrumento_id, ejercicio_comercial,
        secuencia_evento, fecha_pago, monto_reajustado,
        factor_08, factor_09, factor_16
      ) VALUES (
        v_corredora_a_id, v_instrumento_id, 2025,
        9099, DATE '2025-09-01', 10000.00000000,
        0.50000000, 0.50000000, 0.00000001
      );
    EXCEPTION WHEN check_violation THEN
      v_bloqueo_check := TRUE;
      v_err_msg := SQLERRM;
    END;

    IF v_bloqueo_check THEN
      v_codigos := array_append(v_codigos, 'CP-03');
      v_descripciones := array_append(v_descripciones, 'Rechazo por CHECK cuando Suma(Factor 8..Factor 16) = 1.00000001');
      v_estados := array_append(v_estados, 'PASS');
      v_evidencias := array_append(v_evidencias, format('CHECK activado correctamente (%s)', v_err_msg));
    ELSE
      RAISE EXCEPTION 'FALLO CP-03: se permitió insertar suma F8..F16 > 1.00000000';
    END IF;

    EXECUTE 'RESET ROLE';

    -- =========================================================================
    -- PRUEBA 4 (CP-16): Inmutabilidad real en auditoria_operacion (Auditor)
    -- =========================================================================
    PERFORM set_config(
      'request.jwt.claims',
      json_build_object('sub', v_uid_auditor::TEXT, 'role', 'authenticated', 'email', 'verify.auditor@nuam.internal')::TEXT,
      TRUE
    );
    PERFORM set_config('request.jwt.claim.sub', v_uid_auditor::TEXT, TRUE);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);
    EXECUTE 'SET LOCAL ROLE authenticated';

    -- Confirmar que el trigger fn_registrar_auditoria() registró la inserción de Corredor A
    SELECT COUNT(*) INTO v_count_auditoria
      FROM public.auditoria_operacion
     WHERE tabla_afectada = 'calificacion_particular'
       AND registro_id = v_calif_part_a_id::TEXT
       AND tipo_accion = 'INSERT'
       AND origen_datos = 'Corredora'
       AND valores_posteriores IS NOT NULL;

    v_bloqueo_update_audit := FALSE;
    BEGIN
      UPDATE public.auditoria_operacion
         SET tipo_accion = 'UPDATE'
       WHERE registro_id = v_calif_part_a_id::TEXT;
    EXCEPTION WHEN insufficient_privilege THEN
      v_bloqueo_update_audit := TRUE;
    END;

    v_bloqueo_delete_audit := FALSE;
    BEGIN
      DELETE FROM public.auditoria_operacion
       WHERE registro_id = v_calif_part_a_id::TEXT;
    EXCEPTION WHEN insufficient_privilege THEN
      v_bloqueo_delete_audit := TRUE;
    END;

    v_bloqueo_insert_audit := FALSE;
    BEGIN
      INSERT INTO public.auditoria_operacion (
        usuario_id, corredora_id, tipo_accion, origen_datos, tabla_afectada, registro_id
      ) VALUES (
        v_uid_auditor, NULL, 'INSERT', 'Bolsa', 'calificacion_oficial', 'registro-falso'
      );
    EXCEPTION WHEN insufficient_privilege THEN
      v_bloqueo_insert_audit := TRUE;
    END;

    EXECUTE 'RESET ROLE';

    IF v_count_auditoria = 1 AND v_bloqueo_update_audit AND v_bloqueo_delete_audit AND v_bloqueo_insert_audit THEN
      v_codigos := array_append(v_codigos, 'CP-16');
      v_descripciones := array_append(v_descripciones, 'Inmutabilidad de auditoria_operacion y captura automática JSONB');
      v_estados := array_append(v_estados, 'PASS');
      v_evidencias := array_append(
        v_evidencias,
        'Trigger JSONB verificado (1 evento) | UPDATE, DELETE e INSERT directo rechazados por REVOKE (42501)'
      );
    ELSE
      RAISE EXCEPTION 'FALLO CP-16: audit_count=%, upd=%, del=%, ins=%',
        v_count_auditoria, v_bloqueo_update_audit, v_bloqueo_delete_audit, v_bloqueo_insert_audit;
    END IF;

    -- Forzar rollback controlado de la subtransacción para limpiar todos los registros de prueba
    RAISE SQLSTATE 'P0099';

  EXCEPTION
    WHEN SQLSTATE 'P0099' THEN
      -- Rollback de datos efímeros completado exitosamente; retornar reporte consolidado
      EXECUTE 'RESET ROLE';
  END;

  FOR i IN 1 .. COALESCE(array_length(v_codigos, 1), 0) LOOP
    codigo_prueba := v_codigos[i];
    descripcion := v_descripciones[i];
    estado := v_estados[i];
    evidencia := v_evidencias[i];
    RETURN NEXT;
  END LOOP;
END;
$$;

SELECT * FROM pg_temp.fn_verificar_seguridad_fase1();
