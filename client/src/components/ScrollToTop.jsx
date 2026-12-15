import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Scroll to the top on each new page, or to the #section named in the URL.
export default function ScrollToTop() {
    const { pathname, hash } = useLocation();
    useEffect(() => {
        if (hash) {
            // Wait a frame so the target section has rendered.
            requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
            return;
        }
        window.scrollTo(0, 0);
    }, [pathname, hash]);
    return null;
}
