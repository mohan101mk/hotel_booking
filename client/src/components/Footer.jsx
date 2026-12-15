import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { assets } from '../assets/assets'

const linkGroups = [
  ['COMPANY', [['About', '/about'], ['Hotels', '/rooms'], ['List your rooms', '/become-owner'], ['Contact Us', '/contact']]],
  ['SUPPORT', [['Help Center', '/help'], ['Cancellation Policy', '/help#cancellation-policy'], ['My Bookings', '/my-bookings']]],
];

const Footer = () => {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState({ state: 'idle', message: '' });

  const subscribe = async (event) => {
    event.preventDefault();
    if (status.state === 'sending') return;
    setStatus({ state: 'sending', message: '' });
    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/newsletter/subscribe`, { email });
      if (!response.data.success) throw new Error(response.data.message);
      setStatus({ state: 'done', message: response.data.message || 'Thanks for subscribing!' });
      setEmail('');
    } catch (error) {
      setStatus({ state: 'error', message: error.response?.data?.message || 'Could not subscribe right now. Please try again.' });
    }
  };

  return (
    <footer className='bg-[#F6F9FC] text-gray-500/80 pt-8 px-6 md:px-16 lg:px-24 xl:px-32'>
      <div className='flex flex-wrap justify-between gap-12 md:gap-6'>
        <div className='max-w-80'>
          <Link to="/"><img src={assets.logo} alt="RoomIn home" className='mb-4 h-8 md:h-9 invert opacity-80' /></Link>
          <p className='text-sm'>
            Book rooms at independent hotels across India. See the full price up front and pay at the hotel.
          </p>
        </div>

        {linkGroups.map(([heading, links]) => (
          <div key={heading}>
            <p className='font-playfair text-lg text-gray-800'>{heading}</p>
            <ul className='mt-3 flex flex-col gap-2 text-sm'>
              {links.map(([label, to]) => <li key={label}><Link to={to} className='hover:text-gray-800'>{label}</Link></li>)}
            </ul>
          </div>
        ))}

        <div className='max-w-80'>
          <p className='font-playfair text-lg text-gray-800'>STAY UPDATED</p>
          <p className='mt-3 text-sm'>
            Subscribe to our newsletter for new hotels and travel ideas.
          </p>
          <form onSubmit={subscribe} className='flex items-center mt-4'>
            <label htmlFor="newsletter-email" className='sr-only'>Email address</label>
            <input id="newsletter-email" type="email" required maxLength={254} value={email}
              onChange={event => setEmail(event.target.value)}
              className='bg-white rounded-l border border-gray-300 h-9 px-3 outline-none' placeholder='Your email' />
            <button type="submit" disabled={status.state === 'sending'} aria-label="Subscribe"
              className='flex items-center justify-center bg-black h-9 w-9 aspect-square rounded-r disabled:opacity-50'>
              <img src={assets.arrowIcon} alt="" className="w-3.5 invert" />
            </button>
          </form>
          {status.message && <p role="status" className={`mt-2 text-sm ${status.state === 'error' ? 'text-red-600' : 'text-green-700'}`}>{status.message}</p>}
        </div>
      </div>
      <hr className='border-gray-300 mt-8' />
      <div className='flex flex-col md:flex-row gap-2 items-center justify-between py-5'>
        <p>© {new Date().getFullYear()} RoomIn. All rights reserved.</p>
        <ul className='flex items-center gap-4'>
          <li><Link to="/privacy" className='hover:text-gray-800'>Privacy</Link></li>
          <li><Link to="/terms" className='hover:text-gray-800'>Terms</Link></li>
        </ul>
      </div>
    </footer>
  )
}

export default Footer
