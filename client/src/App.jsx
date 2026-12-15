import React, { Suspense, lazy, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'

// Components
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import LoginPopup from './components/LoginPopup'
import OwnerRoute from './components/OwnerRoute'
import ScrollToTop from './components/ScrollToTop'
import ErrorBoundary from './components/ErrorBoundary'

// Pages
import Home from './pages/Home'
import AllRooms from './pages/AllRooms'
import RoomDetails from './pages/RoomDetails'
import MyBookings from './pages/MyBookings'
import BecomeOwner from './pages/BecomeOwner'
import Login from './pages/Login'
import InfoPage from './pages/InfoPage'
import NotFound from './pages/NotFound'
import useSession from './hooks/useSession'

// Owner pages load only when an owner opens the dashboard, keeping the public site smaller.
const Layout = lazy(() => import('./pages/hotelOwner/Layout'))
const Dashboard = lazy(() => import('./pages/hotelOwner/Dashboard'))
const AddRoom = lazy(() => import('./pages/hotelOwner/AddRoom'))
const ListRoom = lazy(() => import('./pages/hotelOwner/ListRooms'))
const EditRoom = lazy(() => import('./pages/hotelOwner/EditRoom'))
const OwnerBookings = lazy(() => import('./pages/hotelOwner/Bookings'))

const pageLoading = <div className="pt-32 text-center text-gray-500">Loading...</div>;

const App = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isLoading, sessionError, authenticate, updateUser, clearSession, refreshSession } = useSession(location.pathname);

  const [showLogin, setShowLogin] = useState(false);

  // Used by both the public and the owner navbar.
  const logout = () => {
    clearSession();
    navigate("/");
  }

  const isOwnerPath = location.pathname === '/owner' || location.pathname.startsWith('/owner/');

  // Prevent app from rendering until we know if user is logged in
  if (isLoading) {
    return <div className="h-screen flex justify-center items-center">Loading...</div>;
  }

  return (
    <ErrorBoundary>
      <div className='app'>
        <ScrollToTop />
        {showLogin && location.pathname !== '/login' && <LoginPopup setShowLogin={setShowLogin} onAuthenticated={authenticate} />}

        {!isOwnerPath && <Navbar setShowLogin={setShowLogin} user={user} logout={logout} />}
        {sessionError && <div role="alert" className="pt-24 px-4 text-center text-red-600">
          {sessionError} <button onClick={() => refreshSession()} className="ml-2 underline">Retry</button>
        </div>}

        <main className='min-h-[70vh]'>
          <Suspense fallback={pageLoading}>
            <Routes>
              <Route path='/' element={<Home />} />
              <Route path='/login' element={<Login user={user} onAuthenticated={authenticate} clearPopup={() => setShowLogin(false)} />} />
              <Route path='/rooms' element={<AllRooms />} />
              <Route path='/rooms/:id' element={<RoomDetails />} />
              <Route path='/my-bookings' element={<MyBookings key={user?.id || 'guest'} user={user} setShowLogin={setShowLogin} />} />
              <Route path='/become-owner' element={<BecomeOwner user={user} onUserUpdated={updateUser} setShowLogin={setShowLogin} />} />
              {['about', 'help', 'contact', 'privacy', 'terms'].map(page =>
                <Route key={page} path={`/${page}`} element={<InfoPage page={page} />} />)}

              {/* --- PROTECTED OWNER ROUTES --- */}
              <Route
                path='/owner'
                element={
                  <OwnerRoute user={user}>
                    <Layout user={user} logout={logout} />
                  </OwnerRoute>
                }
              >
                <Route index element={<Dashboard />} />
                <Route path="add-room" element={<AddRoom />} />
                <Route path="list-room" element={<ListRoom />} />
                <Route path="edit-room/:id" element={<EditRoom />} />
                <Route path="bookings" element={<OwnerBookings />} />
                <Route path="*" element={<NotFound />} />
              </Route>

              <Route path='*' element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>

        {!isOwnerPath && <Footer />}
      </div>
    </ErrorBoundary>
  )
}

export default App
