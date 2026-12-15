import Subscriber from '../models/Subscriber.js';
import { AccountInputError, normalizeEmail } from '../utils/accountValidation.js';

// Saves a newsletter signup. Signing up twice is not an error, and the reply never
// reveals whether an address was already on the list.
export const subscribe = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);
        await Subscriber.updateOne({ email }, { $setOnInsert: { email } }, { upsert: true });
        res.json({ success: true, message: 'Thanks for subscribing!' });
    } catch (error) {
        if (error instanceof AccountInputError) return res.status(400).json({ success: false, message: error.message });
        if (error.code === 11000) return res.json({ success: true, message: 'Thanks for subscribing!' });
        console.error('Newsletter signup failed:', error);
        res.status(500).json({ success: false, message: 'Could not subscribe right now. Please try again.' });
    }
};
