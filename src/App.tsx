import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { ToastContainer } from './components/common/ToastContainer';
import { PublicLayout } from './components/layout/PublicLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedAdminRoute } from './components/common/ProtectedAdminRoute';

// Public Pages
import { HomePage } from './pages/public/HomePage';
import { EventsPage } from './pages/public/EventsPage';
import { EventDetailsPage } from './pages/public/EventDetailsPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { FaceScanPage } from './pages/public/FaceScanPage';
import { SearchingPage } from './pages/public/SearchingPage';
import { MyPhotosPage } from './pages/public/MyPhotosPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { PrivacyPage } from './pages/public/PrivacyPage';
import { TermsPage } from './pages/public/TermsPage';
import { NotFoundPage } from './pages/public/NotFoundPage';

// Admin Pages
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminEventsPage } from './pages/admin/AdminEventsPage';
import { AdminEventFormPage } from './pages/admin/AdminEventFormPage';
import { AdminPhotosPage } from './pages/admin/AdminPhotosPage';
import { AdminCloudinaryLibraryPage } from './pages/admin/AdminCloudinaryLibraryPage';
import { AdminAttendeesPage } from './pages/admin/AdminAttendeesPage';
import { AdminAttendeeDetailsPage } from './pages/admin/AdminAttendeeDetailsPage';
import { AdminDownloadsPage } from './pages/admin/AdminDownloadsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Website & Attendee Flow */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:eventId" element={<EventDetailsPage />} />
            <Route path="/events/:eventId/register" element={<RegisterPage />} />
            <Route path="/events/:eventId/scan" element={<FaceScanPage />} />
            <Route path="/events/:eventId/searching" element={<SearchingPage />} />
            <Route path="/events/:eventId/my-photos" element={<MyPhotosPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Direct-URL Admin Login */}
          <Route path="/admin" element={<AdminLoginPage />} />

          {/* Protected Admin Dashboard Routes */}
          <Route element={<ProtectedAdminRoute />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="events" element={<AdminEventsPage />} />
              <Route path="events/new" element={<AdminEventFormPage />} />
              <Route path="events/:eventId/edit" element={<AdminEventFormPage />} />
              <Route path="photos" element={<AdminPhotosPage />} />
              <Route path="cloudinary-library" element={<AdminCloudinaryLibraryPage />} />
              <Route path="attendees" element={<AdminAttendeesPage />} />
              <Route path="attendees/:attendeeId" element={<AdminAttendeeDetailsPage />} />
              <Route path="downloads" element={<AdminDownloadsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>
          </Route>
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
