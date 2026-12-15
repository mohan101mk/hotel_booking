// Adds sample hotel rooms with Unsplash photos (free license) to the database in MONGODB_URI.
// Photos are fetched by Cloudinary directly from Unsplash and stored like owner uploads.
// Safe to re-run: rooms that already exist (same hotel and room name) are skipped.
//
// Usage (from server/):  npm run seed:sample
// The rooms are owned by the account that owns the existing "Roomin Properties" rooms,
// or by SEED_OWNER_ID if set.
import 'dotenv/config';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import Room from '../models/Room.js';
import User from '../models/User.js';
import { roomImageFields } from '../utils/roomGallery.js';
import { preserveLegacyBookings } from '../utils/bookingHistory.js';

const photo = id => `https://images.unsplash.com/photo-${id}?w=1600&q=80&fm=jpg`;

const sampleRooms = [
    {
        hotelName: 'Baga Bay Beach Resort', name: 'Sea View Villa', city: 'Goa', address: 'Baga Beach Road, Calangute',
        price: 8500, capacity: 3, amenities: ['Free WiFi', 'Pool Access', 'Free Breakfast', 'AC'],
        description: 'A private villa a short walk from Baga Beach, with a shared pool, garden seating and a king bed. Breakfast is served on the terrace each morning.',
        photos: ['1596178067639-5c6e68aea6dc', '1759372945658-1e9f56e751bd', '1611892440504-42a792e24d32']
    },
    {
        hotelName: 'Candolim Palm Cottages', name: 'Beach Cottage', city: 'Goa', address: 'Candolim Beach, Bardez',
        price: 4200, capacity: 2, amenities: ['Free WiFi', 'Pool Access', 'AC'],
        description: 'A simple, airy cottage among the palms, steps from the sand. Ideal for couples looking for a quiet beach stay.',
        photos: ['1499793983690-e29da59ef1c2', '1584132967334-10e028bd69f7', '1667125095636-dce94dcbdd96']
    },
    {
        hotelName: 'Pink City Haveli', name: 'Heritage Room', city: 'Jaipur', address: 'Near Johari Bazaar, Old City',
        price: 6200, capacity: 2, amenities: ['Free WiFi', 'Free Breakfast', 'Room Service', 'AC'],
        description: 'A restored haveli room with hand-painted walls, a rooftop terrace overlooking the old city, and easy walks to the bazaars.',
        photos: ['1632641252948-ccbc2fb7d6e9', '1682414181819-7e02418135a4', '1790774885419-20dfe3a7a01c']
    },
    {
        hotelName: 'Lakeside Courtyard Hotel', name: 'Lake View Suite', city: 'Udaipur', address: 'Lal Ghat, near Lake Pichola',
        price: 9800, capacity: 2, amenities: ['Free WiFi', 'Pool Access', 'Room Service', 'Free Breakfast', 'AC'],
        description: 'A spacious, wood-panelled suite in a quiet courtyard hotel near the lake, with a garden patio and dinner on the terrace at sunset.',
        photos: ['1707691888016-85d630302247', '1590381105924-c72589b9ef3f']
    },
    {
        hotelName: 'Pine Ridge Cottages', name: 'Mountain Cottage', city: 'Manali', address: 'Old Manali Road, Manali',
        price: 5500, capacity: 4, amenities: ['Free WiFi', 'Mountain View', 'Free Breakfast'],
        description: 'A wooden cottage among the pines with a living room, mountain views and space for a family of four.',
        photos: ['1782226829785-0a7f9568c5ac', '1647452375084-3ad0db6c9331', '1785235193338-7efa7816c33f']
    },
    {
        hotelName: 'Ridge View Lodge', name: 'Deluxe Double', city: 'Shimla', address: 'Near The Ridge, Mall Road',
        price: 4600, capacity: 2, amenities: ['Free WiFi', 'Mountain View', 'Room Service'],
        description: 'A warm double room with large windows onto the pine-covered hills, a few minutes from Mall Road and The Ridge.',
        photos: ['1788877561828-db33077e0da6', '1776763018821-8feeaeeee0a5', '1631049552057-403cdb8f0658']
    },
    {
        hotelName: 'Backwater Bay Retreat', name: 'Waterfront Room', city: 'Kochi', address: 'Vypin Island, Kochi',
        price: 5200, capacity: 2, amenities: ['Free WiFi', 'Free Breakfast', 'AC'],
        description: 'A calm waterfront room among coconut palms, with backwater views and Kerala breakfast included.',
        photos: ['1766483683187-28ccf8662268', '1678780910715-9592ca6d2098', '1618773928121-c32242e63f39']
    },
    {
        hotelName: 'Marine Drive Suites', name: 'City View Suite', city: 'Mumbai', address: 'Netaji Subhash Chandra Bose Road, Marine Drive',
        price: 11000, capacity: 3, amenities: ['Free WiFi', 'Room Service', 'Gym', 'AC'],
        description: 'A modern suite high above the city with a lounge area, floor-to-ceiling windows and a bathtub with a view.',
        photos: ['1777169794972-12095816073b', '1775866914767-7e4646f2481a', '1777180249046-abf7d640e0d9']
    },
    {
        hotelName: 'Indiranagar Business Hotel', name: 'Executive Room', city: 'Bengaluru', address: '100 Feet Road, Indiranagar',
        price: 4800, capacity: 2, amenities: ['Free WiFi', 'Free Breakfast', 'Gym', 'AC'],
        description: 'A quiet executive room with a work desk and fast Wi-Fi, close to the metro and Indiranagar restaurants.',
        photos: ['1776763255122-3d35e32aee64', '1762255128166-22aa9b5a7084', '1584622650111-993a426fbf0a']
    },
    {
        hotelName: 'Lodhi Garden Boutique Hotel', name: 'Premium King', city: 'Delhi', address: 'Lodhi Road, New Delhi',
        price: 6900, capacity: 2, amenities: ['Free WiFi', 'Room Service', 'Free Breakfast', 'AC'],
        description: 'A bright boutique room with a king bed and a marble bathroom, a short walk from Lodhi Garden.',
        photos: ['1781572725438-ac8c41476752', '1765745518673-b562b7304a53', '1569803856743-4c36a6281f87']
    }
];

