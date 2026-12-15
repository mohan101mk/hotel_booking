import React, { useState, useEffect } from 'react';
import Title from '../components/Title';
import { assets } from '../assets/assets';
import axios from 'axios';
import useBookingActions from '../hooks/useBookingActions';
import { canCancelBooking, mergeBookingUpdate, paymentLabel } from '../utils/bookingActions';
import { getBookingToday } from '../utils/bookingDates';
import usePageTitle from '../hooks/usePageTitle';
// Removed: import { userBookingsDummyData } from '../assets/assets';

const MyBookings = ({ user, setShowLogin }) => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  usePageTitle('My Bookings');
  const actions = useBookingActions(updated => {
    setBookings(current => current.map(booking => booking._id === updated._id ? mergeBookingUpdate(booking, updated) : booking));
  });

  useEffect(() => {
    const controller = new AbortController();
    const fetchBookings = async () => {
      setLoading(true);
      setError('');
      try {
        const token = localStorage.getItem("token");
        if (!token || !user?.id) {
          setLoading(false);
          // Optionally redirect to login here if not token
          return;
        }

        // Fetch bookings from protected API
        const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/bookings/my-bookings`, {
          headers: { token }, signal: controller.signal
        });

        if (response.data.success) {
          setBookings(response.data.bookings);
        } else {
          // The API call succeeded but returned a logic error
          setError(response.data.message || 'Could not load your bookings.');
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Fetch Bookings Error:", error);
        // Handle network or 500 errors
        setError(error.response?.data?.message || 'Could not load your bookings. Please try again.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchBookings();
    return () => controller.abort();
  }, [user?.id, refresh]);

  if (!user) return <div className="py-28 px-4 text-center">
    <Title title="My Bookings" subTitle="Log in to view your reservations." />
    <button onClick={() => setShowLogin(true)} className="mt-6 rounded bg-black px-6 py-2 text-white">Log in</button>
  </div>;

  // --- LOADING / EMPTY STATE RENDERING ---
  if (loading) {
    return <div className='py-28 md:pt-32 text-center'>Loading your reservations...</div>;
  }
  if (error) return <div className="py-28 px-4 text-center">
    <p role="alert" className="text-red-600">{error}</p>
    <button onClick={() => setRefresh(value => value + 1)} className="mt-4 underline">Try again</button>
  </div>;

  if (bookings.length === 0) {
    return (
      <div className='py-28 md:pt-32 px-4 text-center'>
        <Title title='My Bookings' subTitle='You have no past, current, or upcoming reservations.' align='center' />
        <p className='mt-10 text-lg text-gray-500'>Book your first room to see it here!</p>
      </div>
    );
  }


  return (
    <div className='py-28 md:pb-35 md:pt-32 px-4 md:px-16 lg:px-24 xl:px-32'>
      <Title title='My Bookings' subTitle='Easily manage your past, current, and upcoming hotel reservations in one place.' align='left' />
      <button disabled={Boolean(actions.pendingId)} onClick={() => setRefresh(value => value + 1)} className="mt-4 underline disabled:opacity-50">Refresh payment status</button>
      {actions.error && <p role="alert" className="mt-4 text-red-600">{actions.error}</p>}
      {actions.notice && <p role="status" className="mt-4 text-green-700">{actions.notice}</p>}

      <div className='max-w-6xl mt-8 w-full text-gray-800'>
        {/* Table Header */}
        <div className='hidden md:grid md:grid-cols-[3fr_2fr_1fr] w-full border-b border-gray-300 font-medium text-base py-3'>
          <div className='w-1/3'>Hotels</div>
          <div className='w-1/3'>Date & Timings</div>
          <div className='w-1/3'>Payment</div>
        </div>

        {bookings.map((booking) => {
          // Determine status for UI (isPaid logic)
          const label = paymentLabel(booking);
          const paymentStyle = ['Paid', 'Refunded'].includes(label) ? { dot: 'bg-green-500', text: 'text-green-600' } :
            label === 'Not due' ? { dot: 'bg-gray-400', text: 'text-gray-500' } : { dot: 'bg-amber-500', text: 'text-amber-600' };
          const roomDetails = booking.roomSnapshot || booking.roomId || {
            name: 'Room listing unavailable', hotelName: '', image: '', address: 'Original room details are no longer available.'
          };

          return (
            <div key={booking._id} className='grid grid-cols-1 md:grid-cols-[3fr_2fr_1fr] w-full border-b border-gray-300 py-6 first:border-t'>

              {/* ------ Hotel Details */}
              <div className='flex flex-col md:flex-row'>

                {/* IMAGE FIX: Use the populated room image field */}
                <img src={roomDetails.image || assets.homeIcon} alt='hotel-img' className='min-md:w-44 rounded shadow object-cover h-24 w-24' />

                <div className='flex flex-col gap-1.5 max-md:mt-3 min-md:ml-4'>
                  {/* NAME FIX: Use the populated room name and hotel name */}
                  <p className='font-playfair text-2xl'>
                    {roomDetails.name} {roomDetails.hotelName && <span className='font-inter text-sm'>at {roomDetails.hotelName}</span>}
                  </p>
                  {(!booking.roomId || booking.roomId.isDeleted) && <p className="text-xs text-gray-500">Listing removed; your reservation remains in your history.</p>}

                  <div className='flex items-center gap-1 text-sm text-gray-500 '>
                    <img src={assets.locationIcon} alt='location-icon' />
                    <span>{roomDetails.address || roomDetails.city || 'Address unavailable'}</span>
                  </div>
                  <div className='flex items-center gap-1 text-sm text-gray-500 '>
                    <img src={assets.guestsIcon} alt='guests-icon' />
                    <span>Guests: {booking.guests}</span>
                  </div>
                  <p className='text-base'>Total: ₹{booking.totalPrice}</p>
                  <p className="text-sm">Reservation: {booking.bookingStatus}</p>
                </div>
              </div>

              {/* date and timings */}
              <div className='flex flex-col  md:gap-12 mt-3 gap-8'>
                <div className='flex flex-col md:flex-row gap-8'>
                  <div>
                    <p>Check-In:</p>
                    <p className='text-gray-500 text-sm'>
                      {new Date(booking.checkInDate).toDateString()}
                    </p>
                  </div>
                  <div>
                    <p>Check-Out:</p>
                    <p className='text-gray-500 text-sm'>
                      {new Date(booking.checkOutDate).toDateString()}
                    </p>
                  </div>
                </div>
              </div>

              {/* payment status */}
              <div className='flex flex-col items-start justify-center pt-3'>
                <div className='flex items-center gap-2'>
                  {/* PAYMENT STATUS FIX: Use isPaid boolean derived from paymentStatus string */}
                  <div className={`h-3 w-3 rounded-full ${paymentStyle.dot}`}></div>
                  <p className={`text-sm ${paymentStyle.text}`}>
                    {label}
                  </p>
                </div>
                {booking.bookingStatus === 'Confirmed' && booking.paymentStatus === 'Pending' && <p className="mt-3 text-sm text-gray-600">Pay ₹{booking.totalPrice} at the hotel. The owner will confirm receipt.</p>}
                {label === 'Refund due' && <p className="mt-3 text-sm text-gray-600">Your refund is awaiting confirmation from the hotel.</p>}
                {canCancelBooking(booking, getBookingToday()) && <button disabled={Boolean(actions.pendingId)} onClick={() => actions.act(booking, 'cancel')}
                  className="mt-4 rounded border border-red-300 px-4 py-2 text-sm text-red-600 disabled:opacity-50">
                  {actions.pendingId === booking._id ? 'Cancelling...' : 'Cancel booking'}
                </button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MyBookings;
