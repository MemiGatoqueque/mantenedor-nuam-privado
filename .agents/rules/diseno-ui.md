---
trigger: model_decision
description: Aplicar al construir o modificar vistas React, componentes UI, tokens de Tailwind CSS v4, tablas financieras, formularios tributarios o vistas previas CSV en Mantenedor de Calificaciones Tributarias nuam Exchange.
---

# Regla Contextual: Diseño UI y Tokens Visuales

## 1. Paleta de Colores Oficial (Tailwind CSS v4 `@theme` en `src/index.css`)

- **Primario:** `#0F2942` (`--color-primary`)
- **Acento:** `#1D63DC` (`--color-accent`)
- **Fondos:** `#F8FAFC` (`--color-bg-app`) y `#FFFFFF` (`--color-bg-surface`)
- **Estados semánticos:**
  - Éxito: `#15803D` (`--color-success`)
  - Alerta: `#B45309` (`--color-warning`)
  - Error: `#B91C1C` (`--color-error`)

## 2. Badges de Origen

- **Bolsa:** Fondo `#DBEAFE` (`bg-badge-bolsa-bg`) / Texto `#1E40AF` (`text-badge-bolsa-text`)
- **Corredora:** Fondo `#FEF3C7` (`bg-badge-corredora-bg`) / Texto `#92400E` (`text-badge-corredora-text`)

## 3. Tipografía y Formato Numérico

- **UI general:** `Inter` (`--font-sans`)
- **Valores financieros, montos y factores tributarios:** `JetBrains Mono` (`--font-mono`) con **`tabular-nums`** obligatorio (utilidad `.numeric-tabular`) para alineación vertical exacta en columnas y contadores.

## 4. Diseño Responsive (Enfoque Mobile-First)

Diseñar primero para pantallas móviles y escalar progresivamente según los siguientes puntos de corte:
- **Móvil:** `< 768px` (apilado vertical, tarjetas o tablas con scroll horizontal controlado).
- **Tablet:** `768px - 1023px` (`md:` / previo a `lg:`).
- **Escritorio:** `>= 1024px` (`lg:` en adelante, grillas completas y navegación expandida).

## 5. Patrones UI Obligatorios

- **Tablas financieras (`TablaCalificaciones`):** La columna **`Instrumento`** debe permanecer fija (**`sticky`** a la izquierda) durante el desplazamiento horizontal de los factores tributarios.
- **Formulario tributario (`FormularioTributario`):** Debe mostrar un **contador en vivo de `Suma F8-F16`** calculado con `Decimal.js` (8 decimales), indicando visualmente con colores semánticos cuando cumple `<= 1.00000000` o excede el límite.
- **Vista previa de carga masiva (`DropzoneCSV` / `VistaCargaCSV`):** Debe separar los resultados del parseo en **pestañas independientes** para registros **Válidos** vs **Errores**, mostrando el detalle de fila y motivo de rechazo antes de confirmar la carga.
