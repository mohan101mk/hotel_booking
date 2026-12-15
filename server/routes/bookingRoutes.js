import express from 'express';
import { checkAvailability, createBooking, getMyBookings, getOwnerDashboardStats, cancelBooking, recordPayment, recordRefund, getOwnerBookings } from '../controllers/bookingController.js';

import { authMiddleware, isOwner } from '../middleware/authMiddleware.js';


const bookingRouter = express.Router();


bookingRouter.post('/check', checkAvailability);

bookingRouter.post('/create', authMiddleware, createBooking);
bookingRouter.get('/my-bookings', authMiddleware, getMyBookings);
bookingRouter.get('/dashboard-stats', authMiddleware, isOwner, getOwnerDashboardStats);
bookingRouter.get('/owner-bookings', authMiddleware, isOwner, getOwnerBookings);
bookingRouter.post('/:id/cancel', authMiddleware, cancelBooking);
bookingRouter.post('/:id/mark-paid', authMiddleware, isOwner, recordPayment);
bookingRouter.post('/:id/refund', authMiddleware, isOwner, recordRefund);
export default bookingRouter;
