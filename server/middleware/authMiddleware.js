import jwt from 'jsonwebtoken';
import User from "../models/User.js";
import mongoose from 'mongoose';

async function authMiddleware(req, res, next) {
    const { token } = req.headers;

    if (!token) {
        return res.status(401).json({ success: false, message: "Not Authorized. Login Again." });
    }

    let claims;
    try {
        claims = jwt.verify(token, process.env.JWT_SECRET);
        if (!mongoose.isObjectIdOrHexString(claims.id)) throw new Error('Invalid account ID');
    } catch {
        return res.status(401).json({ success: false, message: "Not Authorized. Login Again." });
    }

    try {
        const user = await User.findById(claims.id).select('username email image role');
        if (!user) return res.status(401).json({ success: false, message: 'Not Authorized. Login Again.' });
        req.user = user;
        req.userId = user._id.toString();
        if (!req.body) req.body = {};
        req.body.userId = req.userId;
    } catch {
        return res.status(500).json({ success: false, message: 'Unable to verify your session.' });
    }
    next();
}



function isOwner(req, res, next) {
    if (!req.user) return res.status(401).json({ success: false, message: 'Not Authorized. Login Again.' });
    if (req.user.role !== 'hotelOwner') {
        return res.status(403).json({ success: false, message: 'Access Denied. Owners Only.' });
    }
    next();
}



export { authMiddleware, isOwner }; 


// token stored in ?
