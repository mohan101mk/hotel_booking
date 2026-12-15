import User from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { AccountInputError, normalizeEmail, validatePassword, validateUsername, emailLookup } from '../utils/accountValidation.js';


const createToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "3d" });
}

const serializeUser = user => ({
    id: user._id.toString(), username: user.username, email: user.email,
    image: user.image, role: user.role
});


const signup = async (req, res) => {
    try {
        const { role = 'user' } = req.body || {};
        if (!['user', 'hotelOwner'].includes(role)) {
            return res.status(400).json({ success: false, message: 'Choose customer or hotel owner.' });
        }
        const username = validateUsername(req.body?.username);
        const email = normalizeEmail(req.body?.email);
        const password = validatePassword(req.body?.password);

        // 1. Check if user already exists
        const exists = await User.findOne({ email: emailLookup(email) });
        if (exists) {
            return res.status(409).json({ success: false, message: "User already exists" });
        }

        // 4. Hash the password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 5. Generate "Initials Avatar" URL (e.g., "JD" for John Doe)
        const image = `https://ui-avatars.com/api/?name=${encodeURIComponent(username)}&background=random&color=fff`;

        // 6. Create the new user
        const newUser = new User({
            username: username.trim(),
            email: email,
            password: hashedPassword,
            image: image, // Use the generated URL
            role
        });

        // 7. Save to Database
        const user = await newUser.save();

        // 8. Generate Token
        const token = createToken(user._id);

        // 9. Send Response
        res.status(201).json({
            success: true,
            token,
            user: serializeUser(user)
        });

    } catch (error) {
        if (error instanceof AccountInputError) return res.status(400).json({ success: false, message: error.message });
        if (error.code === 11000) return res.status(409).json({ success: false, message: 'User already exists' });
        console.log(error);
        res.status(500).json({ success: false, message: "Error in Signup" });
    }
}


const login = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);
        const password = validatePassword(req.body?.password);

        // 1. Check if user exists
        const users = await User.find({ email: emailLookup(email) }).select('+password').limit(2);
        if (users.length > 1) return res.status(409).json({ success: false, message: 'This email matches multiple existing accounts and needs account support.' });
        const user = users[0];
        if (!user) {
            return res.status(401).json({ success: false, message: "Invalid credentials" });
        }

        // 2. Compare Passwords
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: "Invalid credentials" });
        }

        // 3. Generate Token
        const token = createToken(user._id);

        // 4. Send Response
        res.status(200).json({
            success: true,
            token,
            user: serializeUser(user)
        });

    } catch (error) {
        if (error instanceof AccountInputError) return res.status(400).json({ success: false, message: error.message });
        console.log(error);
        res.status(500).json({ success: false, message: "Error in Login" });
    }
}





const getUserData = async (req, res) => {
    const user = serializeUser(req.user);
    res.json({ success: true, user, userData: { ...user, name: user.username } });
}

const becomeOwner = async (req, res) => {
    try {
        const user = await User.findByIdAndUpdate(req.userId, { $set: { role: 'hotelOwner' } }, {
            new: true, runValidators: true
        });
        if (!user) return res.status(401).json({ success: false, message: 'Not Authorized. Login Again.' });
        res.json({ success: true, user: serializeUser(user) });
    } catch (error) {
        console.error('Owner onboarding failed:', error);
        res.status(500).json({ success: false, message: 'Could not create your owner profile. Please try again.' });
    }
};

export { login, signup, getUserData, becomeOwner };
