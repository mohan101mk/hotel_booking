import React, { useEffect, useState } from 'react'
import axios from 'axios'
import Hero from '../components/Hero'
import FeaturedDestination from '../components/FeaturedDestination'
import ExclusiveOffers from '../components/ExclusiveOffers'
import WhyRoomIn from '../components/WhyRoomIn'
import usePageTitle from '../hooks/usePageTitle'

const Home = () => {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  usePageTitle();
  const cities = [...new Set(rooms.map(room => room.city).filter(Boolean))].sort();

  useEffect(() => {
    const controller = new AbortController();
    const fetchRooms = async () => {
      setLoading(true);
      setError('');
      try {
        // Public API: No token needed
        const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/rooms/all-rooms`, { signal: controller.signal });
        if (response.data.success) setRooms(response.data.rooms);
        else setError(response.data.message || 'Could not load featured rooms.');
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error("Error fetching public rooms:", requestError);
        setError(requestError.response?.data?.message || 'Could not load featured rooms. The server may be waking up — please try again in a moment.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchRooms();
    return () => controller.abort();
  }, [attempt]);

  return (
    <>
      <Hero cities={cities} />
      <FeaturedDestination rooms={rooms.slice(0, 8)} loading={loading} error={error} onRetry={() => setAttempt(value => value + 1)} />
      <ExclusiveOffers />
      <WhyRoomIn />
    </>
  )
}

export default Home;
