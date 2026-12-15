import { useEffect } from 'react';

// Sets the browser tab title for a page, e.g. "My Bookings | RoomIn".
export default function usePageTitle(title) {
    useEffect(() => {
        document.title = title ? `${title} | RoomIn` : 'RoomIn – Book hotel rooms across India';
    }, [title]);
}
