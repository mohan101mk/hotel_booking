import logo from './logo.svg'
import searchIcon from './searchIcon.svg'
import userIcon from './userIcon.svg'
import calenderIcon from './calenderIcon.svg'
import locationIcon from './locationIcon.svg'
import starIconFilled from './starIconFilled.svg'
import arrowIcon from './arrowIcon.svg'
import starIconOutlined from './starIconOutlined.svg'
import instagramIcon from './instagramIcon.svg'
import facebookIcon from './facebookIcon.svg'
import twitterIcon from './twitterIcon.svg'
import linkendinIcon from './linkendinIcon.svg'
import freeWifiIcon from './freeWifiIcon.svg'
import freeBreakfastIcon from './freeBreakfastIcon.svg'
import roomServiceIcon from './roomServiceIcon.svg'
import mountainIcon from './mountainIcon.svg'
import poolIcon from './poolIcon.svg'
import homeIcon from './homeIcon.svg'
import closeIcon from './closeIcon.svg'
import locationFilledIcon from './locationFilledIcon.svg'
import heartIcon from './heartIcon.svg'
import badgeIcon from './badgeIcon.svg'
import menuIcon from './menuIcon.svg'
import closeMenu from './closeMenu.svg'
import guestsIcon from './guestsIcon.svg'
import regImage from './regImage.png'
import exclusiveOfferCardImg1 from "./exclusiveOfferCardImg1.png";
import exclusiveOfferCardImg2 from "./exclusiveOfferCardImg2.png";
import exclusiveOfferCardImg3 from "./exclusiveOfferCardImg3.png";
import addIcon from "./addIcon.svg";
import dashboardIcon from "./dashboardIcon.svg";
import listIcon from "./listIcon.svg";
import uploadArea from "./uploadArea.svg";
import totalBookingIcon from "./totalBookingIcon.svg";
import totalRevenueIcon from "./totalRevenueIcon.svg";


export const assets = {
    logo,
    searchIcon,
    userIcon,
    calenderIcon,
    locationIcon,
    starIconFilled,
    arrowIcon,
    starIconOutlined,
    instagramIcon,
    facebookIcon,
    twitterIcon,
    linkendinIcon,
    freeWifiIcon,
    freeBreakfastIcon,
    roomServiceIcon,
    mountainIcon,
    poolIcon,
    closeIcon,
    homeIcon,
    locationFilledIcon,
    heartIcon,
    badgeIcon,
    menuIcon,
    closeMenu,
    guestsIcon,
    regImage,
    addIcon,
    dashboardIcon,
    listIcon,
    uploadArea,
    totalBookingIcon,
    totalRevenueIcon,
}

// Coastal destination cards on the home page; each opens the hotel search for its city.
export const coastalCollections = [
    { city: "Goa", title: "Beach Escapes", description: "Sun, sand and sea-facing rooms on India's favourite coast.", image: exclusiveOfferCardImg1 },
    { city: "Mumbai", title: "Seaside City Stays", description: "Stay close to the Arabian Sea in the heart of the city.", image: exclusiveOfferCardImg2 },
    { city: "Kochi", title: "Kerala Coast", description: "Backwaters, beaches and calm stays on the Malabar coast.", image: exclusiveOfferCardImg3 },
]

// Facility Icon
export const facilityIcons = {
    "Free WiFi": assets.freeWifiIcon,
    "Free Breakfast": assets.freeBreakfastIcon,
    "Room Service": assets.roomServiceIcon,
    "Mountain View": assets.mountainIcon,
    "Pool Access": assets.poolIcon,
};

// For Room Details Page: how booking with RoomIn works (matches the actual booking rules).
export const roomCommonData = [
    { icon: assets.badgeIcon, title: "Pay at the hotel", description: "No online payment needed. You pay the full amount when you arrive." },
    { icon: assets.heartIcon, title: "Free cancellation", description: "Cancel from My Bookings up to and including your check-in day." },
    { icon: assets.homeIcon, title: "Instant confirmation", description: "Your room is reserved as soon as you book; nobody else can book the same dates." },
    { icon: assets.locationFilledIcon, title: "Full address up front", description: "The hotel's address is on your booking so you know exactly where to go." },
];

// User Dummy Data
// export const userDummyData = {
//     "_id": "user_2unqyL4diJFP1E3pIBnasc7w8hP",
//     "username": "Great Stack",
//     "email": "user.greatstack@gmail.com",
//     "image": "https://img.clerk.com/eyJ0eXBlIjoicHJveHkiLCJzcmMiOiJodHRwczovL2ltYWdlcy5jbGVyay5kZXYvdXBsb2FkZWQvaW1nXzJ2N2c5YVpSSEFVYVUxbmVYZ2JkSVVuWnFzWSJ9",
//     "role": "hotelOwner",
//     "createdAt": "2025-03-25T09:29:16.367Z",
//     "updatedAt": "2025-04-10T06:34:48.719Z",
//     "__v": 1,
//     "recentSearchedCities": [
//         "New York"
//     ]
// }

