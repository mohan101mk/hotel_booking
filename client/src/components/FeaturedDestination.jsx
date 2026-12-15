import React from 'react'
import { useNavigate } from 'react-router-dom'
import HotelCard from './HotelCard'
import Title from './Title'

// Shows up to eight rooms passed from Home.jsx, with loading and error states.
const FeaturedDestination = ({ rooms, loading = false, error = '', onRetry }) => {
  const navigate = useNavigate();

  const roomsToDisplay = Array.isArray(rooms) ? rooms.slice(0, 8) : [];

  return (
    <div className='flex flex-col items-center px-6 md:px-16 lg:px-24 bg-slate-50 py-20'>
      <Title title='Featured Destinations' subTitle='Explore our handpicked selection of top destinations for your next getaway.' />

      {loading && <p role="status" className='mt-20 text-gray-500'>Loading featured rooms...</p>}
      {!loading && error && <div role="alert" className='mt-20 text-center text-red-600'>
        <p>{error}</p>
        {onRetry && <button onClick={onRetry} className='mt-3 underline'>Try again</button>}
      </div>}
      {!loading && !error && roomsToDisplay.length === 0 && <p className='mt-20 text-gray-500'>No rooms are listed yet.</p>}

      {!loading && !error && roomsToDisplay.length > 0 && <div className='flex flex-wrap items-center justify-center gap-6 mt-20'>
        {roomsToDisplay.map((room, index) => (
          <HotelCard key={room._id} room={room} index={index} />
        ))}
      </div>}

      <button onClick={() => { navigate('/rooms'); window.scrollTo(0, 0); }}
        className='my-16 px-4 py-2 text-sm font-medium border border-gray-300 rounded bg-white hover:bg-gray-50 transition-all cursor-pointer'>
        View all Destinations
      </button>
    </div>
  )
}

export default FeaturedDestination
