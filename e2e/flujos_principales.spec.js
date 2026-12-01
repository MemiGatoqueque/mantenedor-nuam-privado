import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const EJERCICIO_PRUEBA = '2025';
const SECUENCIA_MANUAL_PRUEBA = '9901';
const SECUENCIA_REALTIME_PRUEBA = '9902';

function cargarVariablesEnvE2E() {
  const archivoEnv = path.resolve(process.cwd(), '.env.e2e.local');
  const varsArchivo = {};

  if (existsSync(archivoEnv)) {
    const contenido = readFileSync(archivoEnv, 'utf-8');
    for (const lineaRaw of contenido.split(/\r?\n/)) {
      const linea = lineaRaw.trim();
      if (!linea || linea.startsWith('#')) {
        continue;
      }
      const idxIgual = linea.indexOf('=');
      if (idxIgual <= 0) {
        continue;
      }
      const clave = linea.slice(0, idxIgual).trim();
      let valor = linea.slice(idxIgual + 1).trim();
      if (
        (valor.startsWith('"') && valor.endsWith('"')) ||
        (valor.startsWith("'") && valor.endsWith("'"))
      ) {
        valor = valor.slice(1, -1);
      }
      varsArchivo[clave] = valor;
    }
  }

  const leer = (clave, defecto = '') => {
    const valorEnv = process.env[clave];
    if (typeof valorEnv === 'string' && valorEnv.trim() !== '') {
      return valorEnv.trim();
    }
    const valorArchivo = varsArchivo[clave];
    if (typeof valorArchivo === 'string' && valorArchivo.trim() !== '') {
      return valorArchivo.trim();
    }
    return defecto;
  };

  return {
    password: leer('E2E_PASSWORD'),
    corredorAEmail: leer('E2E_CORREDOR_A_EMAIL', 'corredor.a@nuam.test'),
    corredorBEmail: leer('E2E_CORREDOR_B_EMAIL', 'corredor.b@nuam.test'),
    auditorEmail: leer('E2E_AUDITOR_EMAIL', 'auditor@nuam.test'),
    adminEmail: leer('E2E_ADMIN_EMAIL', 'admin@nuam.test'),
  };
}

const E2E_ENV = cargarVariablesEnvE2E();

function asegurarCredencialesE2E() {
  if (!E2E_ENV.password) {
    throw new Error(
      [
        'Falta la variable E2E_PASSWORD para ejecutar la suite E2E.',
        'Copia .env.e2e.example a .env.e2e.local en la raíz del proyecto y completa E2E_PASSWORD=<contraseña_cuentas_prueba>.',
      ].join(' ')
    );
  }
}

async function esperarTablaLista(page) {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 20_000 });
}

async function iniciarSesionUI(page, email, password) {
  await page.goto('/login');
  await expect(page.locator('#login-email')).toBeVisible();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 });
  await expect(
    page.getByRole('heading', { name: 'Calificaciones Tributarias', level: 1 })
  ).toBeVisible();
  await esperarTablaLista(page);
}

async function seleccionarInstrumentoPorNemonico(page, nemonico) {
  const select = page.locator('#ft-instrumento');
  await expect(select).toBeVisible();
  const valor = await select.evaluate((el, target) => {
    const opcion = Array.from(el.options).find((opt) =>
      opt.textContent?.toUpperCase().includes(target.toUpperCase())
    );
    return opcion ? opcion.value : '';
  }, nemonico);

  if (!valor) {
    throw new Error(`No se encontró el instrumento ${nemonico} en el selector #ft-instrumento.`);
  }

  await select.selectOption(valor);
}

