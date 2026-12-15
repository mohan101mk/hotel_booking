import React from 'react';
import heroImage from '../assets/heroImage.jpg';
import SearchForm from './SearchForm';

const Hero = ({ cities = [] }) => {
    return (
        <div className='flex flex-col items-center justify-center
         px-6 md:px-16 lg:px-24 xl:px-32 text-white
         bg-no-repeat bg-cover bg-center h-screen text-center'
         style={{ backgroundImage: `linear-gradient(rgba(0,0,0,0.25), rgba(0,0,0,0.25)), url(${heroImage})` }}>

            <p className='bg-[#49B9FF]/50 px-3.5 py-1 rounded-full mt-20'>
                Hotels across India</p>

            <h1 className='font-playfair text-3xl md:text-5xl md:text-[56px] md:leading-[60px] font-bold md:font-extrabold max-w-3xl mt-4 drop-shadow-lg' style={{ textShadow: '0 3px 5px rgba(0,0,0,0.4)' }}>
                Discover Your Perfect Getaway</h1>

            <p className='max-w-130 mt-2 text-sm md:text-base text-gray-100'>
                From beach villas to mountain retreats. See the full price up front and pay at the hotel.</p>

            <SearchForm cities={cities} requireDestination className='mt-8 max-md:mx-auto text-left' />
        </div>
    )
}

export default Hero
