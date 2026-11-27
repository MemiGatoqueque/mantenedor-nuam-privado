---
trigger: model_decision
description: Aplicar cuando se diseñen o modifiquen tablas PostgreSQL, migraciones SQL, políticas RLS, triggers de auditoría, Supabase Storage o servicios de persistencia en Mantenedor de Calificaciones Tributarias nuam Exchange.
---

# Regla Contextual: Base de Datos y Seguridad (Supabase / PostgreSQL)

## 1. Catálogo Exacto de Tablas PostgreSQL (8 Tablas)

El modelo relacional del MVP consta exclusivamente de las siguientes 8 tablas:

1. `corredora`
2. `usuario_perfil`
3. `tipo_mercado`
4. `instrumento_financiero`
5. `calificacion_oficial`
6. `calificacion_particular`
7. `carga_masiva_csv`
8. `auditoria_operacion`

## 2. Almacenamiento Privado (Supabase Storage)

- Bucket privado obligatorio: **`cargas-csv-privado`**.
- Debe permanecer privado (sin URLs públicas), restringido por políticas de Storage alineadas con el aislamiento por `corredora_id`.

## 3. Precisión Numérica, Integridad y Auditoría Inmutable

- **Precisión financiera en BD:** Todos los factores y montos tributarios deben almacenarse con tipo **`NUMERIC(18,8)`**.
- **Restricción `CHECK` obligatoria:** Tanto `calificacion_oficial` como `calificacion_particular` deben incluir una restricción `CHECK` que garantice `Suma(Factor 8..Factor 16) <= 1.00000000`.
- **Auditoría inmutable (`auditoria_operacion`):** Los eventos `INSERT` / `UPDATE` (y cambios relevantes) deben registrarse exclusivamente mediante **triggers PostgreSQL** guardando el estado anterior/nuevo en columnas **`JSONB`**. La tabla `auditoria_operacion` es estrictamente append-only desde triggers; ningún cliente puede insertar, modificar o eliminar registros en ella.

## 4. Políticas RLS Obligatorias (`RLS-01` a `RLS-06`)

| Código | Tabla | Operaciones | Roles | Regla exacta |
| :--- | :--- | :--- | :--- | :--- |
| **RLS-01** | `calificacion_oficial` | `SELECT` | `corredor`, `auditor`, `admin_bolsa` | Sesión autenticada válida (`auth.uid() IS NOT NULL`) y registro vigente (`activo = TRUE`). |
| **RLS-02** | `calificacion_oficial` | `INSERT`, `UPDATE` | `admin_bolsa` | `USING` y `WITH CHECK`: el usuario autenticado posee rol `'admin_bolsa'` en `usuario_perfil`. |
| **RLS-03** | `calificacion_particular` | `SELECT` | `corredor`, `auditor` | Si el rol es `'corredor'`, `corredora_id` debe coincidir con el de su perfil; si es `'auditor'`, lectura habilitada. |
| **RLS-04** | `calificacion_particular` | `INSERT` | `corredor` | `WITH CHECK`: rol `'corredor'` y `corredora_id` del registro igual al `corredora_id` del usuario. |
| **RLS-05** | `calificacion_particular` | `UPDATE` | `corredor` | `USING` y `WITH CHECK`: rol `'corredor'` y `corredora_id` coincide antes y después del cambio. |
| **RLS-06** | `auditoria_operacion` | `SELECT` | `auditor`, `admin_bolsa` | Lectura solo para `'auditor'` y `'admin_bolsa'`. Sin políticas `INSERT`/`UPDATE`/`DELETE` para clientes. |
