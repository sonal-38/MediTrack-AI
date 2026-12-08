import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { MedicationProvider } from "./context/MedicationContext";
import DashboardPage from "./pages/DashboardPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import MedicineDetailsPage from "./pages/MedicineDetailsPage";
import MyMedicinesPage from "./pages/MyMedicinesPage";
import PlaceholderPage from "./pages/PlaceholderPage";
import RegisterPage from "./pages/RegisterPage";
import ScanMedicalBillPage from "./pages/ScanMedicalBillPage";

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
              <Route
                path="/schedule"
                element={<PlaceholderPage section="schedule" />}
              />
              <Route
                path="/medication-history"
                element={<PlaceholderPage section="medication-history" />}
              />
              <Route
                path="/assistant"
                element={<PlaceholderPage section="assistant" />}
              />
              <Route
                path="/symptoms"
                element={<PlaceholderPage section="symptoms" />}
              />
              <Route
                path="/reports"
                element={<PlaceholderPage section="reports" />}
              />
              <Route
                path="/doctors"
                element={<PlaceholderPage section="doctors" />}
              />
              <Route
                path="/settings"
                element={<PlaceholderPage section="settings" />}
              />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MedicationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
