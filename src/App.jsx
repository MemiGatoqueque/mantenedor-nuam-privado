import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import BarraNavegacion from './components/BarraNavegacion.jsx';
import RutaProtegida from './components/RutaProtegida.jsx';
import VistaAdminOficial from './pages/VistaAdminOficial.jsx';
import VistaAuditoria from './pages/VistaAuditoria.jsx';
import VistaCalculoManual from './pages/VistaCalculoManual.jsx';
import VistaCargaCSV from './pages/VistaCargaCSV.jsx';
import VistaDashboard from './pages/VistaDashboard.jsx';
import VistaLogin from './pages/VistaLogin.jsx';

export default function App() {
  const { pathname } = useLocation();

  if (pathname === '/login') {
    return <VistaLogin />;
  }

  return (
    <div className="min-h-screen bg-bg-app font-sans text-primary lg:pl-60">
      <BarraNavegacion />
      <main className="mx-auto w-full min-w-0 max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        <div key={pathname} className="animate-vista-entrada min-w-0">
        <Routes>
          <Route path="/login" element={<VistaLogin />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/dashboard"
            element={
              <RutaProtegida allowedRoles={['corredor', 'auditor', 'admin_bolsa']}>
                <VistaDashboard />
              </RutaProtegida>
            }
          />
          <Route
            path="/calculo-manual"
            element={
              <RutaProtegida allowedRoles={['corredor']}>
                <VistaCalculoManual />
              </RutaProtegida>
            }
          />
          <Route
            path="/carga-csv"
            element={
              <RutaProtegida allowedRoles={['corredor']}>
                <VistaCargaCSV />
              </RutaProtegida>
            }
          />
          <Route
            path="/auditoria"
            element={
              <RutaProtegida allowedRoles={['auditor', 'admin_bolsa']}>
                <VistaAuditoria />
              </RutaProtegida>
            }
          />
          <Route
            path="/admin-oficial"
            element={
              <RutaProtegida allowedRoles={['admin_bolsa']}>
                <VistaAdminOficial />
              </RutaProtegida>
            }
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        </div>
      </main>
    </div>
  );
}
