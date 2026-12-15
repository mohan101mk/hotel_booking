 > RoomIn – Online Hotel Booking System


> Project Overview
RoomIn is an efficient, secure, and fully functional online hotel booking system designed to streamline the booking process for users and hotel owners alike.
The system prioritizes transparency, speed, and secure management of listings and bookings.

---

> Problem Statement
RoomIn solves the complexity and lack of transparency found in traditional systems by providing:
* A clean, intuitive interface for booking rooms.
* Role-Based Access Control (RBAC):** Separate experiences for Customers (`user`) and Hotel Owners (`hotelOwner`).
* Secure authentication and efficient management of listings and bookings.

---

> System Architecture
The final system utilizes a modern **Monorepo** structure, ensuring fast development and deployment.

 Layer        |       Technology          |           Notes 

*Frontend           React.js / Vite               Optimized for speed and responsiveness. 
*Backend            Node.js / Express.js          Consolidated controller logic for CRUD and Booking. 
*Database**         MongoDB Atlas                 Non-relational storage for flexibility.
*Authenticatio     JWT + bcrypt                  Secure Email/Password login. 
*Image Hosting     Cloudinary                    Handles all room image uploads and storage. 
---

> Final Key Features

 Category                              |                        Features Implemented 

*Authentication & Authorization                   Secure JWT sessions; Role-based access (User / Hotel Owner); Owner Dashboard protection. 
*Room CRUD Operations                             Hotel owners can **Create, Read, Update, and Delete** room listings via a protected dashboard. 
*Booking Logic                                    Functional **Availability Check(date overlap query) and Booking Record Creation** (Payment Pending status).
*User Management                                  Authenticated users can view their full booking history on `/my-bookings`. 
*UI Polish                                        Responsive Navbar with contextual styling (scroll/path), functional search bar, and clean Admin Panel UX. 

---

Final API Overview (Working Endpoints)
 
| Endpoint                        |       Method      |        Description                                              |           Access 

| `/api/login`                    |       POST        | Authenticate user/owner and issue JWT.                          |           Public 
| `/api/signup`                   |       POST        | Register a new user.                                            |           Public 
| `/api/rooms/all-rooms`          |       GET         | Fetch all available room listings for the public view.          |           Public 
| `/api/rooms/:id`                |       GET         | Fetch single room details.                                      |           Public 
| `/api/rooms/add-room`           |       POST        | Create** a new room listing (with Multer/Cloudinary upload).    |           Owner Only 
| `/api/rooms/update/:id`         |       PUT         | Update an existing room listing.                                |           Owner Only 
| `/api/rooms/delete/:id`         |       DELETE      | Delete a specific room listing.                                 |           Owner Only 
| `/api/bookings/check`           |       POST        | Check room availability for given dates (no token needed).      |           Public 
| `/api/bookings/create`          |       POST        | Create a new booking record.                                    |           Authenticated 
| `/api/bookings/my-bookings`     |       GET         | Get all bookings for the logged-in user.                        |           Authenticated 
| `/api/bookings/dashboard-stats` |       GET         | Aggregate total bookings and revenue for the owner's dashboard. |           Owner Only 

---


