-- =============================================================================
-- Mantenedor de Calificaciones Tributarias — nuam Exchange
-- Fase 1 — Script 03: Datos Semilla de Desarrollo y Vinculación de Usuarios Auth
-- Idempotente y ordenado para ejecución en Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Corredoras de prueba (Corredora A y Corredora B)
-- -----------------------------------------------------------------------------
INSERT INTO public.corredora (corredora_id, rut_entidad, razon_social, activa)
VALUES
  ('11111111-1111-4111-8111-111111111111', '76.111.111-1', 'Corredora A', TRUE),
  ('22222222-2222-4222-8222-222222222222', '76.222.222-2', 'Corredora B', TRUE)
ON CONFLICT (rut_entidad) DO UPDATE SET
  razon_social = EXCLUDED.razon_social,
  activa = EXCLUDED.activa;

-- -----------------------------------------------------------------------------
-- 2. Tipos de mercado (ACCIONES, CFI, FFMM)
-- -----------------------------------------------------------------------------
INSERT INTO public.tipo_mercado (mercado_id, codigo, nombre)
VALUES
  (1, 'ACCIONES', 'Mercado de Acciones'),
  (2, 'CFI', 'Cuotas de Fondos de Inversión'),
  (3, 'FFMM', 'Fondos Mutuos')
ON CONFLICT (mercado_id) DO UPDATE SET
  codigo = EXCLUDED.codigo,
  nombre = EXCLUDED.nombre;

-- -----------------------------------------------------------------------------
-- 3. Instrumentos financieros de ejemplo (6 instrumentos chilenos)
-- -----------------------------------------------------------------------------
INSERT INTO public.instrumento_financiero (instrumento_id, mercado_id, nemonico, isin, descripcion)
VALUES
  (
    'aaaaaaaa-0001-4000-8000-000000000001',
    (SELECT mercado_id FROM public.tipo_mercado WHERE codigo = 'ACCIONES'),
    'CHILE-AC',
    'CL0000000464',
    'Banco de Chile — Serie Acciones Ordinarias'
  ),
  (
    'aaaaaaaa-0002-4000-8000-000000000002',
    (SELECT mercado_id FROM public.tipo_mercado WHERE codigo = 'ACCIONES'),
    'ANDINA-B',
    'CL0000000043',
    'Embotelladora Andina S.A. — Serie B'
  ),
  (
    'aaaaaaaa-0003-4000-8000-000000000003',
    (SELECT mercado_id FROM public.tipo_mercado WHERE codigo = 'ACCIONES'),
    'SQM-B',
    'CL0000000720',
    'Sociedad Química y Minera de Chile S.A. — Serie B'
  ),
  (
    'aaaaaaaa-0004-4000-8000-000000000004',
    (SELECT mercado_id FROM public.tipo_mercado WHERE codigo = 'ACCIONES'),
    'COPEC',
    'CL0000000191',
    'Empresas Copec S.A.'
  ),
  (
    'aaaaaaaa-0005-4000-8000-000000000005',
    (SELECT mercado_id FROM public.tipo_mercado WHERE codigo = 'CFI'),
    'CFI-RENTA',
    'CL0002109909',
    'Fondo de Inversión Renta Comercial Chile'
  ),
  (
    'aaaaaaaa-0006-4000-8000-000000000006',
    (SELECT mercado_id FROM public.tipo_mercado WHERE codigo = 'FFMM'),
    'FFMM-DEUDA',
    'CL0002204452',
    'Fondo Mutuo Deuda Corporativa Largo Plazo'
  )
ON CONFLICT (nemonico) DO UPDATE SET
  mercado_id = EXCLUDED.mercado_id,
  isin = EXCLUDED.isin,
  descripcion = EXCLUDED.descripcion;

