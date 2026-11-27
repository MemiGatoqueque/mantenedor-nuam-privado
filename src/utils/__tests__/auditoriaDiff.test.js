import { describe, expect, it } from 'vitest';
import {
  calcularDiffAuditoria,
  formatearSnapshotAuditoria,
  sanearTextoBusquedaPostgrest,
  truncarUuid,
} from '../auditoriaDiff.js';

describe('Utilidad de Auditoría JSONB — calcularDiffAuditoria (Fase 4)', () => {
  it('INSERT: cuando valores_anteriores es null, clasifica todos los campos como agregado con 8 decimales Decimal.js', () => {
    const valoresPosteriores = {
      calif_oficial_id: 'bbbbbbbb-0001-4000-8000-000000000001',
      instrumento_id: 'aaaaaaaa-0001-4000-8000-000000000001',
      ejercicio_comercial: 2025,
      secuencia_evento: 1001,
      fecha_pago: '2025-05-15',
      monto_reajustado: 1542000.5,
      factor_08: 0.12345678,
      factor_09: '0.05',
      factor_10: 0,
      factor_37: 0,
      estado_publicacion: 'VIGENTE',
      activo: true,
    };

    const diff = calcularDiffAuditoria(null, valoresPosteriores);

    expect(diff.resumen.agregados).toBe(Object.keys(valoresPosteriores).length);
    expect(diff.resumen.modificados).toBe(0);
    expect(diff.resumen.eliminados).toBe(0);
    expect(diff.resumen.sinCambio).toBe(0);
    expect(diff.soloCambios).toHaveLength(Object.keys(valoresPosteriores).length);

    const campoMonto = diff.campos.find((c) => c.campo === 'monto_reajustado');
    expect(campoMonto).toMatchObject({
      estado: 'agregado',
      esNumericoTributario: true,
      valorAnteriorFormateado: '—',
      valorPosteriorFormateado: '1542000.50000000',
      diferencia: null,
    });

    const campoF08 = diff.campos.find((c) => c.campo === 'factor_08');
    expect(campoF08).toMatchObject({
      estado: 'agregado',
      valorAnteriorFormateado: '—',
      valorPosteriorFormateado: '0.12345678',
    });

    const campoF09 = diff.campos.find((c) => c.campo === 'factor_09');
    expect(campoF09?.valorPosteriorFormateado).toBe('0.05000000');

    const campoF10 = diff.campos.find((c) => c.campo === 'factor_10');
    expect(campoF10?.valorPosteriorFormateado).toBe('0.00000000');
  });

  it('UPDATE: detecta cambio en factor_08 con diferencia exacta Decimal.js e ignora diferencias de formato equivalentes', () => {
    const valoresAnteriores = {
      calif_particular_id: 'cccccccc-0001-4000-8000-000000000001',
      monto_reajustado: 1000,
      factor_08: 0.1,
      factor_09: 0,
      activo: true,
    };

    const valoresPosteriores = {
      calif_particular_id: 'cccccccc-0001-4000-8000-000000000001',
      monto_reajustado: '1000.00000000',
      factor_08: '0.30000000',
      factor_09: '0.00000000',
      activo: true,
    };

    const diff = calcularDiffAuditoria(valoresAnteriores, valoresPosteriores);

    expect(diff.resumen.modificados).toBe(1);
    expect(diff.resumen.sinCambio).toBe(4);
    expect(diff.soloCambios).toHaveLength(1);

    const f08 = diff.modificados[0];
    expect(f08).toMatchObject({
      campo: 'factor_08',
      estado: 'modificado',
      valorAnteriorFormateado: '0.10000000',
      valorPosteriorFormateado: '0.30000000',
      diferencia: '+0.20000000',
    });

    // Verifica que 0 vs '0.00000000' y 1000 vs '1000.00000000' se clasifiquen como sin_cambio
    const monto = diff.sinCambio.find((c) => c.campo === 'monto_reajustado');
    expect(monto).toMatchObject({
      estado: 'sin_cambio',
      valorAnteriorFormateado: '1000.00000000',
      valorPosteriorFormateado: '1000.00000000',
    });
  });

  it('ELIMINACION_LOGICA: detecta transición de activo true a false manteniendo el resto sin cambio', () => {
    const valoresAnteriores = {
      calif_particular_id: 'cccccccc-0002-4000-8000-000000000002',
      factor_08: '0.25000000',
      activo: true,
    };

    const valoresPosteriores = {
      calif_particular_id: 'cccccccc-0002-4000-8000-000000000002',
      factor_08: '0.25000000',
      activo: false,
    };

    const diff = calcularDiffAuditoria(valoresAnteriores, valoresPosteriores);

    expect(diff.resumen.totalCambios).toBe(1);
    expect(diff.resumen.modificados).toBe(1);
    expect(diff.resumen.sinCambio).toBe(2);
    expect(diff.soloCambios[0]).toMatchObject({
      campo: 'activo',
      estado: 'modificado',
      valorAnteriorFormateado: 'true',
      valorPosteriorFormateado: 'false',
      diferencia: null,
    });
  });

  it('maneja campos eliminados, notación científica a 8 decimales, deltas negativos y texto plano seguro (CS-05)', () => {
    const diff = calcularDiffAuditoria(
      {
        factor_08: '0.50000000',
        factor_16: 1e-7,
        campo_legado: '<script>alert(1)</script>',
      },
      {
        factor_08: '0.12500000',
        factor_16: '0.00000010',
      }
    );

    expect(diff.modificados).toHaveLength(1);
    expect(diff.modificados[0]).toMatchObject({
      campo: 'factor_08',
      diferencia: '-0.37500000',
    });

    const f16 = diff.sinCambio.find((c) => c.campo === 'factor_16');
    expect(f16?.valorAnteriorFormateado).toBe('0.00000010');

    expect(diff.eliminados).toHaveLength(1);
    expect(diff.eliminados[0]).toMatchObject({
      campo: 'campo_legado',
      estado: 'eliminado',
      valorAnteriorFormateado: '<script>alert(1)</script>',
      valorPosteriorFormateado: '—',
    });

    expect(calcularDiffAuditoria(null, null).resumen.totalCampos).toBe(0);
    expect(formatearSnapshotAuditoria(null)).toBe('null');
    expect(formatearSnapshotAuditoria({ factor_08: 0.2 })).toContain(
      '"factor_08": "0.20000000"'
    );
  });

  it('sanea entradas arbitrarias para filtros PostgREST y trunca UUIDs de forma segura', () => {
    expect(
      sanearTextoBusquedaPostgrest('Juan, (admin)*%\\"')
    ).toBe('Juan admin');
    expect(sanearTextoBusquedaPostgrest('bbbbbbbb-0001-4000-8000-000000000001')).toBe(
      'bbbbbbbb-0001-4000-8000-000000000001'
    );
    expect(truncarUuid(null)).toBe('—');
    expect(truncarUuid('bbbbbbbb-0001-4000-8000-000000000001')).toBe('bbbbbbbb…');
  });
});
