import React, { useState, useEffect, useRef } from 'react'
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom'
import { assets, facilityIcons, roomCommonData } from '../assets/assets'
import usePageTitle from '../hooks/usePageTitle'
import axios from 'axios'
import '../index.css'
import { getBookingToday, nextBookingDate } from '../utils/bookingDates'
import { bookingFormFromLocation } from '../utils/navigation'
import { roomImageUrls } from '../utils/roomImages'

const RoomDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();

    // --- LOGIC STATES ---
    const [room, setRoom] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [mainImage, setMainImage] = useState(null);

    // --- BOOKING/FORM STATES ---
    const [formData, setFormData] = useState(() => bookingFormFromLocation(location));
    const [totalPrice, setTotalPrice] = useState(0);
    const [isAvailable, setIsAvailable] = useState(false);
    const [isChecking, setIsChecking] = useState(false);
    const [availabilityMessage, setAvailabilityMessage] = useState('');
    const [isBooking, setIsBooking] = useState(false);
    const bookingInFlight = useRef(false);
    usePageTitle(room ? `${room.name} at ${room.hotelName}` : 'Room details');

    // --- HELPER FUNCTION: CALCULATE NIGHTS ---
    const calculateNights = (checkIn, checkOut) => {
        if (!checkIn || !checkOut) return 0;
        const checkInTime = new Date(checkIn).getTime();
        const checkOutTime = new Date(checkOut).getTime();
        if (checkOutTime <= checkInTime) return 0;

        const oneDay = 24 * 60 * 60 * 1000;
        return Math.ceil((checkOutTime - checkInTime) / oneDay);
    }

    // --- API CALLS ---

    // 1. Fetch Room Details
    useEffect(() => {
        const controller = new AbortController();
        const fetchRoom = async () => {
            setLoading(true);
            setLoadError('');
            try {
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/rooms/${id}`, { signal: controller.signal });
                if (response.data.success) {
                    const fetchedRoom = response.data.room;
                    setRoom(fetchedRoom);
                    setMainImage(roomImageUrls(fetchedRoom)[0]);
                } else {
                    setRoom(null);
                }
            } catch (error) {
                if (controller.signal.aborted) return;
                setRoom(null);
                // A 404 means the room really is missing; anything else is a connection or server problem.
                if (error.response?.status !== 404) {
                    console.error("Error fetching room details:", error);
                    setLoadError(error.response?.data?.message || 'Could not load this room. The server may be waking up — please try again.');
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        fetchRoom();
        return () => controller.abort();
    }, [id, loadAttempt]);

    // 2. Check Availability & Price (Triggers on date change)
    useEffect(() => {
        setAvailabilityMessage('');
        if (!room || !formData.checkInDate || !formData.checkOutDate) {
            setIsAvailable(false);
            setTotalPrice(0);
            return;
        }

        const nights = calculateNights(formData.checkInDate, formData.checkOutDate);
        if (nights === 0) {
            setIsAvailable(false);
            setTotalPrice(0);
            setAvailabilityMessage('Check-out must be after check-in.');
            return;
        }
        if (!Number.isSafeInteger(formData.guests) || formData.guests < 1) {
            setIsAvailable(false);
            setTotalPrice(0);
            setAvailabilityMessage('Enter at least one guest.');
            return;
        }

        // Cancel an older check when dates or guests change, so a slow reply cannot overwrite a newer one.
        const controller = new AbortController();
        const checkAvailabilityAndPrice = async () => {
            setIsChecking(true);
            setIsAvailable(false);
            try {
                const checkResponse = await axios.post(`${import.meta.env.VITE_API_URL}/api/bookings/check`, {
                    roomId: room._id,
                    checkInDate: formData.checkInDate,
                    checkOutDate: formData.checkOutDate,
                    guests: formData.guests
                }, { signal: controller.signal });

                if (checkResponse.data.success) {
                    setTotalPrice(nights * checkResponse.data.roomPrice);
                    setIsAvailable(true);
                } else {
                    setTotalPrice(0);
                    setAvailabilityMessage(checkResponse.data.message || 'Room is unavailable for these dates.');
                }
            } catch (error) {
                if (controller.signal.aborted) return;
                setTotalPrice(0);
                setAvailabilityMessage(error.response?.data?.message || 'Could not check availability. Please try again.');
                console.error("Availability check failed:", error);
            } finally {
                if (!controller.signal.aborted) setIsChecking(false);
            }
        };
        checkAvailabilityAndPrice();
        return () => controller.abort();
    }, [formData.checkInDate, formData.checkOutDate, formData.guests, room]);


    // 3. Final Submission: CREATE BOOKING
    const handleBookingSubmit = async (e) => {
        e.preventDefault();
        if (bookingInFlight.current) return;
        if (!isAvailable || totalPrice === 0) return alert("Please check availability and ensure dates are valid.");

        try {
            const token = localStorage.getItem("token");
            if (!token) return navigate('/login', {
                state: { returnTo: location.pathname + location.search, bookingForm: formData }
            });

            bookingInFlight.current = true;
            setIsBooking(true);
            const bookingResponse = await axios.post(`${import.meta.env.VITE_API_URL}/api/bookings/create`, {
                roomId: room._id,
                checkInDate: formData.checkInDate,
                checkOutDate: formData.checkOutDate,
                guests: formData.guests
            }, {
                headers: { token }
            });

            if (bookingResponse.data.success) {
                alert(`Booking Successful! Total Price: ₹${bookingResponse.data.totalPrice}. Status: Payment Pending.`);
                navigate('/my-bookings');
            } else {
                alert(bookingResponse.data.message);
            }

        } catch (error) {
            if (error.response?.status === 409) {
                setIsAvailable(false);
                setTotalPrice(0);
                setAvailabilityMessage(error.response.data?.message || 'Room is unavailable for these dates.');
            }
            alert(error.response?.data?.message || "Booking failed. Please try again.");
            console.error("Booking submission error:", error);
        } finally {
            bookingInFlight.current = false;
            setIsBooking(false);
        }
    };


    // --- RENDER LOGIC ---
    if (loading) return <div className='pt-32 text-center'>Loading details...</div>
    if (loadError) return <div role="alert" className='pt-32 px-4 text-center'>
        <p className='text-red-600'>{loadError}</p>
        <button onClick={() => setLoadAttempt(value => value + 1)} className='mt-4 underline'>Try again</button>
    </div>
    if (!room) return <div className='pt-32 text-center'>Room not found.</div>

    const today = getBookingToday();
    const earliestCheckout = nextBookingDate(formData.checkInDate || today);

    return (
        <div className='py-28 md:py-35 px-4 md:px-16 lg:px-24 xl:px-32'>

            {/* Room Details Header */}
            <div className='flex flex-col md:flex-row items-start md:items-center gap-2'>
                <h1 className='text-3xl md:text-4xl font-playfair'>
                    {room.name} <span className='font-inter text-sm'>at {room.hotelName}</span>
                </h1>
                <p className='text-xs font-inter py-1.5 px-3 text-white bg-blue-600 rounded-full'>
                    Up to {room.capacity} guest{room.capacity === 1 ? '' : 's'}
                </p>
            </div>

            <div className='flex items-center gap-1 text-gray-500 mt-2'>
                <img src={assets.locationIcon} alt="" />
                <span>{room.address}, {room.city}</span>
            </div>

            {/* Room gallery */}
            <div className='flex flex-col mt-6 gap-3'>
                <div className='lg:w-full w-full'>
                    <img src={mainImage} alt="Room Main Image"
                        className='w-full h-[400px] object-cover rounded-xl shadow-lg' />
                </div>
            </div>
            {roomImageUrls(room).length > 1 && <div className="mt-4 flex flex-wrap gap-3">
                {roomImageUrls(room).map((url, index) => <button type="button" key={url}
                    aria-label={`View room photo ${index + 1}`} aria-pressed={mainImage === url}
                    onClick={() => setMainImage(url)} className={`rounded-lg border-2 p-1 ${mainImage === url ? 'border-blue-600' : 'border-transparent'}`}>
                    <img src={url} alt={`Room photo ${index + 1}`} className="h-20 w-28 rounded object-cover" />
                </button>)}
            </div>}

            {/* Room Highlights */}
            <div className='flex flex-col md:flex-row md:justify-between mt-10'>
                <div className='flex flex-col'>
                    <h2 className='text-3xl md:text-4xl font-playfair'>About this room</h2>
                    <p className='mt-3 max-w-3xl text-gray-600 whitespace-pre-line'>{room.description}</p>
                    <div className='flex flex-wrap items-center mt-3 mb-6 gap-4'>
                        {room.amenities.map((item, index) => (
                            <div key={index} className='flex items-center gap-2 px-3 py-2
                            rounded-lg bg-gray-100'>
                                <img src={facilityIcons[item] || assets.starIconFilled} alt="" className='w-5 h-5' />
                                <p className='text-xs'>{item}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <p className='text-2xl font-medium whitespace-nowrap max-md:mt-2'>₹{room.price.toLocaleString('en-IN')}<span className='text-base text-gray-500'> /night</span></p>
            </div>

            {/* --- CHECKIN CHECKOUT & BOOKING FORM --- */}
            <form onSubmit={handleBookingSubmit}
                className='flex flex-col md:flex-row items-start md:items-center justify-between bg-white shadow-[0px_0px_20px_rgba(0,0,0,0.15)] p-6 rounded-xl mx-auto mt-16 max-w-6xl'>

                {/* Input Fields */}
                <div className='flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-10 text-gray-500'>
                    {/* Check-In */}
                    <div className='flex flex-col'>
                        <label htmlFor="checkInDate" className='font-medium'>Check-In</label>
                        <input type="date" id='checkInDate' min={today}
                            value={formData.checkInDate}
                            onChange={(e) => setFormData({ ...formData, checkInDate: e.target.value })}
                            className='w-full rounded border border-gray-300 px-3 py-2 mt-1.5 outline-none' required />
                    </div>
                    {/* Divider */}
                    <div className='w-px h-15 bg-gray-300/70 max-md:hidden'></div>

                    {/* Check-Out */}
                    <div className='flex flex-col'>
                        <label htmlFor="checkOutDate" className='font-medium'>Check-Out</label>
                        <input type="date" id='checkOutDate'
                            min={earliestCheckout}
                            value={formData.checkOutDate}
                            onChange={(e) => setFormData({ ...formData, checkOutDate: e.target.value })}
                            className='w-full rounded border border-gray-300 px-3 py-2 mt-1.5 outline-none' required />
                    </div>
                    {/* Divider */}
                    <div className='w-px h-15 bg-gray-300/70 max-md:hidden'></div>

                    {/* Guests */}
                    <div className='flex flex-col'>
                        <label htmlFor="guests" className='font-medium'>Guests</label>
                        <input type="number" id='guests' min="1" max={room.capacity} step="1"
                            value={formData.guests}
                            onChange={(e) => setFormData({ ...formData, guests: Number(e.target.value) })}
                            className='w-full rounded border border-gray-300 px-3 py-2 mt-1.5 outline-none' required />
                    </div>
                </div>

                {/* Price Display & Button (New Integrated Box) */}
                <div className='flex flex-col items-end max-md:w-full max-md:mt-6'>
                    {availabilityMessage && !isChecking && (
                        <p role="status" className='mb-3 max-w-xs text-right text-sm text-red-600'>{availabilityMessage}</p>
                    )}
                    {totalPrice > 0 && !isChecking && (
                        <p className={`text-2xl font-bold mb-3 ${isAvailable ? 'text-green-600' : 'text-red-500'}`}>
                            ₹{totalPrice.toLocaleString('en-IN')} Total
                        </p>
                    )}
                    <button
                        type='submit'
                        disabled={!isAvailable || isChecking || isBooking || totalPrice === 0}
                        className={`transition-all text-white rounded-md max-md:w-full md:px-16 py-3 md:py-4 text-base cursor-pointer ${!isAvailable || isChecking || isBooking || totalPrice === 0 ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#2563eb] hover:bg-[#1e40af]'
                            }`}
                    >
                        {isBooking ? "Booking..." : isChecking ? "Checking..." : isAvailable ? "BOOK NOW" : "Unavailable / Select Dates"}
                    </button>
                </div>
            </form>

            {/* common specifications - Use original map logic */}
            <div className='mt-25 space-y-4'>
                {roomCommonData.map((spec, index) => (
                    <div key={index} className='flex items-start gap-2'>
                        <img src={spec.icon} alt={`${spec.title}-icon`} className='w-6.5' />
                        <div>
                            <p className='text-base'>{spec.title}</p>
                            <p className='text-gray-500'>{spec.description}</p>
                        </div>
                    </div>
                ))}
            </div>

            <div className='max-w-3xl border-y border-gray-300 my-15 py-10 text-gray-500'>
                <p>You pay the full amount at {room.hotelName} when you arrive. Check-in details are shared by the hotel; for questions before your stay, contact the hotel at the address above.</p>
            </div>

            <div className='flex flex-col items-start gap-4'>
                <div className='flex gap-4 items-center'>
                    <img src={assets.userIcon} alt="" className='h-14 w-14 md:h-18 md:w-18 rounded-full bg-gray-100 p-3' />
                    <div>
                        <p className='text-lg md:text-xl'>Hosted by {room.hotelName}</p>
                        <p className='text-gray-500'>{room.city}</p>
                    </div>
                </div>
                <Link to='/contact' className='px-6 py-2.5 mt-4 rounded text-white bg-[#2563eb] hover:bg-[#1e40af] transition-all'>Questions? Contact us</Link>
            </div>
        </div>
    )
}
export default RoomDetails
