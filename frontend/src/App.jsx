import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { RoomPage } from './pages/RoomPage.jsx';
import { LiveAuctionStage } from './components/LiveAuctionStage.jsx';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/room/:code" element={<RoomPage />} />
        <Route
          path="/arena"
          element={
            <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
              <LiveAuctionStage />
            </div>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
