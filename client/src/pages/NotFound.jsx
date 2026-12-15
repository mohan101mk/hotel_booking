import React from 'react';
import { Link } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle';

export default function NotFound() {
    usePageTitle('Page not found');
    return <div className="pt-32 pb-20 px-4 text-center">
        <h1 className="font-playfair text-4xl">Page not found</h1>
        <p className="mt-3 text-gray-500">The page you are looking for does not exist or has moved.</p>
        <div className="mt-8 flex justify-center gap-4">
            <Link to="/" className="rounded-full bg-black px-6 py-2 text-white">Go home</Link>
            <Link to="/rooms" className="rounded-full border border-gray-300 px-6 py-2">Browse hotels</Link>
        </div>
    </div>;
}
