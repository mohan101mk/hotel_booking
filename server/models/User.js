import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    username: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true, select: false },
    image: { type: String, default: "" },
    role: { type: String, enum: ['user', "hotelOwner"], default: "user" },
    recentSearchedCities: { type: [String], default: [] }, // Default to empty array
}, { timestamps: true });

const User = mongoose.model("User", userSchema);

export default User;