async function desactivarParticularEnDashboard(page, nemonico, secuencia) {
  await page.goto('/dashboard');
  await esperarTablaLista(page);

  const inputBusqueda = page.locator('#filtro-busqueda');
  await inputBusqueda.fill(nemonico);

  const fila = page
    .locator('tbody tr')
    .filter({ hasText: nemonico })
    .filter({ hasText: `Sec. #${secuencia}` })
    .filter({ hasText: 'Corredora' })
    .first();

  if ((await fila.count()) === 0) {
    return;
  }

  await fila.getByRole('button', { name: 'Eliminar' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Confirmar eliminación lógica' })
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirmar eliminación' }).click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
  await expect(
    page
      .locator('tbody tr')
      .filter({ hasText: nemonico })
      .filter({ hasText: `Sec. #${secuencia}` })
      .filter({ hasText: 'Corredora' })
  ).toHaveCount(0, { timeout: 15_000 });
}

test.describe.serial('Suite E2E nuam Exchange — Matriz QA (Fase 5B)', () => {
  test.beforeAll(() => {
    asegurarCredencialesE2E();
  });

  test('CP-07: Login como Corredor A, visualización del Dashboard y filtros combinados', async ({
    page,
  }) => {
    await iniciarSesionUI(page, E2E_ENV.corredorAEmail, E2E_ENV.password);

    const header = page.locator('header').first();
    await expect(header.getByText('Corredor', { exact: true })).toBeVisible();
    await expect(header.getByText('Corredora A', { exact: true })).toBeVisible();

    await expect(page.locator('tbody tr').first()).toBeVisible();

    // Filtro por mercado: seleccionar CFI -> muestra CFI-RENTA y oculta CHILE-AC
    const selectMercado = page.locator('#filtro-mercado');
    const opcionCfi = await selectMercado.evaluate((el) => {
      const opt = Array.from(el.options).find((o) => o.textContent?.includes('CFI'));
      return opt ? opt.value : '';
    });
    expect(opcionCfi).not.toBe('');
    await selectMercado.selectOption(opcionCfi);
    await expect(page.locator('tbody tr').filter({ hasText: 'CFI-RENTA' }).first()).toBeVisible();
    await expect(page.locator('tbody tr').filter({ hasText: 'CHILE-AC' })).toHaveCount(0);
    await selectMercado.selectOption('');

    // Filtro por origen: Bolsa y luego Corredora
    await page.locator('#filtro-origen').selectOption('Bolsa');
    const filasBolsa = page.locator('tbody tr');
    await expect(filasBolsa.first()).toBeVisible();
    await expect(filasBolsa.first()).toContainText('Bolsa');

    await page.locator('#filtro-origen').selectOption('Corredora');
    // Puede tener 0 o más filas particulares vigentes según estado previo, luego volvemos a Todos
    await page.locator('#filtro-origen').selectOption('Todos');

    // Filtro por ejercicio comercial verificado en seed/CSV (2025)
    await page.locator('#filtro-ejercicio').selectOption(EJERCICIO_PRUEBA);
    await expect(page.locator('tbody tr').first()).toContainText(EJERCICIO_PRUEBA);

    // Filtro por nemónico
    await page.locator('#filtro-busqueda').fill('CHILE-AC');
    await expect(page.locator('tbody tr').filter({ hasText: 'CHILE-AC' }).first()).toBeVisible();
    await expect(page.locator('tbody tr').filter({ hasText: 'SQM-B' })).toHaveCount(0);

    // Limpiar filtros
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page.locator('#filtro-busqueda')).toHaveValue('');
    await expect(page.locator('#filtro-mercado')).toHaveValue('');
    await expect(page.locator('#filtro-origen')).toHaveValue('Todos');
    await expect(page.locator('#filtro-ejercicio')).toHaveValue('');
    await expect(page.locator('tbody tr').filter({ hasText: 'SQM-B' }).first()).toBeVisible();
  });

  test('CP-08: Bloqueo en vivo en /calculo-manual cuando Suma F8-F16 supera 1.00000000', async ({
    page,
  }) => {
    await iniciarSesionUI(page, E2E_ENV.corredorAEmail, E2E_ENV.password);
    await page.goto('/calculo-manual');
    await expect(page.locator('#ft-instrumento')).toBeVisible();

    await page.locator('#ft-factor_08').fill('0.90000000');
    await page.locator('#ft-factor_09').fill('0.20000000');
    await page.locator('#ft-factor_09').blur();

    const contadorAlerta = page.locator('form [role="alert"]').first();
    await expect(contadorAlerta).toBeVisible();
    await expect(contadorAlerta).toHaveClass(/border-error/);
    await expect(contadorAlerta).toContainText('Suma F8–F16: 1.10000000 / 1.00000000');
    await expect(contadorAlerta).toContainText('Excedido en +0.10000000');
    await expect(contadorAlerta).toContainText(
      'La suma de los factores 8 al 16 supera 1.00000000.'
    );

    const botonGuardar = page.getByRole('button', { name: 'Calcular y Guardar' });
    await expect(botonGuardar).toBeDisabled();
  });

  test('CP-09 y CP-11: Registro manual válido (secuencia 9901), persistencia en Dashboard y eliminación lógica', async ({
    page,
  }) => {
    await iniciarSesionUI(page, E2E_ENV.corredorAEmail, E2E_ENV.password);
    await page.goto('/calculo-manual');
    await expect(page.locator('#ft-instrumento')).toBeVisible();

    try {
      await seleccionarInstrumentoPorNemonico(page, 'CHILE-AC');
      await page.locator('#ft-ejercicio').fill(EJERCICIO_PRUEBA);
      await page.locator('#ft-secuencia').fill(SECUENCIA_MANUAL_PRUEBA);
      await page.locator('#ft-fecha-pago').fill('2025-07-15');
      await page.locator('#ft-monto-reajustado').fill('1250000.50000000');
      await page.locator('#ft-factor_08').fill('0.30000000');
      await page.locator('#ft-factor_09').fill('0.20000000');
      await page.locator('#ft-factor_09').blur();

      await expect(page.locator('form [role="status"]').first()).toContainText(
        'Suma F8–F16: 0.50000000 / 1.00000000'
      );

      const botonGuardar = page.getByRole('button', { name: 'Calcular y Guardar' });
      await expect(botonGuardar).toBeEnabled();
      await botonGuardar.click();

      await expect(
        page.getByRole('heading', { name: 'Calificación particular guardada correctamente' })
      ).toBeVisible({ timeout: 20_000 });

      await page
        .getByRole('status')
        .getByRole('link', { name: 'Volver al Dashboard' })
        .click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await esperarTablaLista(page);

      await page.locator('#filtro-busqueda').fill('CHILE-AC');
      const filaCreada = page
        .locator('tbody tr')
        .filter({ hasText: 'CHILE-AC' })
        .filter({ hasText: `Sec. #${SECUENCIA_MANUAL_PRUEBA}` });

      await expect(filaCreada).toHaveCount(1);
      await expect(filaCreada).toContainText('Corredora');
      await expect(filaCreada).toContainText('0.50000000');

      // CP-11: Eliminación lógica (activo = false) desde Dashboard
      await filaCreada.getByRole('button', { name: 'Eliminar' }).click();
      const dialog = page.getByRole('dialog');
      await expect(
        dialog.getByRole('heading', { name: 'Confirmar eliminación lógica' })
      ).toBeVisible();
      await dialog.getByRole('button', { name: 'Confirmar eliminación' }).click();
      await expect(dialog).toBeHidden({ timeout: 15_000 });

      await expect(page.locator('[role="status"]').filter({ hasText: 'desactivado lógicamente' })).toBeVisible();
      await expect(
        page
          .locator('tbody tr')
          .filter({ hasText: 'CHILE-AC' })
          .filter({ hasText: `Sec. #${SECUENCIA_MANUAL_PRUEBA}` })
          .filter({ hasText: 'Corredora' })
      ).toHaveCount(0);
    } finally {
      await desactivarParticularEnDashboard(page, 'CHILE-AC', SECUENCIA_MANUAL_PRUEBA);
    }
  });

  test('CP-10 y CP-17: Carga masiva CSV mixto con vista previa selectiva, respaldo Storage e historial', async ({
    page,
  }) => {
    await iniciarSesionUI(page, E2E_ENV.corredorAEmail, E2E_ENV.password);
    await page.goto('/carga-csv');

    await expect(
      page.getByRole('heading', { name: 'Carga Masiva CSV', level: 1 })
    ).toBeVisible();

    try {
      const rutaCsv = path.resolve(process.cwd(), 'ejemplos/carga_mixta_prueba.csv');
      const inputArchivo = page.locator('input[type="file"]');
      await inputArchivo.setInputFiles(rutaCsv);

      const vistaPrevia = page.locator('section[aria-label="Vista previa de validación CSV"]');
      await expect(vistaPrevia).toBeVisible({ timeout: 15_000 });
      await expect(vistaPrevia).toContainText('Total filas leídas');
      await expect(vistaPrevia).toContainText('Válidas listas para guardar');
      await expect(vistaPrevia).toContainText('Filas con error excluidas');

      // Pestaña Registros válidos (3)
      const tabValidos = vistaPrevia.getByRole('tab', { name: /Registros válidos/i });
      const tabErrores = vistaPrevia.getByRole('tab', { name: /Filas con error/i });
      await expect(tabValidos).toContainText('3');
      await expect(tabErrores).toContainText('2');

      const panelValidos = vistaPrevia.getByRole('tabpanel');
      await expect(panelValidos.locator('tbody tr')).toHaveCount(3);
      await expect(panelValidos).toContainText('CHILE-AC');
      await expect(panelValidos).toContainText('ANDINA-B');
      await expect(panelValidos).toContainText('SQM-B');

      // Pestaña Filas con error (2: CP-10 suma > 1 y CP-04 =CMD())
      await tabErrores.click();
      const panelErrores = vistaPrevia.getByRole('tabpanel');
      await expect(panelErrores.locator('tbody tr')).toHaveCount(2);
      await expect(panelErrores).toContainText('Fila 5');
      await expect(panelErrores).toContainText('excede el máximo permitido');
      await expect(panelErrores).toContainText('Fila 6');
      await expect(panelErrores).toContainText('Fórmula maliciosa');

      const botonConfirmar = vistaPrevia.getByRole('button', {
        name: 'Confirmar Carga (3 válidas)',
      });
      await expect(botonConfirmar).toBeEnabled({ timeout: 15_000 });
      await botonConfirmar.click();

      const bannerExito = page.locator('[role="status"]').filter({
        hasText: 'Carga masiva confirmada y respaldada correctamente',
      });
      await expect(bannerExito).toBeVisible({ timeout: 30_000 });
      await expect(bannerExito).toContainText('cargas-csv-privado/corredora_');
      await expect(bannerExito).toContainText('carga_mixta_prueba.csv');

      const historial = page.locator('section[aria-label="Historial reciente de cargas CSV"]');
      const primeraFilaHistorial = historial.locator('tbody tr').first();
      await expect(primeraFilaHistorial).toContainText('carga_mixta_prueba.csv');
      await expect(primeraFilaHistorial).toContainText('5');
      await expect(primeraFilaHistorial).toContainText('3');
      await expect(primeraFilaHistorial).toContainText('2');

      const btnVerErrores = primeraFilaHistorial.getByRole('button', { name: /Ver errores \(2\)/i });
      await expect(btnVerErrores).toBeVisible();
      await btnVerErrores.click();
      await expect(historial).toContainText('Fórmula maliciosa');
    } finally {
      await desactivarParticularEnDashboard(page, 'CHILE-AC', '1001');
      await desactivarParticularEnDashboard(page, 'ANDINA-B', '1002');
      await desactivarParticularEnDashboard(page, 'SQM-B', '1050');
    }
  });

  test('CP-12: Publicación/actualización oficial por Admin Bolsa sin sobrescribir ajuste particular de Corredora A', async ({
    browser,
  }) => {
    // Entero de 32 bits válido para PostgreSQL INTEGER (entre 100000 y 99999999)
    const secuenciaOficial =
      100000 +
      ((Math.floor(Date.now() / 1000) % 899999) * 100 + Math.floor(Math.random() * 100));
    const secuenciaTexto = String(secuenciaOficial);

    const contextAdmin = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contextCorredor = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageAdmin = await contextAdmin.newPage();
    const pageCorredor = await contextCorredor.newPage();

    try {
      // 1. Admin Bolsa publica calificación oficial nueva
      await iniciarSesionUI(pageAdmin, E2E_ENV.adminEmail, E2E_ENV.password);
      await pageAdmin.goto('/admin-oficial');
      await expect(pageAdmin.locator('#ft-instrumento')).toBeVisible();

      await seleccionarInstrumentoPorNemonico(pageAdmin, 'CHILE-AC');
      await pageAdmin.locator('#ft-ejercicio').fill(EJERCICIO_PRUEBA);
      await pageAdmin.locator('#ft-secuencia').fill(secuenciaTexto);
      await pageAdmin.locator('#ft-fecha-pago').fill('2025-07-20');
      await pageAdmin.locator('#ft-monto-reajustado').fill('1000000.00000000');
      await pageAdmin.locator('#ft-estado-publicacion').selectOption('VIGENTE');
      await pageAdmin.locator('#ft-factor_08').fill('0.15000000');
      await pageAdmin.locator('#ft-factor_08').blur();

      await pageAdmin.getByRole('button', { name: 'Publicar Calificación Oficial' }).click();
      await expect(
        pageAdmin.locator('[role="status"]').filter({
          hasText: 'publicada en calificacion_oficial',
        })
      ).toBeVisible({ timeout: 20_000 });

      // 2. Corredor A crea un ajuste particular sobre esa calificación oficial
      await iniciarSesionUI(pageCorredor, E2E_ENV.corredorAEmail, E2E_ENV.password);
      await pageCorredor.locator('#filtro-busqueda').fill('CHILE-AC');
      const filaOficialParaCorredor = pageCorredor
        .locator('tbody tr')
        .filter({ hasText: 'CHILE-AC' })
        .filter({ hasText: `Sec. #${secuenciaTexto}` });
      await expect(filaOficialParaCorredor).toHaveCount(1, { timeout: 20_000 });
      await expect(filaOficialParaCorredor).toContainText('Bolsa');

      await filaOficialParaCorredor.getByRole('button', { name: 'Crear ajuste' }).click();
      const modalAjuste = pageCorredor.getByRole('dialog');
      await expect(modalAjuste).toBeVisible();
      await modalAjuste.locator('#ft-factor_08').fill('0.42000000');
      await modalAjuste.locator('#ft-factor_08').blur();
      await modalAjuste.getByRole('button', { name: 'Calcular y Guardar Ajuste' }).click();
      await expect(modalAjuste).toBeHidden({ timeout: 20_000 });

      const filaAjusteCorredor = pageCorredor
        .locator('tbody tr')
        .filter({ hasText: 'CHILE-AC' })
        .filter({ hasText: `Sec. #${secuenciaTexto}` });
      await expect(filaAjusteCorredor).toContainText('Corredora');
      await expect(filaAjusteCorredor).toContainText('0.42000000');

      // 3. Admin Bolsa actualiza el registro oficial (factor_08 = 0.22000000, RECTIFICADA)
      await pageAdmin.locator('#oficial-filtro-busqueda').fill('CHILE-AC');
      const filaOficialAdmin = pageAdmin
        .locator('tbody tr')
        .filter({ hasText: 'CHILE-AC' })
        .filter({ hasText: `Sec. #${secuenciaTexto}` });
      await expect(filaOficialAdmin).toHaveCount(1);
      await filaOficialAdmin.getByRole('button', { name: 'Editar / Publicar' }).click();

      await pageAdmin.locator('#ft-factor_08').fill('0.22000000');
      await pageAdmin.locator('#ft-factor_08').blur();
      await pageAdmin.locator('#ft-estado-publicacion').selectOption('RECTIFICADA');
      await pageAdmin.getByRole('button', { name: 'Guardar Cambios Oficiales' }).click();

      await expect(
        pageAdmin.locator('[role="status"]').filter({
          hasText: 'sin alterar ajustes particulares de corredoras',
        })
      ).toBeVisible({ timeout: 20_000 });
      await expect(filaOficialAdmin).toContainText('RECTIFICADA');
      await expect(filaOficialAdmin).toContainText('0.22000000');

      // 4. Corredor A recarga y confirma que su ajuste particular sigue intacto (0.42000000)
      await pageCorredor.getByRole('button', { name: 'Actualizar' }).click();
      await expect(filaAjusteCorredor).toContainText('Corredora');
      await expect(filaAjusteCorredor).toContainText('0.42000000');
    } finally {
      // Limpieza de datos efímeros: primero ajuste particular, luego registro oficial
      try {
        await desactivarParticularEnDashboard(pageCorredor, 'CHILE-AC', secuenciaTexto);
      } catch {
        // Ignorar si falló antes de crear el particular
      }
      try {
        await pageAdmin.goto('/admin-oficial');
        await pageAdmin.getByRole('tab', { name: 'Catálogo' }).click();
        await pageAdmin.locator('#oficial-filtro-busqueda').fill('CHILE-AC');
        const filaLimpiarOficial = pageAdmin
          .locator('tbody tr')
          .filter({ hasText: 'CHILE-AC' })
          .filter({ hasText: `Sec. #${secuenciaTexto}` });
        if ((await filaLimpiarOficial.count()) > 0) {
          await filaLimpiarOficial.getByRole('button', { name: 'Desactivar' }).click();
          const dialogDesactivar = pageAdmin.getByRole('dialog');
          await dialogDesactivar.getByRole('button', { name: 'Confirmar desactivación' }).click();
          await expect(dialogDesactivar).toBeHidden({ timeout: 15_000 });
          console.log('CP-12 limpieza: registro oficial desactivado correctamente.');
        } else {
          console.log('CP-12 limpieza: no había registro oficial por limpiar.');
        }
      } catch (errorLimpieza) {
        console.warn('CP-12 limpieza FALLÓ:', String(errorLimpieza).split('\n')[0]);
        // Ignorar si falló antes de crear la oficial
      }
      await contextAdmin.close();
      await contextCorredor.close();
    }
  });

  test('CP-18: Sincronización Realtime en Dashboard entre dos sesiones autenticadas sin recargar', async ({
    browser,
  }) => {
    const contextA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      // Pestaña A: Dashboard escuchando Realtime
      await iniciarSesionUI(pageA, E2E_ENV.corredorAEmail, E2E_ENV.password);
      await expect(pageA.getByText('Realtime activo')).toBeVisible({ timeout: 25_000 });
      await pageA.locator('#filtro-busqueda').fill('ANDINA-B');

      const filaRealtimeEnA = pageA
        .locator('tbody tr')
        .filter({ hasText: 'ANDINA-B' })
        .filter({ hasText: `Sec. #${SECUENCIA_REALTIME_PRUEBA}` });
      await expect(filaRealtimeEnA).toHaveCount(0);

      // Pestaña B: crea nuevo ajuste particular en /calculo-manual
      await iniciarSesionUI(pageB, E2E_ENV.corredorAEmail, E2E_ENV.password);
      await pageB.goto('/calculo-manual');
      await expect(pageB.locator('#ft-instrumento')).toBeVisible();

      await seleccionarInstrumentoPorNemonico(pageB, 'ANDINA-B');
      await pageB.locator('#ft-ejercicio').fill(EJERCICIO_PRUEBA);
      await pageB.locator('#ft-secuencia').fill(SECUENCIA_REALTIME_PRUEBA);
      await pageB.locator('#ft-fecha-pago').fill('2025-07-22');
      await pageB.locator('#ft-monto-reajustado').fill('750000.00000000');
      await pageB.locator('#ft-factor_08').fill('0.27000000');
      await pageB.locator('#ft-factor_08').blur();

      await pageB.getByRole('button', { name: 'Calcular y Guardar' }).click();
      await expect(
        pageB.getByRole('heading', { name: 'Calificación particular guardada correctamente' })
      ).toBeVisible({ timeout: 20_000 });

      // Pestaña A debe mostrar automáticamente el nuevo registro sin recargar
      await expect(filaRealtimeEnA).toHaveCount(1, { timeout: 25_000 });
      await expect(filaRealtimeEnA).toContainText('Corredora');
      await expect(filaRealtimeEnA).toContainText('0.27000000');
    } finally {
      try {
        await desactivarParticularEnDashboard(pageA, 'ANDINA-B', SECUENCIA_REALTIME_PRUEBA);
      } catch {
        // Ignorar si no se creó
      }
      await contextA.close();
      await contextB.close();
    }
  });

  test('CP-20: Diseño responsive en escritorio (1280x800) y móvil (375x812) con tabla sticky y menú colapsable', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await iniciarSesionUI(page, E2E_ENV.corredorAEmail, E2E_ENV.password);

    // Escritorio 1280x800
    const overflowEscritorio = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflowEscritorio.scrollWidth).toBeLessThanOrEqual(overflowEscritorio.innerWidth);

    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeVisible();
    const botonMenuMovil = page.getByRole('button', { name: 'Abrir menú de navegación' });
    await expect(botonMenuMovil).toBeHidden();

    const thInstrumentoEscritorio = page.locator('thead th', { hasText: 'Instrumento' }).first();
    await expect(thInstrumentoEscritorio).toBeVisible();
    const posicionStickyEscritorio = await thInstrumentoEscritorio.evaluate(
      (el) => window.getComputedStyle(el).position
    );
    expect(posicionStickyEscritorio).toBe('sticky');

    // Móvil 375x812
    await page.setViewportSize({ width: 375, height: 812 });

    const overflowMovil = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflowMovil.scrollWidth).toBeLessThanOrEqual(overflowMovil.innerWidth);

    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeHidden();
    await expect(botonMenuMovil).toBeVisible();

    await botonMenuMovil.click();
    const menuMovil = page.locator('#menu-navegacion-movil');
    await expect(menuMovil).toBeVisible();
    await expect(menuMovil.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(menuMovil.getByRole('link', { name: 'Ingreso Manual' })).toBeVisible();
    await expect(menuMovil.getByRole('link', { name: 'Carga CSV' })).toBeVisible();

    await botonMenuMovil.click();
    await expect(menuMovil).toBeHidden();

    const tablaContenedor = page.locator('table').first();
    await expect(tablaContenedor).toBeVisible();
    const posicionStickyMovil = await thInstrumentoEscritorio.evaluate(
      (el) => window.getComputedStyle(el).position
    );
    expect(posicionStickyMovil).toBe('sticky');
  });

  test('Verificación extra Auditor: Solo lectura en Dashboard y visor Diff JSONB en /auditoria sin botones de escritura', async ({
    page,
  }) => {
    await iniciarSesionUI(page, E2E_ENV.auditorEmail, E2E_ENV.password);

    const header = page.locator('header').first();
    await expect(header.getByText('Auditor', { exact: true })).toBeVisible();

    // Dashboard estrictamente de solo lectura
    await expect(page.getByRole('link', { name: '+ Nuevo Ingreso Manual' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Crear ajuste' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);

    // Navegar a /auditoria
    await page.getByRole('link', { name: 'Auditoría' }).click();
    await expect(page).toHaveURL(/\/auditoria$/);
    await expect(
      page.getByRole('heading', { name: 'Bitácora de Auditoría Inmutable', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByText('Registro inmutable (append-only) protegido en PostgreSQL')
    ).toBeVisible();
    await esperarTablaLista(page);

    // Confirmar ausencia total de botones de edición/eliminación/creación
    await expect(page.getByRole('button', { name: /Editar|Eliminar|Desactivar|Guardar/i })).toHaveCount(
      0
    );

    const botonVerDiff = page.getByRole('button', { name: 'Ver diff' }).first();
    await expect(botonVerDiff).toBeVisible({ timeout: 20_000 });
    await botonVerDiff.click();

    await expect(page.getByText(/Visor Diff JSONB — Evento #/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Solo cambios' }).first()).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await page.getByRole('button', { name: 'Snapshot JSON completo' }).first().click();
    await expect(page.getByText('valores_anteriores (JSONB)').first()).toBeVisible();
    await expect(page.getByText('valores_posteriores (JSONB)').first()).toBeVisible();
  });
});
