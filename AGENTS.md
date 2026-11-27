# Reglas Persistentes del Proyecto — Mantenedor de Calificaciones Tributarias (nuam Exchange)

Este archivo define las reglas arquitectónicas, financieras y de seguridad invariables del proyecto. Todo agente o colaborador debe cumplirlas sin excepción.

---

## 1. Arquitectura Serverless / BaaS

- **Stack oficial:** React 18 + Vite (JavaScript) + Tailwind CSS v4 + Supabase Cloud (Auth, PostgreSQL con RLS y Storage privado).
- **Sin backend propio:** No se debe crear servidor Node/Express/FastAPI ni Edge Functions en el MVP. Toda la lógica de negocio cliente vive en `src/hooks/` y `src/utils/`, respaldada por políticas RLS, restricciones `CHECK` y triggers en PostgreSQL.

## 2. Flujo Estricto y Separación de Capas

El flujo de dependencias es **estrictamente unidireccional**:

```text
src/pages/ -> src/components/ -> src/hooks/ -> src/utils/ y src/services/ -> Supabase Cloud
```

- **Regla crítica de acoplamiento:** **Ningún archivo dentro de `src/pages/` o `src/components/` puede importar `src/services/supabaseClient.js` ni `@supabase/supabase-js` directamente.**
- Las vistas (`src/pages/`) y componentes (`src/components/`) solo consumen estado y acciones a través de custom hooks en `src/hooks/`.
- Esta restricción está reforzada automáticamente por ESLint (`no-restricted-imports` en `eslint.config.js`).

## 3. Precisión Financiera (Cero Aritmética Nativa `Number`)

- **Prohibido** usar `Number`, `parseFloat` o aritmética nativa de JavaScript (`+`, `-`, `*`, `/`) para calcular, sumar o comparar factores o montos tributarios.
- **Obligatorio** usar `Decimal.js` operando con **8 decimales exactos** (correspondiente a `NUMERIC(18,8)` en PostgreSQL).
- **Regla de integridad tributaria:** Todo registro debe cumplir siempre:
  $$\sum(\text{Factor 8} \dots \text{Factor 16}) \le 1.00000000$$

## 4. Seguridad OWASP ASVS L1

- **Credenciales:** Prohibido exponer `service_role` en el frontend, en variables `VITE_*` o en el repositorio. El cliente web solo utiliza `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
- **XSS:** Prohibido el uso de `dangerouslySetInnerHTML`, `innerHTML` o inserción de HTML crudo sin escapar.
- **Inyección SQL:** Prohibido concatenar strings para construir consultas SQL; utilizar siempre consultas parametrizadas vía SDK de Supabase o funciones SQL seguras.
- **CSV / Formula Injection:** Obligatorio sanear todo campo de texto exportado o procesado en CSV que comience por `=`, `+`, `-`, `@` (así como `\t` o `\r`) antes de generar descargas o previsualizaciones tabulares.

## 5. Roles del Sistema

El control de acceso se rige por tres roles definidos en `usuario_perfil` y aplicados mediante RLS en PostgreSQL:

- **`corredor`**: Opera sobre las calificaciones particulares y cargas masivas CSV pertenecientes únicamente a su `corredora_id`; consulta calificaciones oficiales vigentes.
- **`auditor`**: Rol de solo lectura transversal sobre calificaciones oficiales, calificaciones particulares y bitácora inmutable `auditoria_operacion`.
- **`admin_bolsa`**: Administra las calificaciones oficiales (`calificacion_oficial`) y consulta la bitácora `auditoria_operacion`.

## 6. Reglas Contextuales

Consultar según corresponda:
- Esquema PostgreSQL, Storage privado, triggers y políticas RLS: `.agents/rules/base-datos-seguridad.md`
- Tokens visuales, tipografía, diseño responsive y patrones de interfaz: `.agents/rules/diseno-ui.md`