// // Hotel Dummy Data
// export const hotelDummyData = {
//     "_id": "67f76393197ac559e4089b72",
//     "name": "Urbanza Suites",
//     "address": "Main Road  123 Street , 23 Colony",
//     "contact": "+0123456789",
//     "owner": userDummyData,
//     "city": "New York",
//     "createdAt": "2025-04-10T06:22:11.663Z",
//     "updatedAt": "2025-04-10T06:22:11.663Z",
//     "__v": 0
// }

// Rooms Dummy Data
// export const roomsDummyData = [
//     {
//         "_id": "67f7647c197ac559e4089b96",
//         "hotel": hotelDummyData,
//         "roomType": "Double Bed",
//         "pricePerNight": 399,
//         "amenities": ["Room Service", "Mountain View", "Pool Access"],
//         "images": [roomImg1, roomImg2, roomImg3, roomImg4],
//         "isAvailable": true,
//         "createdAt": "2025-04-10T06:26:04.013Z",
//         "updatedAt": "2025-04-10T06:26:04.013Z",
//         "__v": 0
//     },
//     {
//         "_id": "67f76452197ac559e4089b8e",
//         "hotel": hotelDummyData,
//         "roomType": "Double Bed",
//         "pricePerNight": 299,
//         "amenities": ["Room Service", "Mountain View", "Pool Access"],
//         "images": [roomImg2, roomImg3, roomImg4, roomImg1],
//         "isAvailable": true,
//         "createdAt": "2025-04-10T06:25:22.593Z",
//         "updatedAt": "2025-04-10T06:25:22.593Z",
//         "__v": 0
//     },
//     {
//         "_id": "67f76406197ac559e4089b82",
//         "hotel": hotelDummyData,
//         "roomType": "Double Bed",
//         "pricePerNight": 249,
//         "amenities": ["Free WiFi", "Free Breakfast", "Room Service"],
//         "images": [roomImg3, roomImg4, roomImg1, roomImg2],
//         "isAvailable": true,
//         "createdAt": "2025-04-10T06:24:06.285Z",
//         "updatedAt": "2025-04-10T06:24:06.285Z",
//         "__v": 0
//     },
//     {
//         "_id": "67f763d8197ac559e4089b7a",
//         "hotel": hotelDummyData,
//         "roomType": "Single Bed",
//         "pricePerNight": 199,
//         "amenities": ["Free WiFi", "Room Service", "Pool Access"],
//         "images": [roomImg4, roomImg1, roomImg2, roomImg3],
//         "isAvailable": true,
//         "createdAt": "2025-04-10T06:23:20.252Z",
//         "updatedAt": "2025-04-10T06:23:20.252Z",
//         "__v": 0
//     }
// ]



// User Bookings Dummy Data
// export const userBookingsDummyData = [
//     {
//         "_id": "67f76839994a731e97d3b8ce",
//         "user": userDummyData,
//         "room": roomsDummyData[1],
//         "hotel": hotelDummyData,
//         "checkInDate": "2025-04-30T00:00:00.000Z",
//         "checkOutDate": "2025-05-01T00:00:00.000Z",
//         "totalPrice": 299,
//         "guests": 1,
//         "status": "pending",
//         "paymentMethod": "Stripe",
//         "isPaid": true,
//         "createdAt": "2025-04-10T06:42:01.529Z",
//         "updatedAt": "2025-04-10T06:43:54.520Z",
//         "__v": 0
//     },
//     {
//         "_id": "67f76829994a731e97d3b8c3",
//         "user": userDummyData,
//         "room": roomsDummyData[0],
//         "hotel": hotelDummyData,
//         "checkInDate": "2025-04-27T00:00:00.000Z",
//         "checkOutDate": "2025-04-28T00:00:00.000Z",
//         "totalPrice": 399,
//         "guests": 1,
//         "status": "pending",
//         "paymentMethod": "Pay At Hotel",
//         "isPaid": false,
//         "createdAt": "2025-04-10T06:41:45.873Z",
//         "updatedAt": "2025-04-10T06:41:45.873Z",
//         "__v": 0
//     },
//     {
//         "_id": "67f76810994a731e97d3b8b4",
//         "user": userDummyData,
//         "room": roomsDummyData[3],
//         "hotel": hotelDummyData,
//         "checkInDate": "2025-04-11T00:00:00.000Z",
//         "checkOutDate": "2025-04-12T00:00:00.000Z",
//         "totalPrice": 199,
//         "guests": 1,
//         "status": "pending",
//         "paymentMethod": "Pay At Hotel",
//         "isPaid": false,
//         "createdAt": "2025-04-10T06:41:20.501Z",
//         "updatedAt": "2025-04-10T06:41:20.501Z",
//         "__v": 0
//     }
// ]

// Dashboard Dummy Data
// export const dashboardDummyData = {
//     "totalBookings": 3,
//     "totalRevenue": 897,
//     "bookings": userBookingsDummyData
// }

// --------- SVG code for Book Icon------
/* 
const BookIcon = ()=>(
    <svg className="w-4 h-4 text-gray-700" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24" >
    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 19V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v13H7a2 2 0 0 0-2 2Zm0 0a2 2 0 0 0 2 2h12M9 3v14m7 0v4" />
</svg>
)

*/