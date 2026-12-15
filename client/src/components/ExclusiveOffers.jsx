import React from 'react'
import { Link } from 'react-router-dom'
import Title from './Title'
import { assets, coastalCollections } from '../assets/assets'

// Coastal destination collections. Each card opens the hotel search for that city.
const ExclusiveOffers = () => {
    return (
        <section className='flex flex-col items-center px-6 md:px-16 lg:px-24 xl:px-32 pt-20 pb-30'>
            <div className='flex flex-col md:flex-row items-center justify-between w-full'>
                <Title align='left' title='Coastal Escapes' subTitle='Beaches, backwaters and sea views. Browse rooms in our favourite coastal destinations.' />
                <Link to="/rooms" className='group flex items-center gap-2 font-medium max-md:mt-12'>
                    View all hotels
                    <img src={assets.arrowIcon} alt="" className='group-hover:translate-x-1 transition-all' />
                </Link>
            </div>

            <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-12 w-full'>
                {coastalCollections.map(item => (
                    <Link key={item.city} to={`/rooms?city=${encodeURIComponent(item.city)}`}
                        className='group relative flex flex-col items-start justify-between gap-1 pt-12 md:pt-18 px-4 rounded-xl text-white bg-no-repeat bg-cover bg-center min-h-56'
                        style={{ backgroundImage: `url(${item.image})` }}>
                        <p className='px-3 py-1 absolute top-4 left-4 text-xs bg-white text-gray-800 font-medium rounded-full'>{item.city}</p>
                        <div>
                            <p className='text-2xl font-medium font-playfair'>{item.title}</p>
                            <p>{item.description}</p>
                        </div>
                        <span className='flex items-center gap-2 font-medium mt-4 mb-5'>
                            Explore {item.city}
                            <img className='invert group-hover:translate-x-1 transition-all' src={assets.arrowIcon} alt="" />
                        </span>
                    </Link>
                ))}
            </div>
        </section>
    )
}
export default ExclusiveOffers
