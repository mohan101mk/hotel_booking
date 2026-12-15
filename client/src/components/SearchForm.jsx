import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { assets } from '../assets/assets';
import { getBookingToday, nextBookingDate } from '../utils/bookingDates';

// Hotel search used on the home page and the hotels page. Submitting opens /rooms with
// the filters in the URL; an empty destination searches every city.
export default function SearchForm({ cities = [], initial = {}, requireDestination = false, className = '' }) {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        destination: initial.city || '',
        checkIn: initial.checkIn || '',
        checkOut: initial.checkOut || '',
        guests: initial.capacity || 1
    });
    const [searchError, setSearchError] = useState('');
    const today = getBookingToday();

    const onChangeHandler = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        const destination = formData.destination.trim();
        if (requireDestination && !destination) return setSearchError('Enter a destination.');
        if (formData.checkIn && formData.checkOut && formData.checkOut <= formData.checkIn) {
            return setSearchError('Check-out must be after check-in.');
        }
        setSearchError('');

        const params = new URLSearchParams();
        if (destination) params.append('city', destination);
        if (formData.checkIn && formData.checkOut) {
            params.append('checkIn', formData.checkIn);
            params.append('checkOut', formData.checkOut);
        }
        const guests = Number(formData.guests);
        if (Number.isSafeInteger(guests) && guests > 0) params.append('capacity', guests);
        navigate(`/rooms${params.toString() ? `?${params}` : ''}`);
    };

    const listId = 'destinations-list';
    return <div className={className}>
        <form onSubmit={handleSearchSubmit} className='bg-white text-gray-500 rounded-lg px-6 py-4 flex flex-col md:flex-row max-md:items-start gap-4 shadow-sm'>
            <div>
                <div className='flex items-center gap-2'>
                    <img src={assets.locationIcon} alt="" className='h-4' />
                    <label htmlFor="destination">Destination</label>
                </div>
                <input list={listId} id="destination" name="destination" type="text"
                    onChange={onChangeHandler} value={formData.destination}
                    className="rounded border border-gray-200 px-3 py-1.5 mt-1.5 text-sm outline-none"
                    placeholder={requireDestination ? 'Type a city' : 'Any city'} required={requireDestination} />
                <datalist id={listId}>
                    {cities.map(city => <option value={city} key={city} />)}
                </datalist>
            </div>

            <div>
                <div className='flex items-center gap-2'>
                    <img src={assets.calenderIcon} alt="" className='h-4' />
                    <label htmlFor="checkIn">Check in</label>
                </div>
                <input id="checkIn" name="checkIn" type="date" min={today} required={Boolean(formData.checkOut)}
                    onChange={onChangeHandler} value={formData.checkIn}
                    className="rounded border border-gray-200 px-3 py-1.5 mt-1.5 text-sm outline-none" />
            </div>

            <div>
                <div className='flex items-center gap-2'>
                    <img src={assets.calenderIcon} alt="" className='h-4' />
                    <label htmlFor="checkOut">Check out</label>
                </div>
                <input id="checkOut" name="checkOut" type="date" min={nextBookingDate(formData.checkIn || today)}
                    required={Boolean(formData.checkIn)} onChange={onChangeHandler} value={formData.checkOut}
                    className="rounded border border-gray-200 px-3 py-1.5 mt-1.5 text-sm outline-none" />
            </div>

            <div className='flex md:flex-col max-md:gap-2 max-md:items-center'>
                <label htmlFor="guests">Guests</label>
                <input min={1} step={1} id="guests" name="guests" type="number" onChange={onChangeHandler} value={formData.guests}
                    className="rounded border border-gray-200 px-3 py-1.5 mt-1.5 text-sm outline-none max-w-16" />
            </div>

            <button type="submit" className="bg-indigo-700 text-white px-6 py-2 rounded-md transition-all hover:bg-indigo-800 max-md:w-full md:self-end">
                Search
            </button>
        </form>
        {searchError && <p role="alert" className="mt-3 text-red-600 bg-white/90 rounded px-3 py-1 w-fit">{searchError}</p>}
    </div>;
}
