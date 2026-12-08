import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { MedicationProvider } from "./context/MedicationContext";
import AssistantPage from "./pages/AssistantPage";
import ConsultationsPage from "./pages/ConsultationsPage";
import DashboardPage from "./pages/DashboardPage";
import DoctorProfilePage from "./pages/DoctorProfilePage";
import DoctorsPage from "./pages/DoctorsPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import MedicationHistoryPage from "./pages/MedicationHistoryPage";
import MedicineDetailsPage from "./pages/MedicineDetailsPage";
import MyMedicinesPage from "./pages/MyMedicinesPage";
import RegisterPage from "./pages/RegisterPage";
import ReportPreviewPage from "./pages/ReportPreviewPage";
import ReportsPage from "./pages/ReportsPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ScanMedicalBillPage from "./pages/ScanMedicalBillPage";
import SchedulePage from "./pages/SchedulePage";
import SettingsPage from "./pages/SettingsPage";
import SymptomHistoryPage from "./pages/SymptomHistoryPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <MedicationProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3200,
              style: {
                background: "#FFFFFF",
                color: "#0F172A",
                border: "1px solid #E2E8F0",
                borderRadius: "12px",
                fontSize: "13px",
                boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08)",
              },
            }}
          />

          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Authenticated Application Shell */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/medicines" element={<MyMedicinesPage />} />
              <Route path="/medicines/scan" element={<ScanMedicalBillPage />} />
              <Route path="/medicines/:id" element={<MedicineDetailsPage />} />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route
                path="/medication-history"
                element={<MedicationHistoryPage />}
              />
              <Route path="/assistant" element={<AssistantPage />} />
              <Route path="/symptoms" element={<SymptomHistoryPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/reports/preview" element={<ReportPreviewPage />} />
              <Route path="/doctors" element={<DoctorsPage />} />
              <Route path="/doctors/:id" element={<DoctorProfilePage />} />
              <Route path="/consultations" element={<ConsultationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MedicationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
