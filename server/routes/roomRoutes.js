import express from 'express';
import {
    addRoom,
    getAllRooms,
    getRoomCities,
    getOwnerRooms,
    getRoomById,
    deleteRoom,
    getRoomForEdit,
    updateRoom
} from '../controllers/roomController.js';

import { authMiddleware, isOwner } from '../middleware/authMiddleware.js';
import uploadImage from '../middleware/multer.js';

const roomRouter = express.Router();


roomRouter.post('/add-room', authMiddleware, isOwner, uploadImage, addRoom);


roomRouter.get('/edit/:id', authMiddleware, isOwner, getRoomForEdit);

roomRouter.put('/update/:id', authMiddleware, isOwner, uploadImage, updateRoom);

roomRouter.delete('/delete/:id', authMiddleware, isOwner, deleteRoom);

roomRouter.get('/my-rooms', authMiddleware, isOwner, getOwnerRooms);



roomRouter.get('/all-rooms', getAllRooms);
roomRouter.get('/cities', getRoomCities);

roomRouter.get('/:id', getRoomById);

export default roomRouter;
