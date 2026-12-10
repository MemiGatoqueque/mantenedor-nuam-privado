# Mantenedor de Calificaciones Tributarias — nuam Exchange

Aplicación web **Serverless / BaaS** para la gestión, validación y auditoría de **calificaciones tributarias** de instrumentos financieros (Acciones, Cuotas de Fondos de Inversión y Fondos Mutuos) orientada a corredores de bolsa, administradores de bolsa y auditores.

- **Demo en producción (Vercel):** https://mantenedor-nuam-privado-sksh.vercel.app

---

## Características principales

- **Precisión financiera estricta (8 decimales exactos):** Todo cálculo, suma y comparación de factores (`factor_08` a `factor_37`) y montos utiliza `Decimal.js` (`NUMERIC(18,8)` en PostgreSQL), prohibiendo aritmética nativa `Number`. Se valida en vivo y en base de datos la regla de integridad `Suma(Factor 8 .. Factor 16) <= 1.00000000`.
- **Modelo multi-tenant Bolsa vs. Corredora:** Las publicaciones oficiales (`calificacion_oficial`) coexisten con ajustes privados por corredora (`calificacion_particular`) sin sobrescribir datos oficiales. Si una corredora tiene un ajuste vigente, prevalece en su vista; al eliminarlo lógicamente, vuelve a regir el registro oficial.
- **Carga masiva CSV selectiva:** Parseo y validación cliente con `PapaParse` + `Zod` + `Decimal.js` (hasta `10.000` filas / `5 MB`), separación en pestañas de filas válidas vs. filas con error explicadas en lenguaje humano, respaldo del archivo original en bucket privado de Supabase Storage y persistencia en lotes de `500`.
- **Bitácora de auditoría inmutable (`append-only`):** Triggers en PostgreSQL registran automáticamente cada `INSERT`, `UPDATE` y `ELIMINACION_LOGICA` con snapshots `JSONB` (`valores_anteriores` y `valores_posteriores`), consultables mediante visor diff campo a campo.
- **Sincronización en tiempo real:** Suscripción a **Supabase Realtime** para reflejar cambios en el Dashboard sin recargar la página.
- **Seguridad OWASP ASVS L1:** Row Level Security (`RLS-01` a `RLS-06`), protección contra escalamiento de privilegios, saneamiento anti-CSV/Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r`), cabeceras HTTP de seguridad en `vercel.json` y ausencia total de `service_role` en el cliente.

---

## Roles y vistas

| Rol (`usuario_perfil`) | Permisos principales | Rutas habilitadas |
| :--- | :--- | :--- |
| **`corredor`** | Consulta calificaciones oficiales vigentes y administra (crear, editar, eliminar lógicamente y cargar CSV) únicamente las calificaciones particulares de su `corredora_id`. | `/dashboard`, `/calculo-manual`, `/carga-csv` |
| **`admin_bolsa`** | Publica, actualiza y desactiva lógicamente calificaciones oficiales de Bolsa y consulta la bitácora de auditoría. | `/dashboard`, `/admin-oficial`, `/auditoria` |
| **`auditor`** | Acceso transversal de solo lectura sobre calificaciones oficiales, ajustes particulares y bitácora inmutable `auditoria_operacion`. | `/dashboard`, `/auditoria` |

---

## Arquitectura y stack tecnológico

El proyecto sigue una arquitectura **100% cliente + Supabase Cloud** (sin backend intermedio) con flujo estrictamente unidireccional reforzado mediante ESLint (`no-restricted-imports` en `eslint.config.js`):

```mermaid
flowchart LR
  P["src/pages/"] --> C["src/components/"]
  P --> H["src/hooks/"]
  C --> H
  H --> U["src/utils/"]
  H --> S["src/services/supabaseClient.js"]
  S --> SB["Supabase Cloud (Auth · PostgreSQL + RLS · Realtime · Storage)"]