## Environment variables

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`.
On Render, set `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS` and the three `CLOUDINARY_*` values.
On Vercel, set `VITE_API_URL` to the Render backend URL. In MongoDB Atlas, Network Access must
allow `0.0.0.0/0`, because Render's outgoing IP addresses change. Open `/health` on the backend
to confirm it can reach the database.

## 🔗 Deployment Links

 Service                    | Hosting Platform                  |    Live URL 

|Frontend                  | Vercel                             | https://hotel-booking-teal-phi.vercel.app
|   Backend**              | Render                             | https://hotel-booking-6r6b.onrender.com (health check: `/health`)
|   Database**             | MongoDB Atlas                      | (Not publicly accessible) 
|   GitHub Repository**    | Github                             | https://github.com/mohan101mk/hotel_booking.git 

## Booking consistency and regression tests

Booking creation uses a MongoDB transaction to serialize reservations for each room,
recheck confirmed date overlaps, and calculate the total from the current stored room
price. MongoDB must support transactions (a replica set or sharded cluster, including
MongoDB Atlas). Existing rooms need no migration: the internal booking counter is
initialized when their first booking transaction runs. The customer and owner roles,
room/booking references, and payment-pending workflow remain the same.

Stay dates use strict `YYYY-MM-DD` calendar dates, with check-out after check-in.
Past check-ins are rejected using the India calendar day (`Asia/Kolkata`), matching
the current listed cities. Guest counts must be positive whole numbers and cannot
exceed the room's current capacity; creation rechecks capacity inside its transaction.

Room image uploads require an authenticated hotel owner and accept one JPEG, PNG,
or WebP cover image up to 5 MB. Uploads are bounded in memory and checked against
their declared image type before streaming to Cloudinary. Replacement images use
the returned secure URL; editing without a file keeps the existing stored image.
New assets are removed if saving fails, and tracked previous assets are removed
after a successful replacement unless booking history references them. Older image
URLs continue to work without migration.

Removing a room retires its listing and prevents new bookings while retaining its
MongoDB record and existing reservations. New bookings capture the original room
details and owner. Existing linked bookings receive their best available snapshots
inside the transaction before a room is edited or removed. Customer history and owner
totals use these records; already orphaned legacy bookings display a fallback for
room details that are no longer recoverable.

Signup supports the existing customer (`user`) and hotel-owner (`hotelOwner`) roles.
Owner onboarding is self-service: select hotel owner during signup, or use the
"List your rooms" page as an existing customer. Its authenticated
`POST /api/become-owner` endpoint promotes only the current account and retains its
reservations. There is no separate administrator role or approval workflow.

Every protected API request verifies the JWT and loads the current account from
MongoDB; deleted accounts return 401 and owner-only endpoints enforce the current
stored role. `GET /api/get-user` returns the current public profile. The frontend
verifies stored sessions before using them, rechecks on navigation, focus and storage
changes, clears expired/unauthorized sessions, and treats cached profiles as display
data. Temporary verification failures provide a retry without discarding the token.

The `/login` page returns users to supported local pages after authentication. Room
dates and guest selections survive the login round trip; owner edit links return to
their protected edit form. Customer booking history reloads for the signed-in account
and provides a refresh control for payment status changes.

Payments remain pay-at-hotel. The listing owner records receipt of the full stored
booking amount with `POST /api/bookings/:id/mark-paid` only after receiving payment.
The customer or listing owner can use `POST /api/bookings/:id/cancel` before or on
the check-in date, using the India calendar day. Cancellation retains the record and
releases its dates. Cancelling an unpaid booking makes payment not due; cancelling a
paid booking records `RefundPending`. The listing owner uses
`POST /api/bookings/:id/refund` only after returning the payment, marking it `Refunded`.
These endpoints record offline confirmations, with actor IDs and timestamps. Repeated
requests are idempotent, and competing state changes are serialized in transactions.

The owner dashboard counts revenue only for received payments on confirmed bookings.
Pending payments and refunds due are shown separately. Historical booking value is
retained separately from revenue. Owners can manage older reservations through
`/owner/bookings` and its protected `GET /api/bookings/owner-bookings` API, with `page`
and `limit` parameters (default 20 records per page, maximum 50).

Public room search accepts `city`, `capacity`, `checkIn`, and `checkOut` query
parameters. City matching is exact and case-insensitive; capacity is the minimum
number of guests. Date filters must be supplied together and exclude rooms with
overlapping confirmed bookings. Cancelled bookings do not block availability, and
check-in on another stay's check-out date is allowed. Search selections carry into
the room booking form; final booking creation still rechecks availability.

Run `npm test` from `server/` with a local `mongod` executable on your PATH, or set
`MONGOD_BINARY` to its absolute path. The suite creates and removes its own temporary
local replica set and database; it does not load `.env` or access the project database.
It covers room ownership, price tampering, overlapping and concurrent bookings,
adjacent stays, cancelled reservations, transaction rollback, date validation,
guest capacity, and rooms deleted between availability checking and booking.
Upload, image replacement, failure cleanup, and search-filter regression tests use
mocked Cloudinary stream responses; the suite makes no external image-hosting calls.
The suite also covers retained booking history, legacy snapshots, owner onboarding,
dashboard authorization, deleted accounts, and corrupted or stale browser sessions.
Login return paths, restored booking selections, payment/cancellation/refund states,
concurrent state changes, owner pagination, and revenue calculations are also covered.
