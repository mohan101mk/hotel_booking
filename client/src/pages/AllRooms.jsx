import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { assets, facilityIcons } from '../assets/assets';
import axios from 'axios';
import SearchForm from '../components/SearchForm';
import usePageTitle from '../hooks/usePageTitle';

const AllRooms = () => {
    const location = useLocation();

    const [rooms, setRooms] = useState([]);
    const [cities, setCities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const filters = new URLSearchParams(location.search);
    const city = filters.get('city');
    // Show the city as stored on the listings (e.g. "Goa"), not as typed ("goa").
    const cityLabel = rooms.find(room => room.city?.toLowerCase() === city?.trim().toLowerCase())?.city
        || city?.trim().replace(/\b\w/g, letter => letter.toUpperCase());
    const hasDateFilter = filters.has('checkIn') && filters.has('checkOut');
    const detailsPath = id => `/rooms/${id}${location.search}`;
    usePageTitle(city ? `Hotels in ${cityLabel}` : 'Hotels');

    useEffect(() => {
        const controller = new AbortController();
        axios.get(`${import.meta.env.VITE_API_URL}/api/rooms/cities`, { signal: controller.signal })
            .then(response => { if (response.data.success) setCities(response.data.cities); })
            .catch(() => { /* Suggestions are optional; search still works without them. */ });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const fetchRooms = async () => {
            setLoading(true);
            setError('');
            try {
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/rooms/all-rooms${location.search}`, {
                    signal: controller.signal
                });
                if (response.data.success) setRooms(response.data.rooms);
                else {
                    setRooms([]);
                    setError(response.data.message || 'Could not load room results.');
                }
            } catch (requestError) {
                if (controller.signal.aborted) return;
                setRooms([]);
                setError(requestError.response?.data?.message || 'Could not load room results. The server may be waking up — please try again.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };
        fetchRooms();
        return () => controller.abort();
    }, [location.search, attempt]);

    return (
        <div className='pt-28 md:pt-35 pb-20 px-4 md:px-16 lg:px-24 xl:px-32'>
            <div className='flex flex-col items-start text-left mb-8'>
                <h1 className='font-playfair text-4xl md:text-[40px]'>{city ? `Hotels in ${cityLabel}` : 'Hotel Rooms'}</h1>
                <p className='text-sm md:text-base text-gray-500/90 mt-2 max-w-174'>
                    {loading ? 'Searching rooms...' : `Showing ${rooms.length} ${hasDateFilter ? 'available ' : ''}room${rooms.length === 1 ? '' : 's'}.`}
                </p>
            </div>

            {/* Remounts when the URL changes so the form always shows the current search. */}
            <SearchForm key={location.search} cities={cities} className='mb-8'
                initial={{ city: city || '', checkIn: filters.get('checkIn') || '', checkOut: filters.get('checkOut') || '', capacity: filters.get('capacity') || 1 }} />

            {error && <div role="alert" className="mb-6 text-red-600">
                {error} <button onClick={() => setAttempt(value => value + 1)} className='ml-2 underline'>Try again</button>
            </div>}
            {!loading && !error && rooms.length === 0 && <p className="mb-6 text-gray-600">
                No rooms match your search. Try another destination, date range, or guest count, or <Link to="/rooms" className='underline'>see all hotels</Link>.
            </p>}
            {loading && <p role="status" className='py-10 text-center text-gray-500'>Loading rooms...</p>}

            {!loading && <div>
                {rooms.map((room) => (
                    <div key={room._id} className='flex flex-col md:flex-row items-start py-10 gap-6 border-b border-gray-300'>
                        <Link to={detailsPath(room._id)} className='w-full md:w-1/2'>
                            <img src={room.image} alt={`${room.name} at ${room.hotelName}`} loading="lazy"
                                className='w-full max-h-64 rounded-xl shadow-lg object-cover' />
                        </Link>

                        <div className='md:w-1/2 flex flex-col gap-2'>
                            <p className='text-gray-500'>{room.city}</p>
                            <Link to={detailsPath(room._id)}
                                className='text-gray-800 text-3xl font-playfair hover:text-blue-600 transition'>
                                {room.name}
                            </Link>
                            <p className='text-gray-600 text-sm font-medium'>{room.hotelName} · Up to {room.capacity} guest{room.capacity === 1 ? '' : 's'}</p>

                            <div className='flex items-center gap-1 text-gray-500 text-sm'>
                                <img src={assets.locationIcon} alt="" className='w-4' />
                                <span>{room.address}</span>
                            </div>

                            <p className='text-sm text-gray-500 line-clamp-2'>{room.description}</p>

                            <div className='flex flex-wrap items-center mt-3 mb-6 gap-4'>
                                {room.amenities.map((item) => (
                                    <div key={item} className='flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F5F5FF]/70'>
                                        <img src={facilityIcons[item] || assets.starIconFilled} alt="" className='w-4 h-4' />
                                        <p className='text-xs'>{item}</p>
                                    </div>
                                ))}
                            </div>

                            <p className='text-xl font-medium text-gray-700'>₹{room.price.toLocaleString('en-IN')} /night</p>

                            <Link to={detailsPath(room._id)} className='bg-black text-white px-6 py-2 rounded-full mt-2 w-fit'>
                                View Details
                            </Link>
                        </div>
                    </div>
                ))}
            </div>}
        </div>
    )
}

export default AllRooms
