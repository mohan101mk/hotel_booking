import React, { useState } from 'react';
import axios from 'axios'; // <--- Import Axios
import { assets } from '../assets/assets';
import { useNavigate } from 'react-router-dom';

const LoginPopup = ({ setShowLogin, onAuthenticated, afterLogin }) => {
    const navigate = useNavigate();

    const [currState, setCurrState] = useState("Login");

    // State for form data
    const [data, setData] = useState({
        username: "",
        email: "",
        password: "",
        role: 'user'
    });

    const onChangeHandler = (event) => {
        const name = event.target.name;
        const value = event.target.value;
        setData(data => ({ ...data, [name]: value }))
    }

    const onLogin = async (event) => {
        event.preventDefault();

        // Base URL of your backend
        let newUrl = `${import.meta.env.VITE_API_URL}/api`;

        if (currState === "Login") {
            newUrl += "/login";
        } else {
            newUrl += "/signup";
        }

        try {
            // API CALL
            const response = await axios.post(newUrl, currState === 'Login' ? { email: data.email, password: data.password } : data);

            if (response.data.success) {
                onAuthenticated(response.data);
                if (afterLogin) afterLogin(response.data.user);
                else {
                    setShowLogin(false);
                    if (response.data.user.role === 'hotelOwner') navigate('/owner');
                }
            } else {
                alert(response.data.message);
            }

        } catch (error) {
            // Handle Errors (like "User already exists" or "Wrong password")
            console.error(error);
            alert(error.response?.data?.message || "Something went wrong");
        }
    };

    return (
        <div className="fixed inset-0 z-50 w-full h-full bg-black/50 grid place-items-center top-0 left-0 backdrop-blur-sm">
            <form onSubmit={onLogin} className="bg-white p-8 rounded-xl w-[max(23vw,330px)] flex flex-col gap-5 shadow-lg">

                <div className="flex justify-between items-center text-black">
                    <h2 className="text-2xl font-bold">{currState}</h2>
                    <button type="button" aria-label="Close login" onClick={() => setShowLogin(false)}>
                        <img src={assets.closeIcon} alt="" className="w-4" />
                    </button>
                </div>

                <div className="flex flex-col gap-4">
                    {currState === 'Sign Up' && <label className="text-sm text-gray-600">
                        Account type
                        <select name="role" value={data.role} onChange={onChangeHandler} className="mt-1 w-full border border-gray-300 p-2 rounded-md">
                            <option value="user">Customer — book rooms</option>
                            <option value="hotelOwner">Hotel owner — list rooms</option>
                        </select>
                    </label>}
                    {currState === "Sign Up" && (
                        <input
                            name='username' // <--- MUST MATCH BACKEND "username"
                            onChange={onChangeHandler}
                            value={data.username}
                            type="text"
                            maxLength={100}
                            placeholder="Your Name"
                            required

                            className="outline-none border border-gray-300 p-2 rounded-md focus:border-black"
                        />
                    )}
                    <input
                        name='email'
                        onChange={onChangeHandler}
                        value={data.email}
                        type="email"
                        maxLength={254}
                        placeholder="Your Email"
                        required
                        autoComplete='email'
                        className="outline-none border border-gray-300 p-2 rounded-md focus:border-black"
                    />
                    <input
                        name='password'
                        onChange={onChangeHandler}
                        value={data.password}
                        type="password"
                        minLength={6}
                        maxLength={72}
                        placeholder="Password"
                        required
                        autoComplete={currState === 'Login' ? 'current-password' : 'new-password'}
                        className="outline-none border border-gray-300 p-2 rounded-md focus:border-black"
                    />
                </div>

                <button type="submit" className="bg-black text-white p-2 rounded-md font-medium cursor-pointer">
                    {currState === "Sign Up" ? "Create account" : "Login"}
                </button>

                <div className="text-sm text-gray-500">
                    {currState === "Login" ? (
                        <p>Create a new account? <span onClick={() => setCurrState("Sign Up")} className="text-black font-bold cursor-pointer hover:underline">Click here</span></p>
                    ) : (
                        <p>Already have an account? <span onClick={() => setCurrState("Login")} className="text-black font-bold cursor-pointer hover:underline">Login here</span></p>
                    )}
                </div>
            </form>
        </div>
    );
};

export default LoginPopup;
