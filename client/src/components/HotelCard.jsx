import React from 'react'
import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'

const HotelCard = ({ room }) => {
    if (!room) return null;

    return (
        <Link to={'/rooms/' + room._id} className='group relative max-w-70 w-full rounded-xl overflow-hidden bg-white text-gray-500/90 shadow-[0px_4px_4px_rgba(0,0,0,0.05)]'>
            <img
                src={room.image || assets.homeIcon}
                alt={room.name || 'Hotel room'}
                loading="lazy"
                className='w-full h-48 object-cover'
            />
            <p className='px-3 py-1 absolute top-3 left-3 text-xs bg-white text-gray-800 font-medium rounded-full'>{room.city}</p>

            <div className='p-4 pt-5'>
                <p className='font-playfair text-xl font-medium text-gray-800'>{room.hotelName}</p>
                <p className='text-sm text-gray-600'>{room.name}</p>
                <div className='flex items-center gap-1 text-sm mt-1'>
                    <img src={assets.locationIcon} alt="" />
                    <span className='truncate'>{room.address}</span>
                </div>
                <div className='flex items-center justify-between mt-4'>
                    <p><span className='text-xl text-gray-800'>₹{room.price.toLocaleString('en-IN')}</span>/night</p>
                    <span className='px-4 py-2 text-sm font-medium border border-gray-300 rounded group-hover:bg-gray-50 transition-all'>View room</span>
                </div>
            </div>
        </Link>
    )
}

export default HotelCard
