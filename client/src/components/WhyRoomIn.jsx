import React from 'react'
import Title from './Title'
import { roomCommonData } from '../assets/assets'

// Why book with RoomIn: the booking rules the app actually enforces.
const WhyRoomIn = () => (
    <section className='flex flex-col items-center px-6 md:px-16 lg:px-24 xl:px-32 py-20 bg-slate-50'>
        <Title title="Why book with RoomIn" subTitle="Straightforward booking: the price you see is the price you pay, at the hotel." />
        <div className="grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-14">
            {roomCommonData.map(item => (
                <div key={item.title} className="bg-white p-6 rounded-xl shadow-sm">
                    <img src={item.icon} alt="" className="w-7 h-7" />
                    <p className="mt-4 font-playfair text-xl text-gray-800">{item.title}</p>
                    <p className="mt-2 text-gray-500">{item.description}</p>
                </div>
            ))}
        </div>
    </section>
)

export default WhyRoomIn
