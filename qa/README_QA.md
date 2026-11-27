# Guía QA — Pruebas de Seguridad RLS con Postman (`CP-13` a `CP-16`)

Esta carpeta contiene la colección Postman **v2.1** (`postman_nuam_rls.collection.json`) para validar el cumplimiento de las políticas Row Level Security (`RLS-01` a `RLS-06`) y privilegios revocados (`REVOKE`) directamente contra la API PostgREST de Supabase Cloud.

---

## 1. Importación y Configuración de Variables

1. Abre **Postman** → **Import** → selecciona `qa/postman_nuam_rls.collection.json`.
2. Selecciona la colección importada y abre la pestaña **Variables**.
3. Completa únicamente el campo **Current Value** (para no guardar credenciales en archivos versionados):
   - `SUPABASE_URL`: URL base del proyecto (ej. `https://<proyecto>.supabase.co`, sin barra final).
   - `SUPABASE_ANON_KEY`: clave pública `anon` / publishable (`VITE_SUPABASE_ANON_KEY`). **Nunca** usar `service_role`.
   - `CORREDORA_A_ID`: `11111111-1111-4111-8111-111111111111` (valor del seed).
   - `CORREDORA_B_ID`: `22222222-2222-4222-8222-222222222222` (valor del seed).
   - `PASSWORD_CORREDOR_A`: contraseña configurada en Supabase Auth para `corredor.a@nuam.test`.
   - `PASSWORD_AUDITOR`: contraseña configurada en Supabase Auth para `auditor@nuam.test`.
   - `JWT_CORREDOR_A` y `JWT_AUDITOR`: dejar vacías; se rellenan automáticamente al ejecutar la carpeta `00 - Autenticación`.

---

## 2. Orden de Ejecución

Puedes ejecutar toda la colección en orden con **Collection Runner** o request por request:

| Carpeta / Caso | Objetivo | Resultado Esperado |
| :--- | :--- | :--- |
| **00 - Autenticación** | Obtiene y guarda `JWT_CORREDOR_A` y `JWT_AUDITOR`. | `200 OK` con `access_token` no vacío. |
| **CP-13** | `GET calificacion_particular` solo con `apikey` anon (sin JWT). | `401`/`403` o `200` con `0` filas expuestas. |
| **CP-14A / CP-14B** | `corredor.a@nuam.test` intenta leer e insertar registros con `corredora_id = CORREDORA_B_ID`. | Lectura: `0` filas (o `403`). Inserción: `403 Forbidden` (`RLS-04`). |
| **CP-15A / CP-15B** | `corredor.a@nuam.test` intenta `POST` y `PATCH` sobre `calificacion_oficial`. | `POST`: `403 Forbidden` (`RLS-02`). `PATCH`: `403` o `0` filas afectadas. |
| **CP-16A / CP-16B** | `auditor@nuam.test` intenta `PATCH` y `DELETE` sobre `auditoria_operacion`. | `403 Forbidden` por privilegios revocados (`REVOKE UPDATE, DELETE`). |

---

## 3. Verificación Complementaria de Rendimiento (`CP-19`)

Para medir el procesamiento cliente de 10.000 registros CSV en local:

```bash
npm run benchmark
```