-- -----------------------------------------------------------------------------
-- 4. Calificaciones oficiales vigentes de prueba
-- Incluye CHILE-AC con factor_08 = 0.12345678 y sumas F8..F16 <= 1.00000000.
-- Se utiliza ON CONFLICT DO NOTHING para no duplicar eventos en bitácora al reejecutar.
-- -----------------------------------------------------------------------------
INSERT INTO public.calificacion_oficial (
  calif_oficial_id,
  instrumento_id,
  ejercicio_comercial,
  secuencia_evento,
  fecha_pago,
  monto_reajustado,
  factor_08,
  factor_09,
  factor_10,
  factor_11,
  factor_12,
  factor_13,
  factor_14,
  factor_15,
  factor_16,
  factor_19,
  estado_publicacion,
  activo
)
VALUES
  (
    'bbbbbbbb-0001-4000-8000-000000000001',
    (SELECT instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'CHILE-AC'),
    2025,
    1001,
    DATE '2025-05-15',
    1542000.50000000,
    0.12345678,
    0.05000000,
    0.02500000,
    0.00000000,
    0.01000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.15000000,
    'VIGENTE',
    TRUE
  ),
  (
    'bbbbbbbb-0002-4000-8000-000000000002',
    (SELECT instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'ANDINA-B'),
    2025,
    1002,
    DATE '2025-04-28',
    890500.00000000,
    0.21500000,
    0.08500000,
    0.00000000,
    0.04000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.05000000,
    'VIGENTE',
    TRUE
  ),
  (
    'bbbbbbbb-0003-4000-8000-000000000003',
    (SELECT instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'SQM-B'),
    2025,
    1003,
    DATE '2025-05-22',
    3410000.75000000,
    0.35000000,
    0.15000000,
    0.10000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    'VIGENTE',
    TRUE
  ),
  (
    'bbbbbbbb-0004-4000-8000-000000000004',
    (SELECT instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'COPEC'),
    2025,
    1004,
    DATE '2025-05-10',
    2125000.00000000,
    0.18000000,
    0.07000000,
    0.03000000,
    0.02000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.10000000,
    'VIGENTE',
    TRUE
  ),
  (
    'bbbbbbbb-0005-4000-8000-000000000005',
    (SELECT instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'CFI-RENTA'),
    2025,
    2001,
    DATE '2025-06-05',
    640000.25000000,
    0.08000000,
    0.04000000,
    0.00000000,
    0.00000000,
    0.12000000,
    0.06000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.20000000,
    'VIGENTE',
    TRUE
  ),
  (
    'bbbbbbbb-0006-4000-8000-000000000006',
    (SELECT instrumento_id FROM public.instrumento_financiero WHERE nemonico = 'FFMM-DEUDA'),
    2025,
    3001,
    DATE '2025-06-18',
    420100.12500000,
    0.04500000,
    0.01500000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.00000000,
    0.05000000,
    0.02000000,
    0.01000000,
    0.00000000,
    'VIGENTE',
    TRUE
  )
ON CONFLICT (instrumento_id, ejercicio_comercial, secuencia_evento) DO NOTHING;

-- =============================================================================
-- 5. Vinculación de los 4 usuarios de prueba en Supabase Auth
-- =============================================================================
-- INSTRUCCIONES:
-- 1. En el Dashboard de Supabase -> Authentication -> Users -> "Add user" -> "Create new user"
--    crea las siguientes 4 cuentas (marcando "Auto Confirm User"):
--      - corredor.a@nuam.test
--      - corredor.b@nuam.test
--      - auditor@nuam.test
--      - admin@nuam.test
--
-- 2. Una vez creadas en Supabase Auth, descomenta y ejecuta el bloque siguiente
--    (o vuelve a ejecutar este archivo con el bloque descomentado) para vincular
--    automáticamente sus UUIDs de auth.users en public.usuario_perfil:
-- =============================================================================

/*
INSERT INTO public.usuario_perfil (usuario_id, corredora_id, rol, nombre_completo, activo)
SELECT
  u.id,
  (SELECT corredora_id FROM public.corredora WHERE rut_entidad = '76.111.111-1'),
  'corredor',
  'Operador Corredora A',
  TRUE
FROM auth.users u
WHERE u.email = 'corredor.a@nuam.test'
ON CONFLICT (usuario_id) DO UPDATE SET
  corredora_id = EXCLUDED.corredora_id,
  rol = EXCLUDED.rol,
  nombre_completo = EXCLUDED.nombre_completo,
  activo = TRUE;

INSERT INTO public.usuario_perfil (usuario_id, corredora_id, rol, nombre_completo, activo)
SELECT
  u.id,
  (SELECT corredora_id FROM public.corredora WHERE rut_entidad = '76.222.222-2'),
  'corredor',
  'Operador Corredora B',
  TRUE
FROM auth.users u
WHERE u.email = 'corredor.b@nuam.test'
ON CONFLICT (usuario_id) DO UPDATE SET
  corredora_id = EXCLUDED.corredora_id,
  rol = EXCLUDED.rol,
  nombre_completo = EXCLUDED.nombre_completo,
  activo = TRUE;

INSERT INTO public.usuario_perfil (usuario_id, corredora_id, rol, nombre_completo, activo)
SELECT
  u.id,
  NULL,
  'auditor',
  'Auditor Interno nuam',
  TRUE
FROM auth.users u
WHERE u.email = 'auditor@nuam.test'
ON CONFLICT (usuario_id) DO UPDATE SET
  corredora_id = NULL,
  rol = EXCLUDED.rol,
  nombre_completo = EXCLUDED.nombre_completo,
  activo = TRUE;

INSERT INTO public.usuario_perfil (usuario_id, corredora_id, rol, nombre_completo, activo)
SELECT
  u.id,
  NULL,
  'admin_bolsa',
  'Administrador Bolsa nuam',
  TRUE
FROM auth.users u
WHERE u.email = 'admin@nuam.test'
ON CONFLICT (usuario_id) DO UPDATE SET
  corredora_id = NULL,
  rol = EXCLUDED.rol,
  nombre_completo = EXCLUDED.nombre_completo,
  activo = TRUE;
*/
