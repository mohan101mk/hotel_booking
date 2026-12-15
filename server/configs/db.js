import mongoose from "mongoose";

const RETRY_DELAY_MS = 15000;

// Report what the app can see about its database, without exposing the connection string.
export const databaseStatus = () => ({
    connected: mongoose.connection.readyState === 1,
    state: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown'
});

const connectDB = async () => {
    if (!process.env.MONGODB_URI) {
        console.error('MongoDB: MONGODB_URI is not set. The API cannot read or save any data.');
        return;
    }

    mongoose.connection.on('connected', () => console.log(`MongoDB: connected to database "${mongoose.connection.name}".`));
    mongoose.connection.on('disconnected', () => console.warn('MongoDB: disconnected.'));
    mongoose.connection.on('error', error => console.error('MongoDB: connection error:', error.message));

    // Keep the API process alive and retry, so it recovers on its own once the database is reachable.
    while (mongoose.connection.readyState !== 1) {
        try {
            await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
        } catch (error) {
            console.error(`MongoDB: could not connect (${error.message}). Retrying in ${RETRY_DELAY_MS / 1000}s.`);
            await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
        }
    }
};

export default connectDB;