```

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React 18, Vite, React Router v6, Tailwind CSS v4 |
| **Lógica tributaria y CSV** | `Decimal.js`, `Zod`, `PapaParse` |
| **Backend as a Service** | Supabase Cloud (`@supabase/supabase-js`: Auth, PostgreSQL 3FN + RLS + Triggers, Realtime, Storage privado) |
| **Calidad y pruebas** | Vitest (unitarias), Playwright (E2E Chromium), ESLint, colección Postman RLS |
| **Despliegue** | Vercel (`vercel.json` con rewrite SPA y headers de seguridad) |

---

## Estructura del repositorio

```text
├── src/
│   ├── pages/          # 6 vistas principales (Login, Dashboard, Cálculo Manual, Carga CSV, Auditoría, Admin Oficial)
│   ├── components/     # Componentes UI reutilizables (tablas, formulario tributario, dropzone CSV, visor diff, rutas)
│   ├── hooks/          # Custom hooks de autenticación, calificaciones/Realtime, carga masiva y auditoría
│   ├── services/       # Cliente único de Supabase validado (supabaseClient.js)
│   └── utils/          # Motor tributario Decimal.js/Zod/CSV, diff JSONB y pruebas unitarias Vitest
├── supabase/
│   ├── 01_schema.sql                 # 8 tablas en 3FN, NUMERIC(18,8), índices y CHECKs
│   ├── 02_rls_triggers_storage.sql   # Políticas RLS, triggers de auditoría/seguridad, Realtime y Storage privado
│   ├── 03_seed_dev.sql               # Datos semilla (corredoras, mercados, instrumentos, oficiales y vinculación Auth)
│   └── 04_verify_rls.sql             # Verificación automatizada SQL de aislamiento RLS e inmutabilidad
├── e2e/                # Suite End-to-End con Playwright Chromium
├── qa/                 # Matriz de evidencias QA (CP-01 a CP-20) y colección Postman de seguridad RLS
├── scripts/            # Benchmark de rendimiento cliente para 10.000 filas CSV
├── ejemplos/           # Archivo CSV mixto de prueba (filas válidas y con error)
├── AGENTS.md           # Reglas arquitectónicas, financieras y de seguridad del proyecto
├── vercel.json         # Rewrite SPA y cabeceras HTTP de seguridad
└── vite.config.js      # Configuración de build con code-splitting por chunks
```

---

## Instalación y ejecución local

### 1. Prerrequisitos
- **Node.js** `v18+` y **npm**
- Proyecto activo en **Supabase Cloud**

### 2. Configurar base de datos en Supabase
Ejecuta los scripts en el **SQL Editor** de Supabase en este orden:

1. `supabase/01_schema.sql`
2. `supabase/02_rls_triggers_storage.sql`
3. `supabase/03_seed_dev.sql`
4. Crea las cuentas de prueba en **Supabase Auth → Users** (`corredor.a@nuam.test`, `corredor.b@nuam.test`, `auditor@nuam.test`, `admin@nuam.test` con *Auto Confirm User*) y ejecuta el bloque comentado al final de `supabase/03_seed_dev.sql` para vincular sus perfiles en `public.usuario_perfil`.
5. *(Opcional)* Ejecuta `supabase/04_verify_rls.sql` para validar las políticas RLS en una subtransacción con rollback automático.

### 3. Variables de entorno
Copia `.env.example` a `.env.local` en la raíz del proyecto y completa tus credenciales públicas de Supabase:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon-publica-aqui
```

> Nunca expongas `SUPABASE_SERVICE_ROLE_KEY` en el frontend ni con prefijo `VITE_`.

### 4. Instalar dependencias y levantar servidor

```bash
npm install
npm run dev
```

*(En Windows también puedes usar `iniciar_nuam.bat` como acceso directo).*

---

## Scripts de calidad y pruebas

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el servidor local de desarrollo con Vite. |
| `npm run build` | Genera el build optimizado de producción en `dist/`. |
| `npm run lint` | Ejecuta ESLint (incluye la regla arquitectónica de desacoplamiento de capas). |
| `npm test` | Ejecuta la suite de pruebas unitarias con Vitest (`21/21` casos sobre motor tributario y diff de auditoría). |
| `npm run benchmark` | Ejecuta el benchmark cliente de parseo y validación de `10.000` filas CSV (`< 500 ms`). |
| `npm run test:e2e` | Ejecuta la suite E2E con Playwright Chromium (requiere copiar `.env.e2e.example` a `.env.e2e.local` y definir `E2E_PASSWORD`). |

Para más detalles sobre los casos de prueba (`CP-01` a `CP-20`) y la colección Postman de pruebas RLS, consulta [`qa/MATRIZ_RESULTADOS_QA.md`](qa/MATRIZ_RESULTADOS_QA.md) y [`qa/README_QA.md`](qa/README_QA.md).

---

## Despliegue en Vercel

1. Importa el repositorio en **Vercel** con el preset **Vite**.
2. Configura únicamente `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en **Project Settings → Environment Variables** para **Production** y **Preview**.
3. `vercel.json` se encarga del enrutamiento SPA (`/(.*) -> /index.html`) y las cabeceras de seguridad HTTP.
