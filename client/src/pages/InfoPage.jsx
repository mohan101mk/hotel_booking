import React from 'react';
import { Link } from 'react-router-dom';
import Title from '../components/Title';
import usePageTitle from '../hooks/usePageTitle';
import NotFound from './NotFound';

const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL;

// Static pages linked from the footer. Policy text describes how the app actually works:
// pay at the hotel, cancellation until the check-in day, refunds recorded by the hotel.
const pages = {
    about: {
        title: 'About RoomIn',
        subTitle: 'Simple hotel booking across India.',
        sections: [
            ['What we do', 'RoomIn lists rooms from independent hotels and lets you book them in a few clicks. You see the full price for your dates before you book, and you pay the hotel directly when you arrive.'],
            ['For hotel owners', <>Owners can list rooms, update prices and photos, and manage bookings and payments from the owner dashboard. <Link to="/become-owner" className="text-blue-600 underline">List your rooms</Link> to get started.</>]
        ]
    },
    help: {
        title: 'Help Center',
        subTitle: 'Answers to common questions about booking with RoomIn.',
        sections: [
            ['How do I book a room?', <>Search for a destination, open a room, choose your dates and number of guests, and select Book Now. You need to be logged in to complete a booking. Your reservations appear under <Link to="/my-bookings" className="text-blue-600 underline">My Bookings</Link>.</>],
            ['How do I pay?', 'You pay the full amount at the hotel. RoomIn does not take card payments online. After you pay, the hotel marks your booking as paid.'],
            ['Cancellation policy', 'You can cancel a booking from My Bookings up to and including the check-in day (India time). If you already paid the hotel, the hotel arranges your refund and marks it as refunded.'],
            ['Is my room guaranteed?', 'Yes. Each room can only be booked once for overlapping dates, and your booking is confirmed as soon as you see it in My Bookings.'],
            ['Still need help?', <>Visit the <Link to="/contact" className="text-blue-600 underline">contact page</Link>.</>]
        ]
    },
    contact: {
        title: 'Contact Us',
        subTitle: 'We are happy to help.',
        sections: [
            ['Questions about a booking', 'For check-in times, directions or special requests, contact the hotel directly; its address is shown on your booking.'],
            ['Account and website help', supportEmail
                ? <>Email us at <a href={`mailto:${supportEmail}`} className="text-blue-600 underline">{supportEmail}</a> and we will reply as soon as we can.</>
                : <>See the <Link to="/help" className="text-blue-600 underline">Help Center</Link> for answers to common questions.</>]
        ]
    },
    privacy: {
        title: 'Privacy Policy',
        subTitle: 'What we collect and why.',
        sections: [
            ['Information we store', 'Your name, email address, a securely hashed version of your password, and your bookings (room, dates, guests, price and payment status). If you subscribe to the newsletter, we store your email address for that purpose.'],
            ['How we use it', 'To let you log in, manage your bookings, and share booking details with the hotel you booked. Hotel owners see the name on a booking and its details, not your password.'],
            ['Payments', 'RoomIn does not collect card or bank details. You pay the hotel directly.'],
            ['Your choices', 'You can cancel bookings yourself. To have your account removed, contact us through the contact page.']
        ]
    },
    terms: {
        title: 'Terms of Use',
        subTitle: 'The rules for using RoomIn.',
        sections: [
            ['Bookings', 'A booking is an agreement between you and the hotel. Prices are set by the hotel and shown in Indian rupees for the dates you choose.'],
            ['Payment and cancellation', 'Payment is made at the hotel. Cancellations are allowed up to and including the check-in day; refunds for amounts already paid are handled by the hotel.'],
            ['Listings', 'Hotel owners are responsible for the accuracy of their listings, photos and prices.'],
            ['Accounts', 'Keep your password private. We may suspend accounts that misuse the service.']
        ]
    }
};

export default function InfoPage({ page }) {
    const content = pages[page];
    usePageTitle(content?.title);
    if (!content) return <NotFound />;
    return <div className="pt-28 md:pt-32 pb-20 px-4 md:px-16 lg:px-24 xl:px-32">
        <Title title={content.title} subTitle={content.subTitle} align="left" />
        <div className="mt-10 max-w-3xl space-y-8">
            {content.sections.map(([heading, body]) => <section key={heading} id={heading.toLowerCase().replace(/[^a-z]+/g, '-')} className='scroll-mt-28'>
                <h2 className="text-xl text-gray-800">{heading}</h2>
                <p className="mt-2 text-gray-600 leading-relaxed">{body}</p>
            </section>)}
        </div>
    </div>;
}
