import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Splash from './pages/Splash';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Splash → auto-redirect to dashboard */}
          <Route path="/" element={<Splash />} />
          {/* Auth */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          {/* Dashboard with tab variants */}
          <Route path="/dashboard" element={<Dashboard defaultTab="camera" />} />
          <Route path="/upload" element={<Dashboard defaultTab="upload" />} />
          <Route path="/camera" element={<Dashboard defaultTab="camera" />} />
          {/* Legacy fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
