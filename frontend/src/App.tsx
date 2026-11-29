import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ToastProvider } from './components/UI';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { HospitalsPage } from './pages/HospitalsPage';
import { WasteClassificationPage } from './pages/WasteClassificationPage';
import { CollectionRequestsPage } from './pages/CollectionRequestsPage';
import { FleetPage } from './pages/FleetPage';
import { RouteOptimizationPage } from './pages/RouteOptimizationPage';
import { CollectorDashboardPage } from './pages/CollectorDashboardPage';
import { TrackingPage } from './pages/TrackingPage';
import { TreatmentFacilityPage } from './pages/TreatmentFacilityPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { IntelligencePage } from './pages/IntelligencePage';
import { AuditPage } from './pages/AuditPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <SocketProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route
                  path="hospitals"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'HOSPITAL_ADMIN']}>
                      <HospitalsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="waste"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'HOSPITAL_ADMIN']}>
                      <WasteClassificationPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="requests"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'HOSPITAL_ADMIN']}>
                      <CollectionRequestsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="fleet"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                      <FleetPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="routes"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'COLLECTION_AGENT']}>
                      <RouteOptimizationPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="collector"
                  element={
                    <ProtectedRoute allowedRoles={['COLLECTION_AGENT', 'SUPER_ADMIN']}>
                      <CollectorDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="tracking" element={<TrackingPage />} />
                <Route
                  path="facility"
                  element={
                    <ProtectedRoute allowedRoles={['TREATMENT_OPERATOR', 'SUPER_ADMIN']}>
                      <TreatmentFacilityPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="analytics"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'HOSPITAL_ADMIN']}>
                      <AnalyticsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="intelligence"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'HOSPITAL_ADMIN']}>
                      <IntelligencePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="audit"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                      <AuditPage />
                    </ProtectedRoute>
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </SocketProvider>
    </AuthProvider>
  );
};

export default App;
