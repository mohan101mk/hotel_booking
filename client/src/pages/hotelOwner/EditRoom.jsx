import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Title from '../../components/Title';
import { assets } from '../../assets/assets';
import { roomImageUrls, roomImageEditPayload } from '../../utils/roomImages';
import useObjectUrls from '../../hooks/useObjectUrls';

const EditRoom = () => {
    const { id } = useParams(); // Get room ID from the URL (used for fetching and updating)
    const navigate = useNavigate();

    // 1. STATE (Holds data for the form)
    const [images, setImages] = useState({ 1: null, 2: null, 3: null, 4: null });
    const [loading, setLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [existingImages, setExistingImages] = useState([]);
    const [removedImages, setRemovedImages] = useState({});
    const [loadError, setLoadError] = useState('');
    const previews = useObjectUrls(images);

    const [inputs, setInputs] = useState({
        hotelName: '', address: '', city: '', name: '', price: '',
        description: '', capacity: '', amenities: []
    });

    const availableAmenities = ['Free WiFi', 'Free Breakfast', 'Room Service', 'Mountain View', 'Pool Access', 'AC', 'Gym'];

    // --- HANDLERS ---
    const onChangeHandler = (e) => {
        setInputs(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleAmenityChange = (amenity) => {
        setInputs(prev => {
            const current = prev.amenities;
            if (current.includes(amenity)) return { ...prev, amenities: current.filter(a => a !== amenity) };
            else return { ...prev, amenities: [...current, amenity] };
        });
    };

    // --- 2. FETCH DATA TO PRE-FILL FORM (New Logic) ---
    useEffect(() => {
        const fetchRoomData = async () => {
            const token = localStorage.getItem("token");
            if (!token) return navigate('/login', { replace: true, state: { returnTo: `/owner/edit-room/${id}` } });

            try {
                // CALL 1: GET /api/rooms/edit/:id (Protected Route)
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/rooms/edit/${id}`, {
                    headers: { token }
                });

                if (response.data.success && response.data.room) {
                    const roomData = response.data.room;

                    // Pre-fill the form state with existing data
                    setInputs({
                        hotelName: roomData.hotelName,
                        address: roomData.address,
                        city: roomData.city,
                        name: roomData.name,
                        price: roomData.price,
                        description: roomData.description,
                        capacity: roomData.capacity,
                        amenities: roomData.amenities || [] // Ensure it's an array
                    });

                    // Save the existing image URL for display
                    setExistingImages(roomImageUrls(roomData));
                } else {
                    setLoadError(response.data.message || 'Could not load this room.');
                }
            } catch (error) {
                setLoadError(error.response?.status === 404
                    ? 'This room was not found, or it is not one of your listings.'
                    : error.response?.data?.message || 'Could not load this room. Please try again.');
            } finally {
                setLoading(false);
            }
        };
        fetchRoomData();
    }, [id, navigate]);


    // --- 3. SUBMISSION HANDLER (Uses PUT Request) ---
    const onSubmitHandler = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);

        const formData = new FormData();

        // Append all text data
        Object.keys(inputs).forEach(key => {
            if (key !== 'amenities') {
                formData.append(key, inputs[key]);
            }
        });
        inputs.amenities.forEach(item => formData.append("amenities", item));

        const selection = roomImageEditPayload(existingImages, images, removedImages);
        if (!selection.order.length) {
            setIsSubmitting(false);
            return alert('Keep at least one room image.');
        }
        selection.files.forEach(file => formData.append('images', file));
        formData.append('imageOrder', JSON.stringify(selection.order));

        try {
            const token = localStorage.getItem("token");

            // CALL 2: PUT /api/rooms/update/:id (Protected Route)
            const response = await axios.put(`${import.meta.env.VITE_API_URL}/api/rooms/update/${id}`, formData, {
                headers: { token }
            });

            if (response.data.success) {
                alert("Room updated successfully!");
                navigate('/owner/list-room'); // Redirect to list view
            } else {
                alert(response.data.message);
            }

        } catch (error) {
            alert(error.response?.data?.message || "Update failed. Please try again.");
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };


    // --- RENDER LOGIC ---
    if (loading) return <div className='pt-20 text-center'>Loading Room Data...</div>;
    // Never show an empty, editable form when the room could not be loaded.
    if (loadError) return <div role="alert" className='pt-20 text-center'>
        <p className='text-red-600'>{loadError}</p>
        <button onClick={() => navigate('/owner/list-room')} className='mt-4 underline'>Back to your rooms</button>
    </div>;


    return (
        <form onSubmit={onSubmitHandler} className='max-w-4xl'>
            <Title align='left' font='outfit' title={`Edit Room: ${inputs.name || id}`} subTitle='Update room details, pricing, and amenities.' />

            {/* --- IMAGES SECTION --- */}
            <p className='text-gray-800 mt-6 font-medium'>Room images</p>
            <p className='text-sm text-gray-500'>Keep, replace, or remove photos. Keep at least one; the first remaining slot is the cover. JPEG, PNG, or WebP, up to 5 MB each.</p>
            <div className='flex gap-4 my-2 flex-wrap'>
                {[1, 2, 3, 4].map((key) => (
                    <div key={key}>
                    <label htmlFor={`roomImage${key}`} className='cursor-pointer'>
                        {/* Display existing image or new preview */}
                        <img className='w-24 h-24 object-cover rounded bg-gray-100 border'
                            src={previews[key] || ((!removedImages[key] && existingImages[key - 1]) || assets.uploadArea)}
                            alt="Room Image Preview" />
                        <input key={`${Boolean(images[key])}-${Boolean(removedImages[key])}`} type="file" accept='image/jpeg,image/png,image/webp' id={`roomImage${key}`} hidden
                            onChange={e => {
                                const file = e.target.files[0];
                                if (!file) return;
                                setImages(current => ({ ...current, [key]: file }));
                                setRemovedImages(current => ({ ...current, [key]: false }));
                            }} />
                    </label>
                    {(images[key] || (!removedImages[key] && existingImages[key - 1])) && <button type="button" className="mt-1 text-xs text-red-600" onClick={() => {
                        setImages(current => ({ ...current, [key]: null }));
                        setRemovedImages(current => ({ ...current, [key]: true }));
                    }}>Remove</button>}
                    {removedImages[key] && existingImages[key - 1] && <button type="button" className="mt-1 text-xs text-blue-600" onClick={() => setRemovedImages(current => ({ ...current, [key]: false }))}>Restore</button>}
                    </div>
                ))}
            </div>

            {/* --- HOTEL DETAILS --- */}
            <div className='w-full grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6'>
                <div>
                    <p className='text-gray-800'>Hotel Name</p>
                    <input name="hotelName" type="text" placeholder='e.g. Roomin Resort' className='border border-gray-300 mt-1 rounded p-2 w-full'
                        value={inputs.hotelName} onChange={onChangeHandler} required />
                </div>
                <div>
                    <p className='text-gray-800'>City</p>
                    <input name="city" type="text" placeholder='e.g. Mumbai' className='border border-gray-300 mt-1 rounded p-2 w-full'
                        value={inputs.city} onChange={onChangeHandler} required />
                </div>
                <div className='sm:col-span-2'>
                    <p className='text-gray-800'>Address</p>
                    <input name="address" type="text" placeholder='Full Address' className='border border-gray-300 mt-1 rounded p-2 w-full'
                        value={inputs.address} onChange={onChangeHandler} required />
                </div>
            </div>

            {/* --- ROOM DETAILS --- */}
            <div className='w-full grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4'>
                <div className='flex-1'>
                    <p className='text-gray-800'>Room Name</p>
                    <input name="name" type="text" placeholder='e.g. Deluxe Suite' className='border border-gray-300 mt-1 rounded p-2 w-full'
                        value={inputs.name} onChange={onChangeHandler} required />
                </div>
                <div>
                    <p className='text-gray-800'>Price <span className='text-xs'>/night</span></p>
                    <input name="price" type="number" min="0.01" step="0.01" placeholder='0' className='border border-gray-300 mt-1 rounded p-2 w-full'
                        value={inputs.price} onChange={onChangeHandler} required />
                </div>
                <div>
                    <p className='text-gray-800'>Capacity</p>
                    <input name="capacity" type="number" min="1" step="1" placeholder='2' className='border border-gray-300 mt-1 rounded p-2 w-full'
                        value={inputs.capacity} onChange={onChangeHandler} required />
                </div>
            </div>

            <div className='mt-4'>
                <p className='text-gray-800'>Description</p>
                <textarea name="description" rows={4} placeholder='Describe the room...' className='border border-gray-300 mt-1 rounded p-2 w-full'
                    value={inputs.description} onChange={onChangeHandler} required />
            </div>

            {/* --- AMENITIES --- */}
            <p className='text-gray-800 mt-4 font-medium'>Amenities</p>
            <div className='flex flex-wrap gap-3 mt-2'>
                {availableAmenities.map((amenity, index) => (
                    <div key={index} className='flex items-center gap-2 border px-3 py-1 rounded cursor-pointer hover:bg-gray-50'>
                        <input type="checkbox" id={`amenity${index}`}
                            checked={inputs.amenities.includes(amenity)}
                            onChange={() => handleAmenityChange(amenity)} />
                        <label htmlFor={`amenity${index}`} className='cursor-pointer text-sm text-gray-700'>{amenity}</label>
                    </div>
                ))}
            </div>

            <button type="submit" disabled={isSubmitting} className={`text-white px-8 py-3 rounded mt-8 cursor-pointer font-medium transition ${isSubmitting ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-700'}`}>
                {isSubmitting ? "UPDATING..." : "SAVE CHANGES"}
            </button>
        </form>
    )
}

export default EditRoom
