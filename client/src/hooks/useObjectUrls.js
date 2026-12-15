import { useEffect, useMemo } from 'react';

// Preview URLs for selected image files, keyed like the input object ({ 1: File, 2: null, ... }).
// Each URL is created once per file and released when the file changes or the form unmounts.
export default function useObjectUrls(files) {
    const urls = useMemo(() => Object.fromEntries(
        Object.entries(files).map(([key, file]) => [key, file ? URL.createObjectURL(file) : null])
    ), [files]);

    useEffect(() => () => {
        Object.values(urls).forEach(url => { if (url) URL.revokeObjectURL(url); });
    }, [urls]);

    return urls;
}