const resolveOwnerId = async () => {
    if (process.env.SEED_OWNER_ID) return process.env.SEED_OWNER_ID;
    const owners = await Room.distinct('ownerId', { hotelName: 'Roomin Properties' });
    if (owners.length !== 1) throw new Error('Set SEED_OWNER_ID: could not pick a single owner account.');
    return owners[0];
};

const run = async () => {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set.');
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET
    });
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });

    const ownerId = await resolveOwnerId();
    const owner = await User.findById(ownerId).select('role');
    if (owner?.role !== 'hotelOwner') throw new Error('The seed owner account must be a hotel owner.');

    for (const sample of sampleRooms) {
        const { photos, ...fields } = sample;
        if (await Room.exists({ hotelName: fields.hotelName, name: fields.name, ownerId, isDeleted: { $ne: true } })) {
            console.log(`skip  ${fields.hotelName} – ${fields.name} (already listed)`);
            continue;
        }
        const uploads = [];
        try {
            for (const id of photos) {
                const result = await cloudinary.uploader.upload(photo(id), { folder: 'roomin/sample', resource_type: 'image' });
                uploads.push({ url: result.secure_url, publicId: result.public_id });
            }
            await Room.create({ ...fields, ...roomImageFields(uploads), ownerId });
            console.log(`added ${fields.hotelName} – ${fields.name} (${fields.city}, ₹${fields.price}, ${uploads.length} photos)`);
        } catch (error) {
            for (const upload of uploads) await cloudinary.uploader.destroy(upload.publicId).catch(() => {});
            console.error(`FAILED ${fields.hotelName} – ${fields.name}: ${error.message}`);
            process.exitCode = 1;
        }
    }

    // One-off correction: the Ocean View Penthouse was listed at ₹10,00,000 a night.
    await mongoose.connection.transaction(async session => {
        const room = await Room.findOneAndUpdate(
            { name: 'Ocean View Penthouse', price: 1000000, isDeleted: { $ne: true } },
            { $set: { price: 25000 } }, { new: false, session }
        );
        if (room) {
            await preserveLegacyBookings(room, session);
            console.log('fixed Ocean View Penthouse price: ₹10,00,000 → ₹25,000');
        }
    });

    await mongoose.disconnect();
};

run().catch(async error => {
    console.error('Seeding failed:', error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
});
